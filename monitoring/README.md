# monitoring

Observability stack using **Prometheus** (port `9090`) and **Grafana** (port `3001`).

## Why this folder exists
When an app is split across many services, you need one place to see traffic, latency, errors, and custom business counters across every service.

## What gets scraped
Defined in [`prometheus/prometheus.yml`](./prometheus/prometheus.yml):
- `gateway-service:8081/actuator/prometheus`
- `config-service:8888/actuator/prometheus`
- `auth-service:8082/actuator/prometheus`
- `websocket-service:9999/actuator/prometheus`
- `task-service:8000/metrics`

## Useful Prometheus Queries
- `up` — shows which services are currently reachable (`1` = up, `0` = down).
- `task_service_tasks_created_total` — total tasks created.
- `task_service_status_updates_total` — task transitions broken down by `status` (`RUNNING`, `DONE`, `FAILED`).
- `http_server_requests_seconds_count` — request counts per Spring Boot service.

## Grafana Login (local Docker Compose)
- URL: http://localhost:3001
- Username: `admin`
- Password: `admin`
- Prometheus is auto-provisioned as the default datasource.
- A pre-built **Microservices Platform Overview** dashboard ([`grafana/dashboards/microservices-overview.json`](./grafana/dashboards/microservices-overview.json)) loads automatically on first login.
