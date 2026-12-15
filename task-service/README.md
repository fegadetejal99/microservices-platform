# task-service

Domain microservice written in **Python / FastAPI** (port `8000`).

## Why this service exists
Demonstrates three core microservice patterns:
1. **Polyglot stack** — Python FastAPI running side by side with Java Spring Boot services.
2. **Database-per-service** — owns the `tasks` table in PostgreSQL (or local SQLite fallback); no other service writes to this database directly.
3. **Event publishing** — emits a `task.created` event to Redis Pub/Sub so background workers and real-time notifications stay loosely coupled.

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/api/tasks` | Creates a task (`QUEUED`) and publishes `task.created` to Redis. |
| `GET` | `/api/tasks` | Lists recent tasks (newest first). |
| `GET` | `/api/tasks/{id}` | Returns a single task by ID. |
| `PATCH` | `/api/tasks/{id}/status` | Internal endpoint called by `worker-service` to persist status updates. |
| `GET` | `/api/tasks/health` | Health check reporting database and Redis connectivity. |
| `GET` | `/metrics` | Prometheus metrics (`task_service_tasks_created_total`, etc.). |
| `GET` | `/docs` | FastAPI Swagger UI (also aggregated in `gateway-service`). |

## Headers Read
- `X-Auth-User` — injected by `gateway-service` after validating the JWT.
- `X-Trace-Id` — correlation ID propagated across API calls and emitted events.

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `DATABASE_URL` | `sqlite:///./tasks.db` | SQLAlchemy DB URL (PostgreSQL in Docker Compose). |
| `REDIS_URL` | `redis://localhost:6379/0` | Redis connection URL. |
| `REDIS_ENABLED` | `true` | Toggle event publishing. |
| `TASK_CREATED_CHANNEL` | `task.created` | Redis Pub/Sub channel for new tasks. |
