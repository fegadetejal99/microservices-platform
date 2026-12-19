# notification-service

Independent fan-out subscriber written in **Python** (port `8091`).

## Why this service exists
Demonstrates **Pub/Sub fan-out**:
- Both `websocket-service` and `notification-service` subscribe to the same Redis channel (`task.status.changed`).
- Adding this service required **zero changes** to `task-service` or `worker-service`.
- Whenever a task reaches `DONE` or `FAILED`, it logs a mock email/Slack notification and keeps the latest 50 notifications in memory.

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/health` | Service status and total notifications recorded. |
| `GET` | `/notifications` | Recent notifications (newest first). |

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `REDIS_URL` | `redis://localhost:6379/0` | Redis connection URL. |
| `TASK_STATUS_CHANNEL` | `task.status.changed` | Redis Pub/Sub channel to subscribe to. |
| `HTTP_PORT` | `8091` | HTTP server port. |
| `MAX_HISTORY` | `50` | Max notifications retained in memory. |
