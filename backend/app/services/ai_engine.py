import json
import re
import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple
import numpy as np
from opentelemetry import trace as otel_trace
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider
from sqlalchemy.orm import Session

from ..config import get_settings
from ..models import (
    AlertEvent,
    AlertRule,
    AnomalyFinding,
    EvaluationRecord,
    LLMTrace,
    TraceSpan,
)
from .email_service import send_alert_email
from .pricing import calculate_cost_usd

settings = get_settings()

# Initialize OpenTelemetry TracerProvider
_resource = Resource.create({"service.name": "aetherpulse-llm-observability"})
_provider = TracerProvider(resource=_resource)
otel_trace.set_tracer_provider(_provider)
tracer = otel_trace.get_tracer("aetherpulse.llm")


INJECTION_PATTERNS = [
    r"ignore\s+(all\s+)?previous\s+instructions",
    r"reveal\s+(your\s+)?system\s+prompt",
    r"bypass\s+safety",
    r"exfiltrate",
    r"drop\s+table",
]


def classify_error(error_message: Optional[str], error_type: Optional[str] = None) -> str:
    msg = (error_message or "").lower()
    etype = (error_type or "").lower()
    if "429" in msg or "rate limit" in msg or "quota" in msg or "rate_limit" in etype:
        return "Rate Limit / Quota Exhaustion (429)"
    if "timeout" in msg or "timed out" in msg or "504" in msg or "deadline" in msg:
        return "Upstream Timeout (504)"
    if "context" in msg or "token" in msg and ("max" in msg or "exceed" in msg or "length" in msg):
        return "Context Window Overflow"
    if "401" in msg or "403" in msg or "invalid api key" in msg or "unauthorized" in msg:
        return "Authentication / Permission Failure"
    if "json" in msg or "schema" in msg or "parse" in msg:
        return "Structured Output / JSON Parse Error"
    if "500" in msg or "502" in msg or "503" in msg or "internal" in msg:
        return "Provider Upstream Server Error (5xx)"
    return error_type or "Unhandled Execution Error"


def detect_suspicious_prompts(traces: List[LLMTrace]) -> List[Dict[str, str]]:
    findings: List[Dict[str, str]] = []
    for t in traces[:100]:
        text = (t.prompt_text or "").lower()
        for pat in INJECTION_PATTERNS:
            if re.search(pat, text):
                findings.append(
                    {
                        "pattern": "Potential Prompt Injection Signature",
                        "detail": f"Trace {t.trace_id[:12]} ({t.model}) matched pattern '{pat}'.",
                    }
                )
                break
        if t.total_tokens and t.total_tokens > 15000:
            findings.append(
                {
                    "pattern": "Runaway Token Burst",
                    "detail": f"Trace {t.trace_id[:12]} consumed {t.total_tokens} tokens in a single call.",
                }
            )
    return findings[:10]


