# Architecture Guide

This platform is designed to be **simple to read and easy to learn from**. Every microservice demonstrates one clear responsibility.

## High-Level Architecture

```mermaid
flowchart LR
    UI["platform-ui (Next.js :3000)"] --> GW["gateway-service (Spring Cloud Gateway :8081)"]
    GW --> AUTH["auth-service (Spring Boot :8082)"]
    GW --> TASK["task-service (FastAPI :8000)"]
    GW --> WS["websocket-service (Spring Boot :9999)"]
    CFG["config-service (Config Server :8888)"] -.-> GW
    CFG -.-> AUTH
    CFG -.-> WS
    TASK --> DB["PostgreSQL (:5432)"]
    TASK --> REDIS["Redis Pub/Sub (:6379)"]
    REDIS --> WORKER["worker-service (Python :8090)"]
    WORKER -->|"PATCH /api/tasks/{id}/status"| TASK
    WORKER --> REDIS
    REDIS --> WS
    REDIS --> NOTIFY["notification-service (Python :8091)"]
    WS -->|"STOMP /topic/tasks"| UI
    PROM["Prometheus (:9090)"] -.->|"scrape /metrics"| GW
    PROM -.-> AUTH
    PROM -.-> WS
    PROM -.-> TASK
    PROM -.-> CFG
    GRAF["Grafana (:3001)"] --> PROM
```

## End-to-End Task Flow

```mermaid
sequenceDiagram
    participant UI as platform-ui
    participant GW as gateway-service
    participant AUTH as auth-service
    participant TASK as task-service
    participant REDIS as Redis Pub/Sub
    participant WRK as worker-service
    participant WS as websocket-service

    UI->>GW: POST /api/auth/login (demo/demo)
    GW->>AUTH: Forward + X-Trace-Id
    AUTH-->>UI: Signed JWT token

    UI->>GW: POST /api/tasks (Bearer JWT)
    GW->>GW: RateLimit + JWT Check + TraceId
    GW->>TASK: Forward + X-Auth-User + X-Trace-Id
    TASK->>TASK: Save QUEUED in Postgres
    TASK->>REDIS: Publish task.created
    TASK-->>UI: 201 Created (QUEUED)

    REDIS->>WRK: Deliver task.created
    WRK->>TASK: PATCH /status (RUNNING)
    WRK->>REDIS: Publish task.status.changed (RUNNING)
    REDIS->>WS: Deliver event
    WS-->>UI: Push /topic/tasks (RUNNING)

    WRK->>TASK: PATCH /status (DONE or FAILED)
    WRK->>REDIS: Publish task.status.changed
    REDIS->>WS: Deliver event
    WS-->>UI: Push /topic/tasks (DONE or FAILED)
```

## Patterns Demonstrated & Where to Look

| Pattern | Why It Matters | Where in Code |
| --- | --- | --- |
| **API Gateway** | One URL for all clients; hides internal service ports. | `gateway-service/src/main/resources/application.yml` |
| **Centralized Config** | Shared settings live in one place instead of every repo. | `config-service/config-repo/` |
| **Centralized Auth (JWT)** | Login happens once; gateway validates tokens at the edge. | `auth-service/` + `gateway-service/.../JwtAuthGlobalFilter.java` |
| **Rate Limiting** | Stops traffic spikes from overwhelming backend services. | `gateway-service/.../RateLimitGlobalFilter.java` |
| **Circuit Breaker & Fallback** | Keeps the platform working when one service crashes. | `gateway-service/.../FallbackController.java` |
| **Polyglot Microservices** | Pick the right language per job (Java + Python + TypeScript). | `task-service/`, `worker-service/`, `auth-service/`, `platform-ui/` |
| **Database-per-Service** | Only `task-service` writes to Postgres; worker calls its API. | `task-service/app/database.py` + `worker-service/worker.py` |
| **Event-Driven Async Work** | Slow jobs don't block HTTP responses. | `task-service/app/events.py` + `worker-service/worker.py` |
| **Real-Time Push (WebSocket)** | Clients get live status changes without polling. | `websocket-service/.../TaskStatusEventListener.java` |
| **Pub/Sub Fan-Out** | Multiple independent consumers react to the same event. | `notification-service/notifier.py` |
| **Correlation IDs & Metrics** | Follow a request across services and monitor health. | `gateway-service/.../TraceIdGlobalFilter.java` + `monitoring/` |

## Try Each Pattern Live

1. **JWT Auth:** Click **Create Task** before logging in → gateway returns `401 Unauthorized`. Sign in (`demo` / `demo`) and try again → `201 Created`.
2. **Async Worker + Live Push:** Create a task → watch it change `QUEUED → RUNNING → DONE` automatically in the UI.
3. **Failure Handling:** Click **Demo Failure** (title contains `"fail"`) → worker transitions it to `FAILED` without crashing anything else.
4. **Fault Isolation (Circuit Breaker):** Run `docker compose stop task-service`, refresh health in the UI, and try creating a task → gateway returns a clean `503` fallback while login and WebSocket health stay green.
5. **Centralized Config:** Visit http://localhost:8888/gateway-service/default to inspect the merged configuration served by Spring Cloud Config.
6. **Observability:** Open http://localhost:9090 (query `up` or `task_service_tasks_created_total`) and http://localhost:3001 (Grafana, `admin` / `admin`).
7. **Aggregated API Docs:** Open http://localhost:8081/swagger-ui.html and switch between `auth-service`, `task-service`, and `websocket-service`.
