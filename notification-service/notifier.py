"""notification-service: Independent fan-out subscriber for task status events.

Demonstrates why Pub/Sub beats direct REST calls:
  - Both websocket-service AND notification-service listen to `task.status.changed`.
  - Adding this service required ZERO code changes to task-service or worker-service.
  - Logs mock email/alert notifications when tasks finish (DONE) or fail (FAILED),
    and exposes them at GET /notifications so you can inspect them easily.
"""

import json
import logging
import os
import threading
import time
from collections import deque
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, HTTPServer

import redis

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [notification-service] %(message)s",
)
log = logging.getLogger(__name__)

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
TASK_STATUS_CHANNEL = os.getenv("TASK_STATUS_CHANNEL", "task.status.changed")
HTTP_PORT = int(os.getenv("HTTP_PORT", "8091"))
MAX_HISTORY = int(os.getenv("MAX_HISTORY", "50"))

STATE = {"connected": False}
NOTIFICATIONS = deque(maxlen=MAX_HISTORY)
LOCK = threading.Lock()


class NotificationHandler(BaseHTTPRequestHandler):
    def _send_json(self, code: int, payload: dict):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            with LOCK:
                count = len(NOTIFICATIONS)
            self._send_json(
                200,
                {
                    "status": "ok" if STATE["connected"] else "connecting",
                    "service": "notification-service",
                    "notificationsSent": count,
                },
            )
        elif self.path == "/notifications":
            with LOCK:
                items = list(NOTIFICATIONS)
            self._send_json(200, {"notifications": items})
        else:
            self._send_json(404, {"error": "Not found"})

    def log_message(self, _format, *_args):
        return


def start_http_server() -> None:
    server = HTTPServer(("0.0.0.0", HTTP_PORT), NotificationHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    log.info("HTTP server listening on port %d", HTTP_PORT)


def handle_event(event: dict) -> None:
    status = event.get("status")
    if status not in ("DONE", "FAILED"):
        return

    severity = "ALERT" if status == "FAILED" else "INFO"
    channel = "mock-email/slack" if status == "FAILED" else "mock-email"
    title = event.get("title", "")
    task_id = event.get("taskId", "")
    trace_id = event.get("traceId")

    record = {
        "severity": severity,
        "delivery": channel,
        "taskId": task_id,
        "title": title,
        "status": status,
        "message": f"Task '{title}' finished with status {status}.",
        "traceId": trace_id,
        "sentAt": datetime.now(timezone.utc).isoformat(),
    }
    with LOCK:
        NOTIFICATIONS.appendleft(record)

    log.info(
        "[traceId=%s] [%s] Sent %s notification for task=%s (%s): %s",
        trace_id,
        severity,
        channel,
        task_id,
        status,
        title,
    )


def run() -> None:
    start_http_server()
    while True:
        try:
            client = redis.Redis.from_url(REDIS_URL, decode_responses=True, socket_connect_timeout=5)
            client.ping()
            pubsub = client.pubsub(ignore_subscribe_messages=True)
            pubsub.subscribe(TASK_STATUS_CHANNEL)
            STATE["connected"] = True
            log.info("Subscribed to Redis channel '%s'", TASK_STATUS_CHANNEL)

            for raw_message in pubsub.listen():
                if raw_message.get("type") != "message":
                    continue
                try:
                    event = json.loads(raw_message["data"])
                    handle_event(event)
                except Exception as exc:
                    log.error("Error handling event: %s", exc)
        except Exception as exc:
            STATE["connected"] = False
            log.warning("Redis connection error (%s); retrying in 3s...", exc)
            time.sleep(3)


if __name__ == "__main__":
    run()
