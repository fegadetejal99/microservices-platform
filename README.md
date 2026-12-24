# microservices-platform

A monorepo grouping related backend microservices, API gateway, and frontend UIs. New services and modules can be added as top-level directories over time.

## Services

| Service | Stack | Port | Description |
| --- | --- | ---: | --- |
| [`gateway-service`](./gateway-service) | Java 17 · Spring Cloud Gateway | `8081` | API gateway routing `/proxy/**` and `/proxy/ws/**` traffic and aggregating Swagger UI (`/swagger-ui.html`). |
| [`websocket-service`](./websocket-service) | Java 17 · Spring Boot | `9999` | WebSocket backend (STOMP/SockJS) exposing real-time endpoints and OpenAPI docs. |
| [`websocket-ui`](./websocket-ui) | Next.js 15 · React 19 · MUI | `3000` | Web UI connecting to the WebSocket backend through the gateway (`/proxy/ws/websocket-endpoint`). |

## Notes

- Each service includes its own `Dockerfile`, Kubernetes `deployment.yaml`, and `service.yaml`.
- In `gateway-service/src/main/resources/application.yml`, upstream routes still reference `http://testing-service` (the former name of `websocket-service`).
