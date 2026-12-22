#!/usr/bin/env bash
set -euo pipefail

# Build, push, and deploy all services in microservices-platform to Kubernetes.
# Usage:
#   REGISTRY_PREFIX="us-central1-docker.pkg.dev/my-project/my-repo" ./deployment/deploy.sh

REGISTRY_PREFIX="${REGISTRY_PREFIX:?Please set REGISTRY_PREFIX (e.g. us-central1-docker.pkg.dev/my-project/my-repo)}"
GATEWAY_PUBLIC_URL="${GATEWAY_PUBLIC_URL:-http://localhost:8081}"

SERVICES=(
  config-service
  auth-service
  task-service
  worker-service
  notification-service
  websocket-service
  gateway-service
  platform-ui
)

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "==> Building and pushing Docker images to ${REGISTRY_PREFIX}"
for svc in "${SERVICES[@]}"; do
  IMAGE="${REGISTRY_PREFIX}/${svc}:latest"
  echo "--- ${svc} -> ${IMAGE}"
  if [ "${svc}" = "platform-ui" ]; then
    docker build --build-arg "NEXT_PUBLIC_API_BASE_URL=${GATEWAY_PUBLIC_URL}" -t "${IMAGE}" "${ROOT_DIR}/${svc}"
  else
    docker build -t "${IMAGE}" "${ROOT_DIR}/${svc}"
  fi
  docker push "${IMAGE}"
done

echo "==> Applying Kubernetes manifests"
kubectl apply -f "${ROOT_DIR}/deployment/k8s/00-namespace-config.yaml"
kubectl apply -f "${ROOT_DIR}/deployment/k8s/01-infrastructure.yaml"
sed "s|REGISTRY_PREFIX|${REGISTRY_PREFIX}|g" "${ROOT_DIR}/deployment/k8s/02-services.yaml" | kubectl apply -f -

echo "==> Waiting for deployments"
kubectl -n microservices-platform get pods,services
