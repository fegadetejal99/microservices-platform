# worker-service

Asynchronous background worker written in **Python** (health endpoint on port `8090`).

## Why this service exists
Demonstrates **event-driven, decoupled background processing**:
- `task-service` returns immediately after queuing a task instead of blocking the HTTP response.
- `worker-service` consumes `task.created` events from Redis Pub/Sub at its own pace.
- If a task title contains `"fail"`, the worker simulates a failure (`FAILED`), making error handling easy to demo in `websocket-ui`.
- Respects **database-per-service**: it calls `PATCH /api/tasks/{id}/status` on `task-service` instead of touching PostgreSQL directly.
- Publishes `task.status.changed` events to Redis, which `websocket-service` forwards to connected browsers over STOMP.

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `REDIS_URL` | `redis://localhost:6379/0` | Redis connection URL. |
| `TASK_SERVICE_URL` | `http://localhost:8000` | Base URL for `task-service`. |
| `TASK_CREATED_CHANNEL` | `task.created` | Channel to consume from. |
| `TASK_STATUS_CHANNEL` | `task.status.changed` | Channel to publish status updates to. |
| `WORK_DELAY_SECONDS` | `2.0` | Simulated processing duration per task. |
| `HEALTH_PORT` | `8090` | HTTP port for `/health`. |
