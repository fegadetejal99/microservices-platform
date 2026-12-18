# websocket-service

Real-time WebSocket notification backend (Java 17 · Spring Boot 3.3 · port `9999`).

## Why this service exists
Keeps persistent browser connections (**STOMP over SockJS**) isolated from stateless REST APIs and background workers:
- Exposes `/websocket-endpoint` for SockJS/STOMP clients.
- Subscribes to the Redis Pub/Sub channel `task.status.changed` and forwards events to **`/topic/tasks`** for live UI updates.
- Supports `@WebSocketNotify` (Spring AOP) to automatically push REST responses to `/topic/messages`.

## Endpoints

| Method / Protocol | Path | Description |
| --- | --- | --- |
| `GET` | `/api/websocket` | Returns a sample HTML greeting and pushes to `/topic/messages`. |
| `GET` | `/api/websocket/health` | Health message (also pushes to `/topic/messages`). |
| `STOMP/SockJS` | `/websocket-endpoint` | Real-time endpoint (topics: `/topic/messages`, `/topic/tasks`). |
| `GET` | `/actuator/health` | Spring Boot health check. |
| `GET` | `/actuator/prometheus` | Prometheus metrics. |
| `GET` | `/swagger-ui.html` | OpenAPI docs (also aggregated in `gateway-service`). |

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `SERVER_PORT` | `9999` | HTTP/WebSocket port. |
| `REDIS_ENABLED` | `true` | Enable/disable Redis Pub/Sub subscriber. |
| `REDIS_HOST` | `localhost` | Redis host. |
| `REDIS_PORT` | `6379` | Redis port. |
| `TASK_STATUS_CHANNEL` | `task.status.changed` | Redis channel bridged to `/topic/tasks`. |
