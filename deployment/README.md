# deployment

Centralized deployment manifests and scripts for the entire `microservices-platform`.

## Two Ways to Run

### Option 1: Local (Docker Compose — recommended for learning)
From the repository root:
```bash
docker compose up --build
```
Starts all 7 services plus Redis, PostgreSQL, Prometheus, and Grafana on your machine.

To stop:
```bash
docker compose down
```

### Option 2: Kubernetes
Manifests live in [`k8s/`](./k8s):
- [`00-namespace-config.yaml`](./k8s/00-namespace-config.yaml) — `microservices-platform` namespace, shared `ConfigMap`, and demo `Secret`.
- [`01-infrastructure.yaml`](./k8s/01-infrastructure.yaml) — Redis and PostgreSQL.
- [`02-services.yaml`](./k8s/02-services.yaml) — Deployments and Services for all 8 applications.

Deploy everything to your current `kubectl` context:
```bash
REGISTRY_PREFIX="us-central1-docker.pkg.dev/<project>/<repo>" ./deployment/deploy.sh
```

> **Production note:** Replace the demo values in `platform-secrets`, add a `PersistentVolumeClaim` for PostgreSQL, and configure TLS/Ingress in front of `gateway-service` and `platform-ui`.
