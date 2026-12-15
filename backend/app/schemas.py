from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, EmailStr, Field


class UserOut(BaseModel):
    id: int
    email: EmailStr
    full_name: str
    organization: str
    role: str
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    organization: str = Field(default="Personal Workspace", max_length=160)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class UpdateProfileRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    organization: str = Field(default="Personal Workspace", max_length=160)


class LLMExecuteRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=16000)
    model: str = Field(default="gpt-4o-mini", max_length=96)
    mode: str = Field(default="auto")  # auto | openai | simulate
    simulate_failure: bool = False
    prompt_version: str = Field(default="v1.0", max_length=32)


class SpanIn(BaseModel):
    span_id: Optional[str] = None
    parent_span_id: Optional[str] = None
    name: str = Field(min_length=1, max_length=120)
    span_type: str = Field(default="llm", max_length=48)
    status: str = Field(default="success", max_length=32)
    duration_ms: float = Field(default=0.0, ge=0.0)
    error_message: Optional[str] = None
    attributes: Optional[Dict[str, Any]] = None


class IngestTraceRequest(BaseModel):
    trace_id: Optional[str] = None
    provider: str = Field(default="openai", max_length=64)
    model: str = Field(default="gpt-4o-mini", max_length=96)
    prompt_version: str = Field(default="v1.0", max_length=32)
    prompt_text: str = Field(min_length=1)
    response_text: Optional[str] = None
    status: str = Field(default="success", max_length=32)
    error_type: Optional[str] = None
    error_message: Optional[str] = None
    input_tokens: int = Field(default=0, ge=0)
    output_tokens: int = Field(default=0, ge=0)
    latency_ms: float = Field(default=0.0, ge=0.0)
    cost_usd: Optional[float] = Field(default=None, ge=0.0)
    environment: str = Field(default="production", max_length=32)
    spans: List[SpanIn] = Field(default_factory=list)


class PromptCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    version: str = Field(min_length=1, max_length=32)
    model: str = Field(default="gpt-4o-mini", max_length=96)
    template: str = Field(min_length=1)
    notes: Optional[str] = None


class EvaluationRunRequest(BaseModel):
    prompt_text: str = Field(min_length=1)
    response_text: str = Field(min_length=1)
    reference_context: Optional[str] = None


class EvaluationFeedbackRequest(BaseModel):
    human_verified_factual: bool
    human_rating: int = Field(ge=1, le=5)
    human_feedback_note: Optional[str] = None


class AlertRuleUpdateRequest(BaseModel):
    error_rate_threshold_pct: float = Field(ge=0.5, le=100.0)
    latency_threshold_ms: float = Field(ge=100.0, le=60000.0)
    daily_cost_threshold_usd: float = Field(ge=0.5, le=100000.0)
    token_spike_threshold: int = Field(ge=100, le=1000000)
    email_notifications_enabled: bool = False
    notification_email: Optional[str] = None


class AlertStatusUpdateRequest(BaseModel):
    status: str = Field(pattern="^(active|resolved)$")


class ApiKeyCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)


class AdminUserRoleUpdate(BaseModel):
    role: Optional[str] = Field(default=None, pattern="^(admin|member)$")
    is_active: Optional[bool] = None
