from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import relationship
from .database import Base


def utcnow():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    full_name = Column(String(120), nullable=False)
    organization = Column(String(160), default="Personal Workspace", nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(32), default="member", nullable=False)  # 'admin' | 'member'
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    api_keys = relationship("ApiKey", back_populates="user", cascade="all, delete-orphan")


class ApiKey(Base):
    __tablename__ = "api_keys"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    name = Column(String(120), nullable=False)
    key_prefix = Column(String(32), nullable=False)
    key_hash = Column(String(128), unique=True, index=True, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    last_used_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="api_keys")


class LLMTrace(Base):
    __tablename__ = "llm_traces"

    id = Column(Integer, primary_key=True, index=True)
    trace_id = Column(String(64), unique=True, index=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    provider = Column(String(64), default="openai", nullable=False)
    model = Column(String(96), index=True, nullable=False)
    prompt_version = Column(String(32), default="v1.0", nullable=False)
    prompt_text = Column(Text, nullable=False)
    response_text = Column(Text, nullable=True)
    status = Column(String(32), index=True, default="success", nullable=False)  # success | error
    error_type = Column(String(64), nullable=True)
    error_message = Column(Text, nullable=True)
    input_tokens = Column(Integer, default=0, nullable=False)
    output_tokens = Column(Integer, default=0, nullable=False)
    total_tokens = Column(Integer, default=0, nullable=False)
    latency_ms = Column(Float, default=0.0, nullable=False)
    cost_usd = Column(Float, default=0.0, nullable=False)
    # Clearly distinguishes simulated demo telemetry vs live API / OTel ingest
    data_source = Column(String(32), index=True, default="sdk_ingest", nullable=False)
    environment = Column(String(32), default="production", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, index=True, nullable=False)

    spans = relationship("TraceSpan", back_populates="trace", cascade="all, delete-orphan")
    evaluations = relationship("EvaluationRecord", back_populates="trace", cascade="all, delete-orphan")


class TraceSpan(Base):
    __tablename__ = "trace_spans"

    id = Column(Integer, primary_key=True, index=True)
    trace_pk = Column(Integer, ForeignKey("llm_traces.id", ondelete="CASCADE"), nullable=False, index=True)
    span_id = Column(String(64), nullable=False)
    parent_span_id = Column(String(64), nullable=True)
    name = Column(String(120), nullable=False)
    span_type = Column(String(48), default="llm", nullable=False)
    status = Column(String(32), default="success", nullable=False)
    duration_ms = Column(Float, default=0.0, nullable=False)
    error_message = Column(Text, nullable=True)
    attributes_json = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    trace = relationship("LLMTrace", back_populates="spans")


class PromptTemplate(Base):
    __tablename__ = "prompt_templates"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), index=True, nullable=False)
    version = Column(String(32), nullable=False)
    model = Column(String(96), default="gpt-4o-mini", nullable=False)
    template = Column(Text, nullable=False)
    notes = Column(Text, nullable=True)
    usage_count = Column(Integer, default=0, nullable=False)
    avg_latency_ms = Column(Float, default=0.0, nullable=False)
    avg_quality_score = Column(Float, default=0.0, nullable=False)
    avg_cost_usd = Column(Float, default=0.0, nullable=False)
    created_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class EvaluationRecord(Base):
    __tablename__ = "evaluation_records"

    id = Column(Integer, primary_key=True, index=True)
    trace_pk = Column(Integer, ForeignKey("llm_traces.id", ondelete="SET NULL"), nullable=True)
    prompt_text = Column(Text, nullable=False)
    response_text = Column(Text, nullable=False)
    reference_context = Column(Text, nullable=True)
    # Automated estimate fields
    relevance_score = Column(Float, default=0.0, nullable=False)
    hallucination_risk = Column(Float, default=0.0, nullable=False)
    factual_consistency_score = Column(Float, default=0.0, nullable=False)
    quality_score = Column(Float, default=0.0, nullable=False)
    evaluator_method = Column(String(64), default="heuristic_v1", nullable=False)
    is_automated_estimate = Column(Boolean, default=True, nullable=False)
    # Human verification fields (distinct from automated estimate)
    human_verified_factual = Column(Boolean, nullable=True)
    human_rating = Column(Integer, nullable=True)
    human_feedback_note = Column(Text, nullable=True)
    verified_by_email = Column(String(255), nullable=True)
    data_source = Column(String(32), default="sdk_ingest", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    trace = relationship("LLMTrace", back_populates="evaluations")


class AnomalyFinding(Base):
    __tablename__ = "anomaly_findings"

    id = Column(Integer, primary_key=True, index=True)
    anomaly_type = Column(String(64), nullable=False)  # error_spike | latency_anomaly | token_burst | cost_spike
    severity = Column(String(32), default="warning", nullable=False)  # warning | critical
    title = Column(String(180), nullable=False)
    summary = Column(Text, nullable=False)
    root_cause = Column(Text, nullable=False)
    recommended_fix = Column(Text, nullable=False)
    analysis_source = Column(String(48), default="ml_statistical_zscore", nullable=False)
    data_source = Column(String(32), default="sdk_ingest", nullable=False)
    is_resolved = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class AlertRule(Base):
    __tablename__ = "alert_rules"

    id = Column(Integer, primary_key=True, index=True)
    error_rate_threshold_pct = Column(Float, default=5.0, nullable=False)
    latency_threshold_ms = Column(Float, default=2500.0, nullable=False)
    daily_cost_threshold_usd = Column(Float, default=25.0, nullable=False)
    token_spike_threshold = Column(Integer, default=12000, nullable=False)
    email_notifications_enabled = Column(Boolean, default=False, nullable=False)
    notification_email = Column(String(255), nullable=True)
    updated_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class AlertEvent(Base):
    __tablename__ = "alert_events"

    id = Column(Integer, primary_key=True, index=True)
    category = Column(String(64), nullable=False)  # failure | latency | cost | tokens | health
    severity = Column(String(32), default="warning", nullable=False)
    title = Column(String(180), nullable=False)
    message = Column(Text, nullable=False)
    status = Column(String(32), default="active", nullable=False)  # active | resolved
    email_sent = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, index=True, nullable=False)
