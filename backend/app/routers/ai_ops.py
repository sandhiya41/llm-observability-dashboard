from collections import Counter
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import (
    AnomalyFinding,
    EvaluationRecord,
    LLMTrace,
    PromptTemplate,
    User,
)
from ..schemas import (
    EvaluationFeedbackRequest,
    EvaluationRunRequest,
    PromptCreateRequest,
)
from ..security import get_current_user
from ..services.ai_engine import (
    classify_error,
    detect_suspicious_prompts,
    evaluate_response_quality,
    run_anomaly_scan,
)

router = APIRouter(prefix="/api/v1", tags=["Prompts, Evaluations & Diagnostics"])


@router.get("/prompts")
def list_prompts(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = db.query(PromptTemplate).order_by(PromptTemplate.created_at.desc()).all()
    return {
        "items": [
            {
                "id": p.id,
                "name": p.name,
                "version": p.version,
                "model": p.model,
                "template": p.template,
                "notes": p.notes,
                "usage_count": p.usage_count,
                "avg_latency_ms": p.avg_latency_ms,
                "avg_quality_score": p.avg_quality_score,
                "avg_cost_usd": p.avg_cost_usd,
                "created_at": p.created_at.isoformat() if p.created_at else None,
            }
            for p in items
        ]
    }


@router.post("/prompts", status_code=status.HTTP_201_CREATED)
def create_prompt(
    payload: PromptCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rec = PromptTemplate(
        name=payload.name.strip(),
        version=payload.version.strip(),
        model=payload.model.strip(),
        template=payload.template.strip(),
        notes=payload.notes,
        usage_count=0,
        avg_latency_ms=420.0,
        avg_quality_score=88.0,
        avg_cost_usd=0.0012,
        created_by=current_user.id,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return {"id": rec.id, "name": rec.name, "version": rec.version}


@router.get("/evaluations")
def list_evaluations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = db.query(EvaluationRecord).order_by(EvaluationRecord.created_at.desc()).limit(50).all()
    total = len(items)
    verified_count = sum(1 for e in items if e.human_verified_factual is not None)
    avg_q = round(sum(e.quality_score for e in items) / max(1, total), 1) if total else 0.0
    avg_h = round(sum(e.hallucination_risk for e in items) / max(1, total), 1) if total else 0.0

    return {
        "summary": {
            "total_evaluations": total,
            "avg_quality_score": avg_q,
            "avg_hallucination_risk": avg_h,
            "human_verified_count": verified_count,
            "unverified_count": total - verified_count,
        },
        "items": [
            {
                "id": e.id,
                "prompt_text": e.prompt_text,
                "response_text": e.response_text,
                "reference_context": e.reference_context,
                "relevance_score": e.relevance_score,
                "hallucination_risk": e.hallucination_risk,
                "factual_consistency_score": e.factual_consistency_score,
                "quality_score": e.quality_score,
                "evaluator_method": e.evaluator_method,
                "is_automated_estimate": e.is_automated_estimate,
                "human_verified_factual": e.human_verified_factual,
                "human_rating": e.human_rating,
                "human_feedback_note": e.human_feedback_note,
                "verified_by_email": e.verified_by_email,
                "data_source": e.data_source,
                "created_at": e.created_at.isoformat() if e.created_at else None,
            }
            for e in items
        ],
    }


@router.post("/evaluations/run", status_code=status.HTTP_201_CREATED)
def run_evaluation(
    payload: EvaluationRunRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    scores = evaluate_response_quality(
        payload.prompt_text, payload.response_text, payload.reference_context
    )
    rec = EvaluationRecord(
        prompt_text=payload.prompt_text,
        response_text=payload.response_text,
        reference_context=payload.reference_context,
        data_source="sdk_ingest",
        **scores,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return {"id": rec.id, **scores}


@router.post("/evaluations/{eval_id}/feedback")
def submit_evaluation_feedback(
    eval_id: int,
    payload: EvaluationFeedbackRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rec = db.query(EvaluationRecord).filter(EvaluationRecord.id == eval_id).first()
    if not rec:
        raise HTTPException(status_code=404, detail="Evaluation record not found")

    rec.human_verified_factual = payload.human_verified_factual
    rec.human_rating = payload.human_rating
    rec.human_feedback_note = payload.human_feedback_note
    rec.verified_by_email = current_user.email
    db.commit()
    return {"status": "verified", "id": rec.id}


@router.get("/diagnostics/errors")
def get_error_diagnostics(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    error_traces = (
        db.query(LLMTrace)
        .filter(LLMTrace.status == "error")
        .order_by(LLMTrace.created_at.desc())
        .limit(100)
        .all()
    )
    recent_traces = db.query(LLMTrace).order_by(LLMTrace.created_at.desc()).limit(100).all()

    grouped = Counter()
    sample_msg = {}
    for t in error_traces:
        cat = classify_error(t.error_message, t.error_type)
        grouped[cat] += 1
        if cat not in sample_msg:
            sample_msg[cat] = (t.error_message or "Execution failed")[:140]

    clusters = [
        {
            "error_category": cat,
            "count": count,
            "sample_message": sample_msg[cat],
        }
        for cat, count in grouped.most_common()
    ]

    anomalies = (
        db.query(AnomalyFinding)
        .order_by(AnomalyFinding.created_at.desc())
        .limit(20)
        .all()
    )

    return {
        "error_clusters": clusters,
        "suspicious_usage": detect_suspicious_prompts(recent_traces),
        "anomalies": [
            {
                "id": a.id,
                "anomaly_type": a.anomaly_type,
                "severity": a.severity,
                "title": a.title,
                "summary": a.summary,
                "root_cause": a.root_cause,
                "recommended_fix": a.recommended_fix,
                "analysis_source": a.analysis_source,
                "data_source": a.data_source,
                "is_resolved": a.is_resolved,
                "created_at": a.created_at.isoformat() if a.created_at else None,
            }
            for a in anomalies
        ],
    }


@router.post("/diagnostics/scan")
def trigger_anomaly_scan(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    count, _ = run_anomaly_scan(db)
    return {"status": "completed", "new_anomalies_found": count}
