"""worker-service: Background event consumer that processes tasks asynchronously.

Flow:
  1. Subscribes to Redis Pub/Sub channel `task.created`.
  2. Transitions the task: QUEUED -> RUNNING -> DONE (or FAILED if title contains "fail").
  3. Persists status via task-service's HTTP API (never touches its DB directly).
  4. Publishes `task.status.changed` events to Redis so websocket-service pushes live updates.
"""

import json
import logging
import os
import threading
import time
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer
from typing import Optional

import httpx
import redis

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [worker-service] %(message)s",
)
log = logging.getLogger(__name__)

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
TASK_SERVICE_URL = os.getenv("TASK_SERVICE_URL", "http://localhost:8000").rstrip("/")
TASK_CREATED_CHANNEL = os.getenv("TASK_CREATED_CHANNEL", "task.created")
TASK_STATUS_CHANNEL = os.getenv("TASK_STATUS_CHANNEL", "task.status.changed")
WORK_DELAY_SECONDS = float(os.getenv("WORK_DELAY_SECONDS", "2.0"))
HEALTH_PORT = int(os.getenv("HEALTH_PORT", "8090"))

STATE = {"connected": False, "processed": 0}


class HealthHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/health":
            body = json.dumps(
                {
                    "status": "ok" if STATE["connected"] else "connecting",
                    "service": "worker-service",
                    "processed": STATE["processed"],
                }
            ).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        else:
            self.send_response(404)
            self.end_headers()

    def log_message(self, _format, *_args):
        return  # Keep logs quiet for health probes


def start_health_server() -> None:
    server = HTTPServer(("0.0.0.0", HEALTH_PORT), HealthHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    log.info("Health server listening on port %d", HEALTH_PORT)


def update_and_publish(
    client: redis.Redis,
    task_id: str,
    title: str,
    status: str,
    message: str,
    trace_id: Optional[str],
) -> None:
    headers = {"X-Trace-Id": trace_id} if trace_id else {}
    url = f"{TASK_SERVICE_URL}/api/tasks/{task_id}/status"

    try:
        resp = httpx.patch(url, json={"status": status, "message": message}, headers=headers, timeout=5.0)
        resp.raise_for_status()
    except Exception as exc:
        log.warning("[traceId=%s] Failed to update task %s in task-service: %s", trace_id, task_id, exc)

    event = {
        "event": "task.status.changed",
        "taskId": task_id,
        "title": title,
        "status": status,
        "message": message,
        "traceId": trace_id,
        "updatedAt": datetime.now(timezone.utc).isoformat(),
    }
    client.publish(TASK_STATUS_CHANNEL, json.dumps(event))
    log.info("[traceId=%s] Task %s -> %s (published to %s)", trace_id, task_id, status, TASK_STATUS_CHANNEL)


def process_task(client: redis.Redis, event: dict) -> None:
    task_id = event.get("taskId")
    title = event.get("title", "")
    trace_id = event.get("traceId")
    if not task_id:
        return

    log.info("[traceId=%s] Picked up task %s: %s", trace_id, task_id, title)
    update_and_publish(client, task_id, title, "RUNNING", "Worker started processing task.", trace_id)
    time.sleep(WORK_DELAY_SECONDS)

    if "fail" in title.lower():
        update_and_publish(
            client,
            task_id,
            title,
            "FAILED",
            "Simulated failure triggered because title contains 'fail'.",
            trace_id,
        )
    else:
        update_and_publish(
            client,
            task_id,
            title,
            "DONE",
            "Task completed successfully by background worker.",
            trace_id,
        )
    STATE["processed"] += 1


def run() -> None:
    start_health_server()
    while True:
        try:
            client = redis.Redis.from_url(REDIS_URL, decode_responses=True, socket_connect_timeout=5)
            client.ping()
            pubsub = client.pubsub(ignore_subscribe_messages=True)
            pubsub.subscribe(TASK_CREATED_CHANNEL)
            STATE["connected"] = True
            log.info("Subscribed to Redis channel '%s'", TASK_CREATED_CHANNEL)

            for raw_message in pubsub.listen():
                if raw_message.get("type") != "message":
                    continue
                try:
                    event = json.loads(raw_message["data"])
                    process_task(client, event)
                except Exception as exc:
                    log.error("Error processing event: %s", exc)
        except Exception as exc:
            STATE["connected"] = False
            log.warning("Redis connection error (%s); retrying in 3s...", exc)
            time.sleep(3)


if __name__ == "__main__":
    run()
