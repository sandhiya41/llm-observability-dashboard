from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List
import numpy as np
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import AlertEvent, AnomalyFinding, LLMTrace, User
from ..security import get_current_user
from ..services.ai_engine import forecast_costs

router = APIRouter(prefix="/api/v1", tags=["Analytics & Monitoring"])


def _filter_traces_query(db: Session, source: str):
    q = db.query(LLMTrace)
    if source == "live":
        q = q.filter(LLMTrace.data_source != "simulated_demo")
    elif source == "simulated_demo":
        q = q.filter(LLMTrace.data_source == "simulated_demo")
    return q


def _serialize_trace_summary(t: LLMTrace) -> Dict[str, Any]:
    return {
        "id": t.id,
        "trace_id": t.trace_id,
        "model": t.model,
        "provider": t.provider,
        "prompt_version": t.prompt_version,
        "status": t.status,
        "input_tokens": t.input_tokens,
        "output_tokens": t.output_tokens,
        "total_tokens": t.total_tokens,
        "latency_ms": t.latency_ms,
        "cost_usd": t.cost_usd,
        "data_source": t.data_source,
        "created_at": t.created_at.isoformat() if t.created_at else None,
    }


def _compute_core_metrics(traces: List[LLMTrace]) -> Dict[str, Any]:
    total = len(traces)
    if total == 0:
        return {
            "total_requests": 0,
            "successful_requests": 0,
            "failed_requests": 0,
            "success_rate": 100.0,
            "avg_latency_ms": 0.0,
            "p50_latency_ms": 0.0,
            "p95_latency_ms": 0.0,
            "p99_latency_ms": 0.0,
            "input_tokens": 0,
            "output_tokens": 0,
            "total_tokens": 0,
            "total_cost_usd": 0.0,
        }

    success = sum(1 for t in traces if t.status == "success")
    failed = total - success
    latencies = np.array([t.latency_ms for t in traces], dtype=float)
    in_tok = sum(t.input_tokens for t in traces)
    out_tok = sum(t.output_tokens for t in traces)
    total_cost = sum(t.cost_usd for t in traces)

    return {
        "total_requests": total,
        "successful_requests": success,
        "failed_requests": failed,
        "success_rate": round((success / total) * 100.0, 2),
        "avg_latency_ms": round(float(np.mean(latencies)), 2),
        "p50_latency_ms": round(float(np.percentile(latencies, 50)), 2),
        "p95_latency_ms": round(float(np.percentile(latencies, 95)), 2),
        "p99_latency_ms": round(float(np.percentile(latencies, 99)), 2),
        "input_tokens": in_tok,
        "output_tokens": out_tok,
        "total_tokens": in_tok + out_tok,
        "total_cost_usd": round(total_cost, 4),
    }


def _build_timeseries(traces: List[LLMTrace], buckets: int = 7) -> List[Dict[str, Any]]:
    now = datetime.now(timezone.utc)
    grouped: Dict[str, List[LLMTrace]] = defaultdict(list)
    labels: List[str] = []
    for i in range(buckets - 1, -1, -1):
        day = (now - timedelta(days=i)).strftime("%b %d")
        labels.append(day)
        grouped[day] = []

    for t in traces:
        if not t.created_at:
            continue
        dt = t.created_at if t.created_at.tzinfo else t.created_at.replace(tzinfo=timezone.utc)
        lbl = dt.strftime("%b %d")
        if lbl in grouped:
            grouped[lbl].append(t)

    series = []
    for lbl in labels:
        items = grouped[lbl]
        reqs = len(items)
        ok = sum(1 for x in items if x.status == "success")
        err = reqs - ok
        lats = [x.latency_ms for x in items]
        series.append(
            {
                "label": lbl,
                "requests": reqs,
                "success_count": ok,
                "failed_count": err,
                "avg_latency_ms": round(float(np.mean(lats)), 1) if lats else 0.0,
                "p50_ms": round(float(np.percentile(lats, 50)), 1) if lats else 0.0,
                "p95_ms": round(float(np.percentile(lats, 95)), 1) if lats else 0.0,
                "errors": err,
                "input_tokens": sum(x.input_tokens for x in items),
                "output_tokens": sum(x.output_tokens for x in items),
                "total_tokens": sum(x.total_tokens for x in items),
                "cost_usd": round(sum(x.cost_usd for x in items), 5),
            }
        )
    return series


