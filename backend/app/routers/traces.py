import json
import uuid
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import EvaluationRecord, LLMTrace, TraceSpan, User
from ..schemas import IngestTraceRequest, LLMExecuteRequest
from ..security import get_current_user, verify_ingest_api_key
from ..services.ai_engine import (
    evaluate_response_quality,
    evaluate_trace_alerts,
    execute_llm_and_record,
)
from ..services.pricing import calculate_cost_usd
from ..services.realtime import ws_manager

router = APIRouter(prefix="/api/v1", tags=["Traces & Ingestion"])


@router.get("/traces")
def list_traces(
    source: str = Query(default="all"),
    status_filter: str = Query(default="all", alias="status"),
    search: str = Query(default=""),
    limit: int = Query(default=50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(LLMTrace)
    if source == "live":
        q = q.filter(LLMTrace.data_source != "simulated_demo")
    elif source == "simulated_demo":
        q = q.filter(LLMTrace.data_source == "simulated_demo")

    if status_filter in ("success", "error"):
        q = q.filter(LLMTrace.status == status_filter)

    if search.strip():
        term = f"%{search.strip()}%"
        q = q.filter(
            or_(
                LLMTrace.trace_id.ilike(term),
                LLMTrace.model.ilike(term),
                LLMTrace.prompt_text.ilike(term),
                LLMTrace.error_message.ilike(term),
            )
        )

    items = q.order_by(LLMTrace.created_at.desc()).limit(limit).all()
    return {
        "items": [
            {
                "id": t.id,
                "trace_id": t.trace_id,
                "provider": t.provider,
                "model": t.model,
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
            for t in items
        ]
    }


@router.get("/traces/{trace_pk}")
def get_trace_detail(
    trace_pk: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    t = db.query(LLMTrace).filter(LLMTrace.id == trace_pk).first()
    if not t:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Trace not found")
    spans = (
        db.query(TraceSpan)
        .filter(TraceSpan.trace_pk == t.id)
        .order_by(TraceSpan.id.asc())
        .all()
    )
    return {
        "id": t.id,
        "trace_id": t.trace_id,
        "provider": t.provider,
        "model": t.model,
        "prompt_version": t.prompt_version,
        "prompt_text": t.prompt_text,
        "response_text": t.response_text,
        "status": t.status,
        "error_type": t.error_type,
        "error_message": t.error_message,
        "input_tokens": t.input_tokens,
        "output_tokens": t.output_tokens,
        "total_tokens": t.total_tokens,
        "latency_ms": t.latency_ms,
        "cost_usd": t.cost_usd,
        "data_source": t.data_source,
        "environment": t.environment,
        "created_at": t.created_at.isoformat() if t.created_at else None,
        "spans": [
            {
                "id": s.id,
                "span_id": s.span_id,
                "parent_span_id": s.parent_span_id,
                "name": s.name,
                "span_type": s.span_type,
                "status": s.status,
                "duration_ms": s.duration_ms,
                "error_message": s.error_message,
            }
            for s in spans
        ],
    }


@router.post("/llm/execute")
async def execute_llm_probe(
    payload: LLMExecuteRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    trace_rec = execute_llm_and_record(
        db=db,
        user_id=current_user.id,
        prompt=payload.prompt,
        model=payload.model,
        mode=payload.mode,
        simulate_failure=payload.simulate_failure,
        prompt_version=payload.prompt_version,
    )
    await ws_manager.broadcast(
        "new_trace",
        {
            "trace_id": trace_rec.trace_id,
            "model": trace_rec.model,
            "status": trace_rec.status,
            "latency_ms": trace_rec.latency_ms,
            "data_source": trace_rec.data_source,
        },
    )
    return {
        "id": trace_rec.id,
        "trace_id": trace_rec.trace_id,
        "model": trace_rec.model,
        "status": trace_rec.status,
        "data_source": trace_rec.data_source,
        "response_text": trace_rec.response_text,
        "error_message": trace_rec.error_message,
        "input_tokens": trace_rec.input_tokens,
        "output_tokens": trace_rec.output_tokens,
        "total_tokens": trace_rec.total_tokens,
        "latency_ms": trace_rec.latency_ms,
        "cost_usd": trace_rec.cost_usd,
    }


@router.post("/ingest/trace", status_code=status.HTTP_201_CREATED)
async def ingest_external_trace(
    payload: IngestTraceRequest,
    owner: User = Depends(verify_ingest_api_key),
    db: Session = Depends(get_db),
):
    trace_uid = payload.trace_id or f"tr_{uuid.uuid4().hex[:20]}"
    total_tokens = payload.input_tokens + payload.output_tokens
    cost = (
        payload.cost_usd
        if payload.cost_usd is not None
        else calculate_cost_usd(payload.model, payload.input_tokens, payload.output_tokens)
    )

    tr = LLMTrace(
        trace_id=trace_uid,
        user_id=owner.id,
        provider=payload.provider,
        model=payload.model,
        prompt_version=payload.prompt_version,
        prompt_text=payload.prompt_text,
        response_text=payload.response_text,
        status=payload.status,
        error_type=payload.error_type,
        error_message=payload.error_message,
        input_tokens=payload.input_tokens,
        output_tokens=payload.output_tokens,
        total_tokens=total_tokens,
        latency_ms=payload.latency_ms,
        cost_usd=cost,
        data_source="sdk_ingest",
        environment=payload.environment,
    )
    db.add(tr)
    db.flush()

    if payload.spans:
        for sp in payload.spans:
            db.add(
                TraceSpan(
                    trace_pk=tr.id,
                    span_id=sp.span_id or f"sp_{uuid.uuid4().hex[:10]}",
                    parent_span_id=sp.parent_span_id,
                    name=sp.name,
                    span_type=sp.span_type,
                    status=sp.status,
                    duration_ms=sp.duration_ms,
                    error_message=sp.error_message,
                    attributes_json=json.dumps(sp.attributes) if sp.attributes else None,
                )
            )
    else:
        db.add(
            TraceSpan(
                trace_pk=tr.id,
                span_id=f"sp_{uuid.uuid4().hex[:10]}",
                name=f"llm.completion.{payload.model}",
                span_type="llm",
                status=payload.status,
                duration_ms=payload.latency_ms,
                error_message=payload.error_message,
            )
        )

    if payload.response_text and payload.status == "success":
        scores = evaluate_response_quality(payload.prompt_text, payload.response_text)
        db.add(
            EvaluationRecord(
                trace_pk=tr.id,
                prompt_text=payload.prompt_text,
                response_text=payload.response_text,
                data_source="sdk_ingest",
                **scores,
            )
        )

    alerts = evaluate_trace_alerts(db, tr)
    db.commit()
    db.refresh(tr)

    await ws_manager.broadcast(
        "new_trace",
        {
            "trace_id": tr.trace_id,
            "model": tr.model,
            "status": tr.status,
            "latency_ms": tr.latency_ms,
            "data_source": "sdk_ingest",
        },
    )
    for alert in alerts:
        await ws_manager.broadcast(
            "alert_triggered",
            {
                "alert": {
                    "id": alert.id,
                    "title": alert.title,
                    "message": alert.message,
                    "severity": alert.severity,
                    "status": alert.status,
                    "created_at": alert.created_at.isoformat() if alert.created_at else None,
                }
            },
        )

    return {
        "id": tr.id,
        "trace_id": tr.trace_id,
        "status": "ingested",
        "data_source": "sdk_ingest",
    }
