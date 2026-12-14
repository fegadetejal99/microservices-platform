# auth-service

Centralized authentication service (Java 17 · Spring Boot 3.3 · port `8082`).

## Why this service exists
Instead of every microservice handling login and password checks, `auth-service` is the single place that issues signed JWT tokens. The API gateway (`gateway-service`) verifies the token once at the edge and forwards `X-Auth-User` to downstream services.

> **Demo note:** This service uses a simple HS256 JWT implementation built on the JDK standard library so the code is easy to read. In production, replace it with an identity provider such as Keycloak, Auth0, or Cognito with RS256/JWKS.

## Endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/login` | Public | Returns a signed JWT for valid demo credentials. |
| `GET` | `/api/auth/me` | Bearer JWT | Decodes and verifies a token, returning its claims. |
| `GET` | `/api/auth/health` | Public | Lightweight health check. |
| `GET` | `/actuator/prometheus` | Public | Prometheus metrics. |
| `GET` | `/swagger-ui.html` | Public | OpenAPI docs (also aggregated in `gateway-service`). |

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `SERVER_PORT` | `8082` | HTTP port. |
| `JWT_SECRET` | `dev-only-change-me-...` | Shared HS256 signing secret (must match `gateway-service`). |
| `JWT_ISSUER` | `auth-service` | JWT `iss` claim. |
| `JWT_EXPIRATION_SECONDS` | `3600` | Token lifetime in seconds. |
| `DEMO_USERNAME` | `demo` | Demo login username. |
| `DEMO_PASSWORD` | `demo` | Demo login password. |
| `DEMO_ROLE` | `USER` | Role claim stored in the JWT. |

## Quick Test
```bash
curl -X POST http://localhost:8081/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"demo","password":"demo"}'
```
