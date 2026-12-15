# AetherPulse REST & WebSocket API Documentation

Interactive OpenAPI (Swagger) documentation is served automatically at `/docs` and ReDoc at `/redoc`.

## Health & Public Preview
- `GET /api/v1/health` — Database connectivity, dialect, environment, OpenAI status.
- `GET /api/v1/public/overview` — Public telemetry preview for the landing page (no auth).

## Authentication & Security
- `POST /api/v1/auth/register` — Register a new user (`role=member`), returns JWT bearer token.
- `POST /api/v1/auth/login` — Authenticate with email + bcrypt password, returns JWT bearer token.
- `GET /api/v1/auth/me` — Current user profile.
- `PUT /api/v1/auth/me` — Update profile name/organization.

## Telemetry Ingestion & Live LLM Execution
- `POST /api/v1/ingest/trace` — Ingest OpenTelemetry/Langfuse-compatible trace + spans. Auth via `X-API-Key: ap_live_...` or `Authorization: Bearer <jwt>`.
- `POST /api/v1/llm/execute` — Execute live OpenAI completion (when `OPENAI_API_KEY` is set) or labeled `simulated_demo` probe.
- `WS /ws/telemetry` — Real-time WebSocket stream broadcasting `new_trace` and `alert_triggered` events.

## Analytics, Traces, Prompts, Evaluations & Diagnostics
- `GET /api/v1/analytics/overview?source=all|live|simulated_demo`
- `GET /api/v1/monitoring/live`
- `GET /api/v1/analytics/tokens`
- `GET /api/v1/analytics/costs?granularity=daily|weekly|monthly`
- `GET /api/v1/analytics/performance`
- `GET /api/v1/traces` & `GET /api/v1/traces/{id}`
- `GET /api/v1/prompts` & `POST /api/v1/prompts`
- `GET /api/v1/evaluations`, `POST /api/v1/evaluations/run`, `POST /api/v1/evaluations/{id}/feedback`
- `GET /api/v1/diagnostics/errors` & `POST /api/v1/diagnostics/scan`

## Alerts, API Keys & Admin (RBAC)
- `GET /api/v1/alerts`, `PATCH /api/v1/alerts/{id}`, `GET/PUT /api/v1/alerts/rules`, `POST /api/v1/alerts/test-email`
- `GET/POST /api/v1/keys`, `DELETE /api/v1/keys/{id}`
- `GET /api/v1/admin/overview`, `PATCH /api/v1/admin/users/{id}` (Admin role required)
