from datetime import datetime, timedelta, timezone
import random
import uuid
from sqlalchemy.orm import Session

from ..config import get_settings
from ..models import (
    AlertEvent,
    AlertRule,
    AnomalyFinding,
    EvaluationRecord,
    LLMTrace,
    PromptTemplate,
    TraceSpan,
    User,
)
from ..security import hash_password
from .ai_engine import evaluate_response_quality
from .pricing import calculate_cost_usd

settings = get_settings()


def seed_initial_data(db: Session) -> None:
    if db.query(User).count() > 0:
        return

    # 1. Seed Demo Admin & Engineer Accounts
    admin = User(
        email="admin@aetherpulse.ai",
        full_name="AetherPulse Admin",
        organization="AetherPulse Cloud Ops",
        hashed_password=hash_password("AdminDemo#2026"),
        role="admin",
        is_active=True,
    )
    engineer = User(
        email="engineer@aetherpulse.ai",
        full_name="Maya Lin (AI Engineer)",
        organization="AetherPulse AI Labs",
        hashed_password=hash_password("EngineerDemo#2026"),
        role="member",
        is_active=True,
    )
    db.add_all([admin, engineer])
    db.flush()

    # 2. Seed Default Alert Rule
    db.add(
        AlertRule(
            error_rate_threshold_pct=5.0,
            latency_threshold_ms=2400.0,
            daily_cost_threshold_usd=25.0,
            token_spike_threshold=10000,
            email_notifications_enabled=False,
            notification_email="oncall@aetherpulse.ai",
        )
    )

    if not settings.SEED_DEMO_DATA:
        db.commit()
        return

    # 3. Seed Prompt Versions for Comparison
    prompts = [
        PromptTemplate(
            name="support-triage-agent",
            version="v1.0",
            model="gpt-4o",
            template="Classify the customer ticket and draft a helpful reply with full policy explanation.",
            notes="Baseline verbose prompt",
            usage_count=184,
            avg_latency_ms=1180.0,
            avg_quality_score=84.5,
            avg_cost_usd=0.0084,
            created_by=engineer.id,
        ),
        PromptTemplate(
            name="support-triage-agent",
            version="v2.1",
            model="gpt-4o-mini",
            template="Return JSON {category, priority, reply}. Keep reply <= 3 sentences grounded in policy docs.",
            notes="Compressed JSON prompt migrated to gpt-4o-mini (-78% cost)",
            usage_count=412,
            avg_latency_ms=460.0,
            avg_quality_score=91.2,
            avg_cost_usd=0.0009,
            created_by=engineer.id,
        ),
        PromptTemplate(
            name="rag-citation-verifier",
            version="v1.4",
            model="claude-3-5-sonnet",
            template="Answer strictly from the supplied context chunks. Output [INSUFFICIENT_CONTEXT] if unknown.",
            notes="Reduces hallucination risk on compliance queries",
            usage_count=219,
            avg_latency_ms=890.0,
            avg_quality_score=94.0,
            avg_cost_usd=0.0061,
            created_by=admin.id,
        ),
    ]
    db.add_all(prompts)

    # 4. Seed Simulated Demo Traces over the last 7 days
    rng = random.Random(42)
    models = ["gpt-4o-mini", "gpt-4o", "claude-3-5-sonnet", "gemini-2.5-flash", "gpt-4.1-mini"]
    sample_prompts = [
        "Summarize Q4 telemetry anomalies and suggest mitigation steps.",
        "Extract invoice line items into normalized JSON schema.",
        "Explain how OpenTelemetry spans track multi-agent RAG latency.",
        "Draft a concise incident postmortem for 429 rate-limit burst.",
        "Translate release changelog into Spanish and German.",
    ]
    sample_responses = [
        "Latency increased 34% during peak batching; enabling semantic caching and fallback routing stabilizes p95 under 600ms.",
        '{"items":[{"sku":"AP-100","qty":4,"unit_usd":19.5}],"currency":"USD"}',
        "Each LLM pipeline emits a root span containing child retrieval, guardrail, and completion spans with millisecond timings.",
        "Root cause was unthrottled parallel retries; exponential backoff with jitter resolved the 429 surge.",
        "Release 2.4 introduces real-time WebSocket trace streaming and automated hallucination risk scoring.",
    ]
    error_samples = [
        ("rate_limit_429", "429 Too Many Requests: Upstream TPM quota exhausted on burst traffic."),
        ("timeout_504", "504 Gateway Timeout: Model inference exceeded 15,000ms deadline."),
        ("context_overflow", "400 Bad Request: Prompt exceeded 128k context window token limit."),
    ]

    now = datetime.now(timezone.utc)
    created_traces = []
    for i in range(64):
        hours_ago = rng.uniform(0.2, 160.0)
        ts = now - timedelta(hours=hours_ago)
        model = models[i % len(models)]
        is_err = (i % 13 == 0)
        in_tok = rng.randint(120, 1800)
        out_tok = 0 if is_err else rng.randint(85, 720)
        if i == 3:
            in_tok = 11400
            out_tok = 1950
        latency = rng.uniform(2200, 4600) if is_err else rng.uniform(240, 1280)
        cost = calculate_cost_usd(model, in_tok, out_tok)

        err_type, err_msg = (rng.choice(error_samples) if is_err else (None, None))
        p_idx = i % len(sample_prompts)
        tr = LLMTrace(
            trace_id=f"tr_demo_{uuid.uuid4().hex[:14]}",
            user_id=engineer.id,
            provider="openai" if model.startswith("gpt") else "multi-provider",
            model=model,
            prompt_version="v2.1" if i % 2 == 0 else "v1.0",
            prompt_text=sample_prompts[p_idx],
            response_text=None if is_err else sample_responses[p_idx],
            status="error" if is_err else "success",
            error_type=err_type,
            error_message=err_msg,
            input_tokens=in_tok,
            output_tokens=out_tok,
            total_tokens=in_tok + out_tok,
            latency_ms=round(latency, 2),
            cost_usd=cost,
            data_source="simulated_demo",
            environment="demo",
            created_at=ts,
        )
        db.add(tr)
        db.flush()
        created_traces.append(tr)

        db.add_all(
            [
                TraceSpan(
                    trace_pk=tr.id,
                    span_id=f"sp_{uuid.uuid4().hex[:8]}",
                    name="retrieval.context_lookup",
                    span_type="retriever",
                    status="success",
                    duration_ms=round(latency * 0.18, 2),
                    created_at=ts,
                ),
                TraceSpan(
                    trace_pk=tr.id,
                    span_id=f"sp_{uuid.uuid4().hex[:8]}",
                    name=f"llm.completion.{model}",
                    span_type="llm",
                    status="error" if is_err else "success",
                    duration_ms=round(latency * 0.78, 2),
                    error_message=err_msg,
                    created_at=ts,
                ),
            ]
        )

        if not is_err and i < 10:
            scores = evaluate_response_quality(
                tr.prompt_text,
                tr.response_text or "",
                reference_context=tr.response_text,
            )
            db.add(
                EvaluationRecord(
                    trace_pk=tr.id,
                    prompt_text=tr.prompt_text,
                    response_text=tr.response_text or "",
                    reference_context="Policy & telemetry reference baseline.",
                    human_verified_factual=(True if i < 3 else None),
                    human_rating=(5 if i < 3 else None),
                    human_feedback_note=("Verified by AI engineering lead" if i < 3 else None),
                    verified_by_email=(engineer.email if i < 3 else None),
                    data_source="simulated_demo",
                    created_at=ts,
                    **scores,
                )
            )

    # 5. Seed Initial Anomaly Findings & Alerts (clearly marked simulated_demo)
    db.add_all(
        [
            AnomalyFinding(
                anomaly_type="error_spike",
                severity="critical",
                title="Repeated 429 Rate-Limit Failures Detected",
                summary="Demo workload recorded clustered 429 Too Many Requests bursts during peak batch execution.",
                root_cause="Unthrottled concurrent worker retries exhausted provider tokens-per-minute quota.",
                recommended_fix="Add token-bucket rate smoothing and automatic fallback routing to gpt-4o-mini.",
                analysis_source="ml_error_clustering",
                data_source="simulated_demo",
            ),
            AnomalyFinding(
                anomaly_type="token_burst",
                severity="warning",
                title="Single-Request Token Spike (13,350 tokens)",
                summary="One trace consumed 6.4x more tokens than the workspace baseline average.",
                root_cause="Uncapped RAG document chunks appended to conversation history.",
                recommended_fix="Trim retrieved chunks to top-4 and enforce a 4,000 input token budget.",
                analysis_source="ml_statistical_zscore",
                data_source="simulated_demo",
            ),
        ]
    )

    db.add_all(
        [
            AlertEvent(
                category="failure",
                severity="critical",
                title="Demo Alert: 429 Rate Limit Cluster",
                message="Multiple simulated traces hit provider TPM quota.",
                status="active",
            ),
            AlertEvent(
                category="latency",
                severity="warning",
                title="Demo Alert: p95 Latency > 2400ms",
                message="Simulated timeout trace exceeded latency SLA threshold.",
                status="active",
            ),
        ]
    )

    db.commit()