def _build_model_breakdown(traces: List[LLMTrace]) -> List[Dict[str, Any]]:
    by_model: Dict[str, List[LLMTrace]] = defaultdict(list)
    for t in traces:
        by_model[t.model].append(t)
    rows = []
    for model, items in by_model.items():
        reqs = len(items)
        ok = sum(1 for x in items if x.status == "success")
        lats = [x.latency_ms for x in items]
        in_tok = sum(x.input_tokens for x in items)
        out_tok = sum(x.output_tokens for x in items)
        total_tok = in_tok + out_tok
        total_sec = max(0.1, sum(lats) / 1000.0)
        rows.append(
            {
                "model": model,
                "requests": reqs,
                "success_rate": round((ok / reqs) * 100.0, 1) if reqs else 100.0,
                "avg_latency_ms": round(float(np.mean(lats)), 1) if lats else 0.0,
                "p95_latency_ms": round(float(np.percentile(lats, 95)), 1) if lats else 0.0,
                "input_tokens": in_tok,
                "output_tokens": out_tok,
                "total_tokens": total_tok,
                "avg_tokens": round(total_tok / reqs, 1) if reqs else 0.0,
                "tokens_per_sec": round(out_tok / total_sec, 1),
                "cost_usd": round(sum(x.cost_usd for x in items), 5),
            }
        )
    rows.sort(key=lambda r: r["requests"], reverse=True)
    return rows


@router.get("/public/overview")
def public_overview(db: Session = Depends(get_db)):
    traces = db.query(LLMTrace).order_by(LLMTrace.created_at.desc()).limit(250).all()
    metrics = _compute_core_metrics(traces)
    series = _build_timeseries(traces, buckets=7)
    live_count = sum(1 for t in traces if t.data_source != "simulated_demo")
    return {
        **metrics,
        "source": "openai_live" if live_count > 0 and live_count == len(traces) else "simulated_demo",
        "timeseries": series,
    }


