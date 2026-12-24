# tests

End-to-end verification scripts for `microservices-platform`.

## Run the Smoke Test
Start the platform first (`docker compose up --build -d`), then run:

```bash
./tests/smoke-test.sh
```

It checks:
1. Health endpoints across all services (`gateway-service`, `auth-service`, `task-service`, `websocket-service`, `config-service`, `notification-service`).
2. `config-service` serves merged configuration for `gateway-service`.
3. `gateway-service` rejects unauthenticated `/api/tasks` requests with `401`.
4. `auth-service` issues a JWT and `gateway-service` returns `X-Trace-Id`.
5. Creating a normal task flows `QUEUED → RUNNING → DONE` asynchronously via `worker-service`.
6. Creating a task containing `"fail"` transitions to `FAILED`.
7. `notification-service` receives the fan-out event from Redis Pub/Sub.
