# config-service

Centralized configuration server built with **Spring Cloud Config Server** (Java 17 · port `8888`).

## Why this service exists
Instead of copying shared settings (rate limits, token TTLs, channels, feature flags) across every service, services fetch their configuration from `config-service` at startup:
- Keeps environment differences in one place.
- Services import it with `optional:configserver:...`, so they can still start standalone if `config-service` is unavailable.
- Runs in `native` mode serving YAML files from [`config-repo/`](./config-repo) so it works locally with zero external Git setup.

## Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/{service-name}/default` | Returns merged config for a service (e.g. `/gateway-service/default`). |
| `GET` | `/application/default` | Returns shared defaults applied to all services. |
| `GET` | `/actuator/health` | Health check. |
| `GET` | `/actuator/prometheus` | Prometheus metrics. |

## Config Files
- [`config-repo/application.yml`](./config-repo/application.yml) — shared defaults
- [`config-repo/gateway-service.yml`](./config-repo/gateway-service.yml) — rate-limit defaults
- [`config-repo/auth-service.yml`](./config-repo/auth-service.yml) — JWT issuer & TTL
- [`config-repo/websocket-service.yml`](./config-repo/websocket-service.yml) — Redis channel name

## Quick Test
```bash
curl http://localhost:8888/gateway-service/default
```

> **Production tip:** Switch `spring.profiles.active` to `git` and set `spring.cloud.config.server.git.uri` to store configs in a dedicated versioned Git repository.
