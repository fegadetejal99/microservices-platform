# microservices-platform

A simple, well-documented microservices learning and starter platform. Each folder has **one clear job**, so anyone can understand how the pieces fit together in minutes.

## What's Inside (Plain-English Map)

| Folder | Plain-English Role | Tech | Port |
| --- | --- | --- | ---: |
| [`platform-ui`](./platform-ui) | Web dashboard to try every feature live *(formerly `websocket-ui`)* | Next.js 15 · React 19 | `3000` |
| [`gateway-service`](./gateway-service) | Single front door (routing, JWT check, rate limit, circuit breaker, trace ID) | Spring Cloud Gateway | `8081` |
| [`config-service`](./config-service) | Central configuration server for Spring Boot services | Spring Cloud Config | `8888` |
| [`auth-service`](./auth-service) | Login & JWT token issuer | Spring Boot (Java 17) | `8082` |
| [`task-service`](./task-service) | Task REST API + owns the PostgreSQL database + emits events | FastAPI (Python) | `8000` |
| [`worker-service`](./worker-service) | Background job processor listening to Redis events | Python | `8090` |
| [`notification-service`](./notification-service) | Fan-out subscriber sending mock email/Slack alerts on `DONE`/`FAILED` | Python | `8091` |
| [`websocket-service`](./websocket-service) | Pushes live updates to browsers over STOMP/SockJS | Spring Boot (Java 17) | `9999` |
| [`monitoring`](./monitoring) | Metrics scraping & pre-built dashboard | Prometheus + Grafana | `9090` / `3001` |
| [`deployment`](./deployment) | Kubernetes manifests & deploy script (single source of truth) | Docker + K8s | — |
| [`tests`](./tests) | End-to-end smoke test script | Bash + curl | — |
| [`docs`](./docs/architecture.md) | Diagrams, request flow, and live demo walkthrough | Markdown + Mermaid | — |

## Quick Start (One Command)

```bash
docker compose up --build
```

Then open:
- **Dashboard UI:** http://localhost:3000 *(demo login: `demo` / `demo`)*
- **Aggregated Swagger UI:** http://localhost:8081/swagger-ui.html
- **Config Server:** http://localhost:8888/gateway-service/default
- **Prometheus:** http://localhost:9090
- **Grafana:** http://localhost:3001 *(login: `admin` / `admin`, dashboard auto-loaded)*
- **Smoke test:** `./tests/smoke-test.sh`

## Learn More
- Start with the **[Architecture Guide](./docs/architecture.md)** for diagrams and step-by-step live demos of every pattern (JWT auth, rate limiting, circuit breakers, event-driven workers, tracing, and metrics).
- Each service folder has its own concise `README.md` covering its purpose, endpoints, and environment variables.
