#!/usr/bin/env bash
set -euo pipefail

# End-to-end smoke test verifying all core microservice patterns against a running stack.
# Usage: ./tests/smoke-test.sh

GATEWAY_URL="${GATEWAY_URL:-http://localhost:8081}"
CONFIG_URL="${CONFIG_URL:-http://localhost:8888}"
NOTIFIER_URL="${NOTIFIER_URL:-http://localhost:8091}"
DEMO_USER="${DEMO_USER:-demo}"
DEMO_PASS="${DEMO_PASS:-demo}"

echo "==> 1. Checking health endpoints"
for url in \
  "${GATEWAY_URL}/actuator/health" \
  "${GATEWAY_URL}/api/auth/health" \
  "${GATEWAY_URL}/api/tasks/health" \
  "${GATEWAY_URL}/api/websocket/health" \
  "${CONFIG_URL}/actuator/health" \
  "${NOTIFIER_URL}/health"; do
  code=$(curl -sS -o /dev/null -w "%{http_code}" "${url}")
  echo "  GET ${url} -> ${code}"
  [ "${code}" -eq 200 ] || { echo "FAIL: expected 200 from ${url}"; exit 1; }
done

echo "==> 2. Checking Spring Cloud Config Server"
curl -sf "${CONFIG_URL}/gateway-service/default" | grep -q "gateway-service"
echo "  config-service OK"

echo "==> 3. Checking JWT edge protection (expect 401 without token)"
unauth_code=$(curl -sS -o /dev/null -w "%{http_code}" "${GATEWAY_URL}/api/tasks")
echo "  GET /api/tasks (no token) -> ${unauth_code}"
[ "${unauth_code}" -eq 401 ] || { echo "FAIL: expected 401 without token"; exit 1; }

echo "==> 4. Logging in via auth-service and verifying X-Trace-Id header"
login_headers=$(mktemp)
login_body=$(curl -sS -D "${login_headers}" -X POST "${GATEWAY_URL}/api/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"username\":\"${DEMO_USER}\",\"password\":\"${DEMO_PASS}\"}")
grep -qi "^x-trace-id:" "${login_headers}" || { echo "FAIL: missing X-Trace-Id header"; rm -f "${login_headers}"; exit 1; }
rm -f "${login_headers}"

TOKEN=$(printf '%s' "${login_body}" | python3 -c "import sys,json; print(json.load(sys.stdin)['token'])")
echo "  JWT received & X-Trace-Id header present"

wait_for_status() {
  local task_id="$1"
  local expected="$2"
  for _ in $(seq 1 15); do
    status=$(curl -sf -H "Authorization: Bearer ${TOKEN}" "${GATEWAY_URL}/api/tasks/${task_id}" \
      | python3 -c "import sys,json; print(json.load(sys.stdin)['status'])")
    if [ "${status}" = "${expected}" ]; then
      echo "  task ${task_id} reached ${expected}"
      return 0
    fi
    sleep 1
  done
  echo "FAIL: task ${task_id} did not reach ${expected} (last=${status})"
  exit 1
}

echo "==> 5. Creating normal task (expect QUEUED -> RUNNING -> DONE)"
task_ok=$(curl -sf -X POST "${GATEWAY_URL}/api/tasks" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"title":"Smoke test report"}' \
  | python3 -c "import sys,json; print(json.load(sys.stdin)['id'])")
wait_for_status "${task_ok}" "DONE"

echo "==> 6. Creating failing task (expect FAILED)"
task_fail=$(curl -sf -X POST "${GATEWAY_URL}/api/tasks" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Content-Type: application/json" \
  -d '{"title":"Smoke test fail"}' \
  | python3 -c "import sys,json; print(json.load(sys.stdin)['id'])")
wait_for_status "${task_fail}" "FAILED"

echo "==> 7. Checking notification-service received fan-out alerts"
curl -sf "${NOTIFIER_URL}/notifications" | grep -q "${task_fail}"
echo "  notification-service OK"

echo "==> ALL SMOKE TESTS PASSED!"
