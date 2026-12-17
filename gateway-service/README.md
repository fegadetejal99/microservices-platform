# gateway-service

Single entry point (API Gateway) built with **Spring Cloud Gateway** (Java 17 · port `8081`).

## Why this service exists
Clients (`websocket-ui`, `curl`, mobile apps) only talk to **one address** (`http://localhost:8081`). The gateway handles cross-cutting concerns once at the edge:

1. **Routing** — forwards requests to `auth-service`, `task-service`, and `websocket-service` (REST + WebSocket).
2. **Correlation ID (`TraceIdGlobalFilter`)** — adds/propagates `X-Trace-Id` on every request and response and logs duration.
3. **Rate limiting (`RateLimitGlobalFilter`)** — per-IP fixed-window limiter on `/api/**` returning `429 Too Many Requests` when exceeded.
4. **Edge JWT Auth (`JwtAuthGlobalFilter`)** — validates Bearer JWTs on protected `/api/tasks/**` routes and injects `X-Auth-User`.
5. **Circuit breaker & fallback (`FallbackController`)** — Resilience4j returns a friendly `503` JSON when a downstream service is down so other services keep working.
6. **Aggregated OpenAPI / Swagger UI** — `/swagger-ui.html` brings together docs from `auth-service`, `task-service`, and `websocket-service`.
7. **Metrics** — exposes `/actuator/health`, `/actuator/gateway/routes`, and `/actuator/prometheus`.

## Key Routes

| Gateway Path | Upstream Service | Protected by JWT |
| --- | --- | --- |
| `/api/auth/**` | `auth-service:8082` | No |
| `/api/tasks/health` | `task-service:8000` | No |
| `/api/tasks/**` | `task-service:8000` | Yes |
| `/api/websocket/**` | `websocket-service:9999` | No |
| `/proxy/**` | `websocket-service:9999` (strips `/proxy`) | No |
| `/proxy/ws/**` | `websocket-service:9999` (SockJS/STOMP) | No |
| `/swagger-ui.html` | Aggregated OpenAPI docs | No |

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `SERVER_PORT` | `8081` | Gateway HTTP port. |
| `AUTH_SERVICE_URL` | `http://auth-service:8082` | Upstream `auth-service`. |
| `TASK_SERVICE_URL` | `http://task-service:8000` | Upstream `task-service`. |
| `WEBSOCKET_SERVICE_URL` | `http://websocket-service:9999` | Upstream `websocket-service`. |
| `AUTH_ENABLED` | `true` | Enable/disable edge JWT validation. |
| `JWT_SECRET` | `dev-only-change-me-...` | Must match `auth-service`. |
| `RATE_LIMIT_ENABLED` | `true` | Enable/disable per-IP rate limiting. |
| `RATE_LIMIT_MAX_REQUESTS` | `60` | Allowed `/api/**` requests per window. |
| `RATE_LIMIT_WINDOW_SECONDS` | `60` | Rate-limit window length. |
| `ALLOWED_ORIGIN` | `http://localhost:3000` | Allowed CORS origin. |