@router.get("/analytics/overview")
def analytics_overview(
    source: str = Query(default="all"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    traces = (
        _filter_traces_query(db, source)
        .order_by(LLMTrace.created_at.desc())
        .limit(500)
        .all()
    )
    kpis = _compute_core_metrics(traces)
    active_alerts = (
        db.query(AlertEvent)
        .filter(AlertEvent.status == "active")
        .order_by(AlertEvent.created_at.desc())
        .limit(5)
        .all()
    )
    anomalies_count = db.query(AnomalyFinding).filter(AnomalyFinding.is_resolved.is_(False)).count()

    kpis["active_alerts_count"] = len(active_alerts)
    kpis["anomalies_count"] = anomalies_count

    return {
        "kpis": kpis,
        "timeseries": _build_timeseries(traces, buckets=7),
        "model_breakdown": _build_model_breakdown(traces),
        "recent_traces": [_serialize_trace_summary(t) for t in traces[:8]],
        "active_alerts": [
            {
                "id": a.id,
                "category": a.category,
                "severity": a.severity,
                "title": a.title,
                "message": a.message,
                "status": a.status,
                "created_at": a.created_at.isoformat() if a.created_at else None,
            }
            for a in active_alerts
        ],
    }


@router.get("/monitoring/live")
def monitoring_live(
    source: str = Query(default="all"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    traces = (
        _filter_traces_query(db, source)
        .order_by(LLMTrace.created_at.desc())
        .limit(250)
        .all()
    )
    return {
        "summary": _compute_core_metrics(traces),
        "models": _build_model_breakdown(traces),
        "recent_requests": [_serialize_trace_summary(t) for t in traces[:25]],
    }


@router.get("/analytics/tokens")
def analytics_tokens(
    source: str = Query(default="all"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    traces = (
        _filter_traces_query(db, source)
        .order_by(LLMTrace.created_at.desc())
        .limit(500)
        .all()
    )
    metrics = _compute_core_metrics(traces)
    total_tok = max(1, metrics["total_tokens"])
    return {
        "summary": {
            "total_tokens": metrics["total_tokens"],
            "input_tokens": metrics["input_tokens"],
            "output_tokens": metrics["output_tokens"],
            "input_share": round((metrics["input_tokens"] / total_tok) * 100.0, 1),
            "output_share": round((metrics["output_tokens"] / total_tok) * 100.0, 1),
            "avg_tokens_per_request": round(
                metrics["total_tokens"] / max(1, metrics["total_requests"]), 1
            ),
            "max_tokens_single_trace": max((t.total_tokens for t in traces), default=0),
        },
        "timeseries": _build_timeseries(traces, buckets=7),
        "by_model": _build_model_breakdown(traces),
    }


@router.get("/analytics/costs")
def analytics_costs(
    source: str = Query(default="all"),
    granularity: str = Query(default="daily"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    traces = (
        _filter_traces_query(db, source)
        .order_by(LLMTrace.created_at.desc())
        .limit(1000)
        .all()
    )
    now = datetime.now(timezone.utc)

    def _dt(t):
        return t.created_at if t.created_at.tzinfo else t.created_at.replace(tzinfo=timezone.utc)

    daily_cost = sum(t.cost_usd for t in traces if t.created_at and _dt(t) >= now - timedelta(days=1))
    weekly_cost = sum(t.cost_usd for t in traces if t.created_at and _dt(t) >= now - timedelta(days=7))
    monthly_cost = sum(t.cost_usd for t in traces if t.created_at and _dt(t) >= now - timedelta(days=30))

    buckets = 7 if granularity == "daily" else 4 if granularity == "weekly" else 6
    spend_series = _build_timeseries(traces, buckets=buckets)
    daily_series = _build_timeseries(traces, buckets=7)

    historical_vals = [p["cost_usd"] for p in daily_series]
    preds = forecast_costs(historical_vals, horizon=5)
    forecast_series = [
        {"label": p["label"], "actual_usd": p["cost_usd"], "predicted_usd": None}
        for p in daily_series
    ]
    for i, val in enumerate(preds, start=1):
        lbl = (now + timedelta(days=i)).strftime("%b %d")
        forecast_series.append({"label": lbl, "actual_usd": None, "predicted_usd": val})

    avg_daily = sum(historical_vals) / max(1, len(historical_vals))
    projected_monthly = round(avg_daily * 30.0, 2)

    models = _build_model_breakdown(traces)
    total_cost = max(0.000001, sum(m["cost_usd"] for m in models))
    model_comparison = [
        {
            "model": m["model"],
            "cost_usd": m["cost_usd"],
            "share_pct": round((m["cost_usd"] / total_cost) * 100.0, 1),
        }
        for m in models
    ]

    cost_spikes = []
    if historical_vals and max(historical_vals) > max(0.001, np.mean(historical_vals) * 2.0):
        cost_spikes.append(
            {
                "model": models[0]["model"] if models else "gpt-4o",
                "description": f"Peak window spend (${max(historical_vals):.4f}) exceeded 2x period mean (${np.mean(historical_vals):.4f}).",
            }
        )

    recommendations = [
        {
            "title": "Route classification & extraction workloads to gpt-4o-mini",
            "detail": "Replacing heavyweight model calls for simple JSON tasks reduces token expenditure by up to 80%.",
            "estimated_savings": "~65-80% on routine traffic",
        },
        {
            "title": "Enable prompt prefix caching & RAG top-k caps",
            "detail": "Trimming retrieved chunks above 4,000 input tokens prevents runaway per-request cost spikes.",
            "estimated_savings": "~25% input token reduction",
        },
    ]

    return {
        "summary": {
            "daily_cost_usd": round(daily_cost, 4),
            "weekly_cost_usd": round(weekly_cost, 4),
            "monthly_cost_usd": round(monthly_cost, 4),
            "projected_monthly_usd": projected_monthly,
        },
        "spend_series": spend_series,
        "forecast_series": forecast_series,
        "model_comparison": model_comparison,
        "cost_spikes": cost_spikes,
        "recommendations": recommendations,
    }


@router.get("/analytics/performance")
def analytics_performance(
    source: str = Query(default="all"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    traces = (
        _filter_traces_query(db, source)
        .order_by(LLMTrace.created_at.desc())
        .limit(500)
        .all()
    )
    metrics = _compute_core_metrics(traces)
    total = max(1, metrics["total_requests"])
    error_rate = round((metrics["failed_requests"] / total) * 100.0, 2)

    recommendations = [
        {
            "title": "Stream completions for interactive UI routes",
            "detail": "Reduces perceived Time-To-First-Token (TTFT) below 400ms on mobile 4G/5G networks.",
        },
        {
            "title": "Configure automatic fallback model on 429/504 errors",
            "detail": "Failover from primary model to gpt-4o-mini or gemini-2.5-flash protects API availability.",
        },
    ]

    return {
        "summary": {
            "p50_latency_ms": metrics["p50_latency_ms"],
            "p95_latency_ms": metrics["p95_latency_ms"],
            "p99_latency_ms": metrics["p99_latency_ms"],
            "availability_pct": metrics["success_rate"],
            "success_rate": metrics["success_rate"],
            "error_rate_pct": error_rate,
            "error_count": metrics["failed_requests"],
            "requests_per_minute": round(metrics["total_requests"] / 60.0, 2),
            "tokens_per_minute": round(metrics["total_tokens"] / 60.0, 0),
        },
        "timeseries": _build_timeseries(traces, buckets=7),
        "model_performance": _build_model_breakdown(traces),
        "recommendations": recommendations,
    }
