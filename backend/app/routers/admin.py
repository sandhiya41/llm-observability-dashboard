from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from ..config import get_settings
from ..database import engine, get_db
from ..models import AlertEvent, AlertRule, ApiKey, User
from ..schemas import (
    AdminUserRoleUpdate,
    AlertRuleUpdateRequest,
    AlertStatusUpdateRequest,
    ApiKeyCreateRequest,
)
from ..security import generate_api_key, get_current_user, require_admin
from ..services.email_service import send_alert_email

router = APIRouter(prefix="/api/v1", tags=["Alerts, Keys & Admin"])
settings = get_settings()


@router.get("/alerts")
def list_alerts(
    limit: int = Query(default=50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = db.query(AlertEvent).order_by(AlertEvent.created_at.desc()).limit(limit).all()
    return {
        "items": [
            {
                "id": a.id,
                "category": a.category,
                "severity": a.severity,
                "title": a.title,
                "message": a.message,
                "status": a.status,
                "email_sent": a.email_sent,
                "created_at": a.created_at.isoformat() if a.created_at else None,
            }
            for a in items
        ]
    }


@router.patch("/alerts/{alert_id}")
def update_alert_status(
    alert_id: int,
    payload: AlertStatusUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    alert = db.query(AlertEvent).filter(AlertEvent.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.status = payload.status
    db.commit()
    return {"id": alert.id, "status": alert.status}


@router.get("/alerts/rules")
def get_alert_rules(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rule = db.query(AlertRule).first()
    if not rule:
        rule = AlertRule()
        db.add(rule)
        db.commit()
        db.refresh(rule)
    return {
        "error_rate_threshold_pct": rule.error_rate_threshold_pct,
        "latency_threshold_ms": rule.latency_threshold_ms,
        "daily_cost_threshold_usd": rule.daily_cost_threshold_usd,
        "token_spike_threshold": rule.token_spike_threshold,
        "email_notifications_enabled": rule.email_notifications_enabled,
        "notification_email": rule.notification_email or "",
    }


@router.put("/alerts/rules")
def update_alert_rules(
    payload: AlertRuleUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rule = db.query(AlertRule).first()
    if not rule:
        rule = AlertRule()
        db.add(rule)
    rule.error_rate_threshold_pct = payload.error_rate_threshold_pct
    rule.latency_threshold_ms = payload.latency_threshold_ms
    rule.daily_cost_threshold_usd = payload.daily_cost_threshold_usd
    rule.token_spike_threshold = payload.token_spike_threshold
    rule.email_notifications_enabled = payload.email_notifications_enabled
    rule.notification_email = payload.notification_email
    rule.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"status": "updated"}


@router.post("/alerts/test-email")
def trigger_test_alert(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rule = db.query(AlertRule).first()
    recipient = (rule.notification_email if rule and rule.notification_email else current_user.email)
    delivered, msg = send_alert_email(
        recipient,
        "Test Notification from AetherPulse",
        "Your LLM Observability alert pipeline is active and reachable.",
    )
    event = AlertEvent(
        category="health",
        severity="warning",
        title="Test Health Alert Triggered",
        message=msg,
        status="active",
        email_sent=delivered,
    )
    db.add(event)
    db.commit()
    return {"delivered": delivered, "message": msg}


@router.get("/keys")
def list_api_keys(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    keys = (
        db.query(ApiKey)
        .filter(ApiKey.user_id == current_user.id, ApiKey.is_active.is_(True))
        .order_by(ApiKey.created_at.desc())
        .all()
    )
    return {
        "items": [
            {
                "id": k.id,
                "name": k.name,
                "key_prefix": k.key_prefix,
                "last_used_at": k.last_used_at.isoformat() if k.last_used_at else None,
                "created_at": k.created_at.isoformat() if k.created_at else None,
            }
            for k in keys
        ]
    }


@router.post("/keys", status_code=status.HTTP_201_CREATED)
def create_api_key(
    payload: ApiKeyCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    raw_key, prefix, key_hash = generate_api_key()
    rec = ApiKey(
        user_id=current_user.id,
        name=payload.name.strip(),
        key_prefix=prefix,
        key_hash=key_hash,
        is_active=True,
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return {"id": rec.id, "name": rec.name, "key_prefix": prefix, "raw_key": raw_key}


@router.delete("/keys/{key_id}")
def revoke_api_key(
    key_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rec = (
        db.query(ApiKey)
        .filter(ApiKey.id == key_id, ApiKey.user_id == current_user.id)
        .first()
    )
    if not rec:
        raise HTTPException(status_code=404, detail="API key not found")
    rec.is_active = False
    db.commit()
    return {"status": "revoked"}


@router.get("/admin/overview")
def admin_overview(
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    users = db.query(User).order_by(User.created_at.desc()).all()
    return {
        "system": {
            "environment": settings.ENVIRONMENT,
            "database_dialect": engine.dialect.name,
            "database_status": "connected",
            "openai_configured": bool(settings.OPENAI_API_KEY),
            "rate_limit": settings.RATE_LIMIT_DEFAULT,
        },
        "users": [
            {
                "id": u.id,
                "email": u.email,
                "full_name": u.full_name,
                "organization": u.organization,
                "role": u.role,
                "is_active": u.is_active,
                "created_at": u.created_at.isoformat() if u.created_at else None,
            }
            for u in users
        ],
    }


@router.patch("/admin/users/{user_id}")
def admin_update_user(
    user_id: int,
    payload: AdminUserRoleUpdate,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    if payload.role is not None:
        target.role = payload.role
    if payload.is_active is not None:
        target.is_active = payload.is_active
    db.commit()
    return {"id": target.id, "role": target.role, "is_active": target.is_active}