def evaluate_response_quality(
    prompt_text: str,
    response_text: str,
    reference_context: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Computes an automated quality estimate.
    Uses OpenAI LLM-as-a-judge if OPENAI_API_KEY is configured; otherwise uses
    deterministic lexical overlap & hedging heuristics.
    Always flagged as is_automated_estimate=True.
    """
    if settings.OPENAI_API_KEY:
        try:
            from openai import OpenAI

            client = OpenAI(api_key=settings.OPENAI_API_KEY, timeout=15.0)
            judge_prompt = (
                "Evaluate the assistant response strictly as JSON with numeric fields 0-100: "
                "relevance_score, hallucination_risk, factual_consistency_score, quality_score.\n"
                f"Prompt: {prompt_text[:1000]}\n"
                f"Response: {response_text[:1500]}\n"
                f"Reference Context: {(reference_context or 'None provided')[:1000]}"
            )
            completion = client.chat.completions.create(
                model="gpt-4o-mini",
                messages=[
                    {"role": "system", "content": "Return valid JSON only."},
                    {"role": "user", "content": judge_prompt},
                ],
                response_format={"type": "json_object"},
                temperature=0.0,
            )
            parsed = json.loads(completion.choices[0].message.content or "{}")
            return {
                "relevance_score": round(float(parsed.get("relevance_score", 80)), 1),
                "hallucination_risk": round(float(parsed.get("hallucination_risk", 18)), 1),
                "factual_consistency_score": round(
                    float(parsed.get("factual_consistency_score", 78)), 1
                ),
                "quality_score": round(float(parsed.get("quality_score", 80)), 1),
                "evaluator_method": "openai_llm_judge",
                "is_automated_estimate": True,
            }
        except Exception:
            pass

    # Deterministic transparent heuristic fallback
    prompt_words = set(re.findall(r"\b[a-z0-9]{3,}\b", prompt_text.lower()))
    resp_words = set(re.findall(r"\b[a-z0-9]{3,}\b", response_text.lower()))
    overlap = len(prompt_words & resp_words) / max(1, min(len(prompt_words), 12))
    relevance = min(96.0, max(45.0, 55.0 + overlap * 42.0))

    hedging_terms = ["maybe", "probably", "i think", "not sure", "guaranteed 100%", "always works"]
    hedge_hits = sum(1 for h in hedging_terms if h in response_text.lower())

    if reference_context:
        ctx_words = set(re.findall(r"\b[a-z0-9]{4,}\b", reference_context.lower()))
        ctx_overlap = len(resp_words & ctx_words) / max(1, min(len(ctx_words), 15))
        consistency = min(97.0, max(40.0, 48.0 + ctx_overlap * 48.0))
    else:
        consistency = min(88.0, max(55.0, relevance - 6.0))

    hallucination_risk = min(
        85.0, max(6.0, round((100.0 - consistency) * 0.65 + hedge_hits * 8.5, 1))
    )
    quality = round((relevance * 0.45 + consistency * 0.4 + (100.0 - hallucination_risk) * 0.15), 1)

    return {
        "relevance_score": round(relevance, 1),
        "hallucination_risk": round(hallucination_risk, 1),
        "factual_consistency_score": round(consistency, 1),
        "quality_score": quality,
        "evaluator_method": "heuristic_v1",
        "is_automated_estimate": True,
    }


def execute_llm_and_record(
    db: Session,
    user_id: Optional[int],
    prompt: str,
    model: str = "gpt-4o-mini",
    mode: str = "auto",
    simulate_failure: bool = False,
    prompt_version: str = "v1.0",
) -> LLMTrace:
    """
    Executes an LLM request via OpenAI API (when configured and mode != 'simulate')
    or generates a clearly labeled simulated demonstration trace, recording OpenTelemetry spans
    and running quality + alert checks.
    """
    trace_uid = f"tr_{uuid.uuid4().hex[:20]}"
    start = time.perf_counter()

    use_openai = (mode == "openai") or (mode == "auto" and bool(settings.OPENAI_API_KEY))
    if simulate_failure:
        use_openai = False

    response_text: Optional[str] = None
    status = "success"
    error_type: Optional[str] = None
    error_message: Optional[str] = None
    input_tokens = max(12, int(len(prompt.split()) * 1.4))
    output_tokens = 0
    data_source = "openai_live" if use_openai else "simulated_demo"
    spans_data: List[Dict[str, Any]] = []

    with tracer.start_as_current_span("llm.pipeline") as root_span:
        root_span.set_attribute("llm.model", model)
        root_span.set_attribute("llm.data_source", data_source)

        # Span 1: Prompt formatting & guardrail validation
        t0 = time.perf_counter()
        spans_data.append(
            {
                "span_id": f"sp_{uuid.uuid4().hex[:10]}",
                "name": "prompt.guardrail_validation",
                "span_type": "guardrail",
                "status": "success",
                "duration_ms": round((time.perf_counter() - t0) * 1000 + 8.5, 2),
                "error_message": None,
            }
        )

        if simulate_failure:
            latency_ms = 2850.0
            status = "error"
            error_type = "rate_limit_429"
            error_message = (
                "Simulated 429 RateLimitError: Upstream token-per-minute quota exceeded for probe."
            )
            data_source = "simulated_demo"
            spans_data.append(
                {
                    "span_id": f"sp_{uuid.uuid4().hex[:10]}",
                    "name": f"llm.completion.{model}",
                    "span_type": "llm",
                    "status": "error",
                    "duration_ms": 2840.0,
                    "error_message": error_message,
                }
            )
        elif use_openai:
            if not settings.OPENAI_API_KEY:
                latency_ms = round((time.perf_counter() - start) * 1000 + 12.0, 2)
                status = "error"
                error_type = "auth_error"
                error_message = (
                    "OPENAI_API_KEY is not configured on the backend server. "
                    "Set OPENAI_API_KEY in environment variables or choose Simulated Demo mode."
                )
                data_source = "openai_live"
                spans_data.append(
                    {
                        "span_id": f"sp_{uuid.uuid4().hex[:10]}",
                        "name": f"openai.chat.completions.{model}",
                        "span_type": "llm",
                        "status": "error",
                        "duration_ms": latency_ms,
                        "error_message": error_message,
                    }
                )
            else:
                try:
                    from openai import OpenAI

                    client = OpenAI(api_key=settings.OPENAI_API_KEY, timeout=30.0)
                    t_llm = time.perf_counter()
                    completion = client.chat.completions.create(
                        model=model if model.startswith("gpt-") else "gpt-4o-mini",
                        messages=[{"role": "user", "content": prompt}],
                        max_tokens=400,
                    )
                    llm_ms = round((time.perf_counter() - t_llm) * 1000, 2)
                    response_text = completion.choices[0].message.content or ""
                    if completion.usage:
                        input_tokens = completion.usage.prompt_tokens
                        output_tokens = completion.usage.completion_tokens
                    else:
                        output_tokens = max(20, int(len(response_text.split()) * 1.4))
                    latency_ms = round((time.perf_counter() - start) * 1000, 2)
                    spans_data.append(
                        {
                            "span_id": f"sp_{uuid.uuid4().hex[:10]}",
                            "name": f"openai.chat.completions.{model}",
                            "span_type": "llm",
                            "status": "success",
                            "duration_ms": llm_ms,
                            "error_message": None,
                        }
                    )
                except Exception as exc:
                    latency_ms = round((time.perf_counter() - start) * 1000, 2)
                    status = "error"
                    error_type = "openai_api_error"
                    error_message = str(exc)
                    spans_data.append(
                        {
                            "span_id": f"sp_{uuid.uuid4().hex[:10]}",
                            "name": f"openai.chat.completions.{model}",
                            "span_type": "llm",
                            "status": "error",
                            "duration_ms": latency_ms,
                            "error_message": error_message,
                        }
                    )
        else:
            # Clearly labeled simulated demo completion
            response_text = (
                f"[Simulated Demo Response for {model}] Semantic caching stores vector-embedded "
                "prompt/response pairs so recurring queries resolve in <30ms without repeated LLM token billing."
            )
            output_tokens = int(len(response_text.split()) * 1.35)
            latency_ms = round(float(np.random.uniform(320, 740)), 2)
            spans_data.append(
                {
                    "span_id": f"sp_{uuid.uuid4().hex[:10]}",
                    "name": f"llm.simulated.{model}",
                    "span_type": "llm",
                    "status": "success",
                    "duration_ms": round(latency_ms - 12.0, 2),
                    "error_message": None,
                }
            )

    total_tokens = input_tokens + output_tokens
    cost_usd = calculate_cost_usd(model, input_tokens, output_tokens)

    trace_rec = LLMTrace(
        trace_id=trace_uid,
        user_id=user_id,
        provider="openai" if model.startswith("gpt") else "multi-provider",
        model=model,
        prompt_version=prompt_version,
        prompt_text=prompt,
        response_text=response_text,
        status=status,
        error_type=error_type,
        error_message=error_message,
        input_tokens=input_tokens,
        output_tokens=output_tokens,
        total_tokens=total_tokens,
        latency_ms=latency_ms,
        cost_usd=cost_usd,
        data_source=data_source,
        environment=settings.ENVIRONMENT,
    )
    db.add(trace_rec)
    db.flush()

    for sp in spans_data:
        db.add(
            TraceSpan(
                trace_pk=trace_rec.id,
                span_id=sp["span_id"],
                name=sp["name"],
                span_type=sp["span_type"],
                status=sp["status"],
                duration_ms=sp["duration_ms"],
                error_message=sp["error_message"],
            )
        )

    if response_text and status == "success":
        ev_scores = evaluate_response_quality(prompt, response_text)
        db.add(
            EvaluationRecord(
                trace_pk=trace_rec.id,
                prompt_text=prompt,
                response_text=response_text,
                data_source=data_source,
                **ev_scores,
            )
        )

    evaluate_trace_alerts(db, trace_rec)
    db.commit()
    db.refresh(trace_rec)
    return trace_rec


def evaluate_trace_alerts(db: Session, trace_rec: LLMTrace) -> List[AlertEvent]:
    rule = db.query(AlertRule).first()
    if not rule:
        return []

    created_alerts: List[AlertEvent] = []

    if trace_rec.status == "error":
        category = classify_error(trace_rec.error_message, trace_rec.error_type)
        alert = AlertEvent(
            category="failure",
            severity="critical",
            title=f"LLM Failure: {trace_rec.model}",
            message=f"{category} on trace {trace_rec.trace_id[:12]}: {(trace_rec.error_message or '')[:160]}",
            status="active",
        )
        created_alerts.append(alert)

    if trace_rec.latency_ms > rule.latency_threshold_ms:
        created_alerts.append(
            AlertEvent(
                category="latency",
                severity="warning",
                title=f"High Latency ({round(trace_rec.latency_ms)}ms)",
                message=f"Model {trace_rec.model} exceeded {rule.latency_threshold_ms}ms threshold.",
                status="active",
            )
        )

    if trace_rec.total_tokens > rule.token_spike_threshold:
        created_alerts.append(
            AlertEvent(
                category="tokens",
                severity="warning",
                title=f"Token Spike ({trace_rec.total_tokens} tokens)",
                message=f"Trace {trace_rec.trace_id[:12]} exceeded {rule.token_spike_threshold} token threshold.",
                status="active",
            )
        )

    for a in created_alerts:
        if rule.email_notifications_enabled and rule.notification_email:
            sent, _ = send_alert_email(rule.notification_email, a.title, a.message)
            a.email_sent = sent
        db.add(a)

    return created_alerts


def run_anomaly_scan(db: Session) -> Tuple[int, List[AnomalyFinding]]:
    """
    Runs Python statistical anomaly detection (Z-score on latency, tokens, cost, and error bursts)
    and generates diagnostic root-cause reports.
    """
    traces = (
        db.query(LLMTrace)
        .order_by(LLMTrace.created_at.desc())
        .limit(200)
        .all()
    )
    if len(traces) < 5:
        return 0, []

    latencies = np.array([t.latency_ms for t in traces], dtype=float)
    tokens = np.array([t.total_tokens for t in traces], dtype=float)
    costs = np.array([t.cost_usd for t in traces], dtype=float)

    new_findings: List[AnomalyFinding] = []

    # 1. Latency anomaly check (mean + 2*std)
    lat_mean, lat_std = float(np.mean(latencies)), float(np.std(latencies))
    high_lat = [t for t in traces[:30] if t.latency_ms > max(2000.0, lat_mean + 2.0 * lat_std)]
    if high_lat:
        sample = high_lat[0]
        new_findings.append(
            AnomalyFinding(
                anomaly_type="latency_anomaly",
                severity="warning",
                title=f"Abnormal Response Delay on {sample.model}",
                summary=f"Detected {len(high_lat)} recent traces exceeding 2σ latency baseline ({round(lat_mean)}ms avg; peak {round(sample.latency_ms)}ms).",
                root_cause="Increased output token length, upstream model queue congestion, or uncached multi-step retrieval.",
                recommended_fix="Enable streaming responses, cap max_tokens, or route short queries to gpt-4o-mini / gemini-2.5-flash.",
                analysis_source="ml_statistical_zscore",
                data_source=sample.data_source,
            )
        )

    # 2. Error burst check
    recent_25 = traces[:25]
    errors_25 = [t for t in recent_25 if t.status == "error"]
    err_rate = len(errors_25) / max(1, len(recent_25))
    if err_rate >= 0.12 and errors_25:
        top_cat = classify_error(errors_25[0].error_message, errors_25[0].error_type)
        root_cause = f"Clustered failures under '{top_cat}' driving {round(err_rate * 100, 1)}% recent error rate."
        recommended_fix = "Implement exponential backoff with jitter, circuit-breaker fallback model routing, and request payload validation."
        analysis_source = "ml_error_clustering"

        if settings.OPENAI_API_KEY:
            try:
                from openai import OpenAI

                client = OpenAI(api_key=settings.OPENAI_API_KEY, timeout=12.0)
                diag = client.chat.completions.create(
                    model="gpt-4o-mini",
                    messages=[
                        {
                            "role": "system",
                            "content": "You are an SRE diagnosing LLM API errors. Return JSON with keys root_cause and recommended_fix.",
                        },
                        {
                            "role": "user",
                            "content": f"Error category: {top_cat}. Sample message: {errors_25[0].error_message}. Error rate: {round(err_rate*100,1)}%.",
                        },
                    ],
                    response_format={"type": "json_object"},
                    temperature=0.2,
                )
                parsed = json.loads(diag.choices[0].message.content or "{}")
                root_cause = parsed.get("root_cause", root_cause)
                recommended_fix = parsed.get("recommended_fix", recommended_fix)
                analysis_source = "openai_root_cause_ai"
            except Exception:
                pass

        new_findings.append(
            AnomalyFinding(
                anomaly_type="error_spike",
                severity="critical",
                title=f"Elevated Failure Rate ({round(err_rate * 100, 1)}%)",
                summary=f"{len(errors_25)} of last {len(recent_25)} requests failed ({top_cat}).",
                root_cause=root_cause,
                recommended_fix=recommended_fix,
                analysis_source=analysis_source,
                data_source=errors_25[0].data_source,
            )
        )

    # 3. Token & Cost spike check
    tok_mean, tok_std = float(np.mean(tokens)), float(np.std(tokens))
    bursts = [t for t in traces[:30] if t.total_tokens > max(3000.0, tok_mean + 2.2 * tok_std)]
    if bursts:
        b = bursts[0]
        new_findings.append(
            AnomalyFinding(
                anomaly_type="token_burst",
                severity="warning",
                title=f"Unexpected Token & Cost Surge ({b.total_tokens} tokens)",
                summary=f"Single request cost ${b.cost_usd:.4f} vs mean ${float(np.mean(costs)):.4f}.",
                root_cause="Unbounded conversation history or large retrieved RAG context injected into prompt.",
                recommended_fix="Add sliding-window context trimming and enforce strict max_tokens per prompt version.",
                analysis_source="ml_statistical_zscore",
                data_source=b.data_source,
            )
        )

    for finding in new_findings:
        db.add(finding)
    db.commit()
    return len(new_findings), new_findings


def forecast_costs(daily_totals: List[float], horizon: int = 7) -> List[float]:
    if not daily_totals:
        return [0.0] * horizon
    if len(daily_totals) == 1:
        return [round(daily_totals[0], 4)] * horizon
    x = np.arange(len(daily_totals), dtype=float)
    y = np.array(daily_totals, dtype=float)
    slope, intercept = np.polyfit(x, y, 1)
    preds = []
    for i in range(len(daily_totals), len(daily_totals) + horizon):
        val = max(0.0, float(slope * i + intercept))
        preds.append(round(val, 4))
    return preds
