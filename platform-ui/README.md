# platform-ui

Web dashboard for the entire microservices platform (**Next.js 15 · React 19 · MUI · port `3000`**).
*(Formerly `websocket-ui` — renamed because it now demonstrates auth, tasks, live events, service health, and request tracing.)*

## What it demonstrates
- **Service Health strip** — live status for `gateway-service`, `auth-service`, `task-service`, and `websocket-service`.
- **Centralized Login** — signs in via `auth-service` (`demo` / `demo`) and attaches the Bearer JWT to protected requests.
- **Async Tasks + Live WebSocket Updates** — creates tasks in `task-service`, watches `QUEUED → RUNNING → DONE / FAILED` arrive live over STOMP `/topic/tasks`.
- **Trace Console** — logs each API call's `X-Trace-Id`, HTTP status, and latency.
- **Quick Links** — opens aggregated Swagger UI, Prometheus, and Grafana.

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_API_BASE_URL` | `http://localhost:8081` | Base URL of `gateway-service`. |

## Local Dev
```bash
npm install
npm run dev
```
