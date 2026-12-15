-- PostgreSQL Schema Reference for AetherPulse LLM Observability Dashboard
-- Managed automatically via Alembic (`alembic upgrade head`).

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    full_name VARCHAR(120) NOT NULL,
    organization VARCHAR(160) NOT NULL DEFAULT 'Personal Workspace',
    hashed_password VARCHAR(255) NOT NULL,
    role VARCHAR(32) NOT NULL DEFAULT 'member',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS api_keys (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    key_prefix VARCHAR(32) NOT NULL,
    key_hash VARCHAR(128) NOT NULL UNIQUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS llm_traces (
    id SERIAL PRIMARY KEY,
    trace_id VARCHAR(64) NOT NULL UNIQUE,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    provider VARCHAR(64) NOT NULL DEFAULT 'openai',
    model VARCHAR(96) NOT NULL,
    prompt_version VARCHAR(32) NOT NULL DEFAULT 'v1.0',
    prompt_text TEXT NOT NULL,
    response_text TEXT,
    status VARCHAR(32) NOT NULL DEFAULT 'success',
    error_type VARCHAR(64),
    error_message TEXT,
    input_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    total_tokens INTEGER NOT NULL DEFAULT 0,
    latency_ms DOUBLE PRECISION NOT NULL DEFAULT 0,
    cost_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
    data_source VARCHAR(32) NOT NULL DEFAULT 'sdk_ingest',
    environment VARCHAR(32) NOT NULL DEFAULT 'production',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trace_spans (
    id SERIAL PRIMARY KEY,
    trace_pk INTEGER NOT NULL REFERENCES llm_traces(id) ON DELETE CASCADE,
    span_id VARCHAR(64) NOT NULL,
    parent_span_id VARCHAR(64),
    name VARCHAR(120) NOT NULL,
    span_type VARCHAR(48) NOT NULL DEFAULT 'llm',
    status VARCHAR(32) NOT NULL DEFAULT 'success',
    duration_ms DOUBLE PRECISION NOT NULL DEFAULT 0,
    error_message TEXT,
    attributes_json TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS prompt_templates (
    id SERIAL PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    version VARCHAR(32) NOT NULL,
    model VARCHAR(96) NOT NULL DEFAULT 'gpt-4o-mini',
    template TEXT NOT NULL,
    notes TEXT,
    usage_count INTEGER NOT NULL DEFAULT 0,
    avg_latency_ms DOUBLE PRECISION NOT NULL DEFAULT 0,
    avg_quality_score DOUBLE PRECISION NOT NULL DEFAULT 0,
    avg_cost_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS evaluation_records (
    id SERIAL PRIMARY KEY,
    trace_pk INTEGER REFERENCES llm_traces(id) ON DELETE SET NULL,
    prompt_text TEXT NOT NULL,
    response_text TEXT NOT NULL,
    reference_context TEXT,
    relevance_score DOUBLE PRECISION NOT NULL,
    hallucination_risk DOUBLE PRECISION NOT NULL,
    factual_consistency_score DOUBLE PRECISION NOT NULL,
    quality_score DOUBLE PRECISION NOT NULL,
    evaluator_method VARCHAR(64) NOT NULL,
    is_automated_estimate BOOLEAN NOT NULL DEFAULT TRUE,
    human_verified_factual BOOLEAN,
    human_rating INTEGER,
    human_feedback_note TEXT,
    verified_by_email VARCHAR(255),
    data_source VARCHAR(32) NOT NULL DEFAULT 'sdk_ingest',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS anomaly_findings (
    id SERIAL PRIMARY KEY,
    anomaly_type VARCHAR(64) NOT NULL,
    severity VARCHAR(32) NOT NULL DEFAULT 'warning',
    title VARCHAR(180) NOT NULL,
    summary TEXT NOT NULL,
    root_cause TEXT NOT NULL,
    recommended_fix TEXT NOT NULL,
    analysis_source VARCHAR(48) NOT NULL,
    data_source VARCHAR(32) NOT NULL DEFAULT 'sdk_ingest',
    is_resolved BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS alert_rules (
    id SERIAL PRIMARY KEY,
    error_rate_threshold_pct DOUBLE PRECISION NOT NULL DEFAULT 5.0,
    latency_threshold_ms DOUBLE PRECISION NOT NULL DEFAULT 2500.0,
    daily_cost_threshold_usd DOUBLE PRECISION NOT NULL DEFAULT 25.0,
    token_spike_threshold INTEGER NOT NULL DEFAULT 12000,
    email_notifications_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    notification_email VARCHAR(255),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS alert_events (
    id SERIAL PRIMARY KEY,
    category VARCHAR(64) NOT NULL,
    severity VARCHAR(32) NOT NULL DEFAULT 'warning',
    title VARCHAR(180) NOT NULL,
    message TEXT NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'active',
    email_sent BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
