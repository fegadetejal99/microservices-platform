"""Redis Pub/Sub helper used by task-service to emit domain events."""

import json
import logging
import os
from typing import Any, Dict, Optional

import redis

log = logging.getLogger(__name__)

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
REDIS_ENABLED = os.getenv("REDIS_ENABLED", "true").lower() == "true"
TASK_CREATED_CHANNEL = os.getenv("TASK_CREATED_CHANNEL", "task.created")


class EventPublisher:
    """Publishes JSON events to Redis Pub/Sub without crashing if Redis is down."""

    def __init__(self) -> None:
        self._client: Optional[redis.Redis] = None
        if REDIS_ENABLED:
            try:
                self._client = redis.Redis.from_url(
                    REDIS_URL, decode_responses=True, socket_connect_timeout=2
                )
            except Exception as exc:
                log.warning("Could not initialize Redis client: %s", exc)

    def ping(self) -> bool:
        if not self._client:
            return False
        try:
            return bool(self._client.ping())
        except Exception:
            return False

    def publish(self, channel: str, payload: Dict[str, Any]) -> bool:
        if not self._client:
            log.info("Redis disabled; skipping event publish to %s", channel)
            return False
        try:
            self._client.publish(channel, json.dumps(payload))
            log.info("[traceId=%s] Published event to %s", payload.get("traceId"), channel)
            return True
        except Exception as exc:
            log.warning("[traceId=%s] Failed to publish event to %s: %s",
                        payload.get("traceId"), channel, exc)
            return False
