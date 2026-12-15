"""task-service: Polyglot FastAPI microservice demonstrating database-per-service
and event-driven publishing via Redis Pub/Sub."""

import logging
import uuid
from contextlib import asynccontextmanager
from typing import List, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, Response
from prometheus_client import CONTENT_TYPE_LATEST, Counter, generate_latest
from pydantic import BaseModel, Field
from sqlalchemy import desc, text
from sqlalchemy.orm import Session

from app.database import Task, get_db, init_db, utc_now
from app.events import TASK_CREATED_CHANNEL, EventPublisher

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [task-service] %(message)s",
)
log = logging.getLogger(__name__)

TASKS_CREATED_COUNTER = Counter("task_service_tasks_created_total", "Total tasks created")
TASK_UPDATES_COUNTER = Counter(
    "task_service_status_updates_total", "Total task status updates", ["status"]
)

publisher = EventPublisher()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    log.info("Database initialized.")
    yield


app = FastAPI(
    title="task-service",
    description="Manages tasks in its own database and publishes task.created events to Redis.",
    version="1.0.0",
    lifespan=lifespan,
)


class CreateTaskRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200, examples=["Generate monthly report"])


class UpdateStatusRequest(BaseModel):
    status: str = Field(..., pattern="^(QUEUED|RUNNING|DONE|FAILED)$")
    message: Optional[str] = Field(default=None, max_length=300)


class TaskResponse(BaseModel):
    id: str
    title: str
    status: str
    createdBy: str
    traceId: Optional[str] = None
    message: Optional[str] = None
    createdAt: str
    updatedAt: str


def to_response(task: Task) -> TaskResponse:
    return TaskResponse(
        id=task.id,
        title=task.title,
        status=task.status,
        createdBy=task.created_by,
        traceId=task.trace_id,
        message=task.message,
        createdAt=task.created_at.isoformat(),
        updatedAt=task.updated_at.isoformat(),
    )


@app.get("/api/tasks/health", tags=["Health"])
def health(db: Session = Depends(get_db)):
    db_ok = True
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_ok = False
    return {
        "status": "ok" if db_ok else "degraded",
        "service": "task-service",
        "database": "up" if db_ok else "down",
        "redis": "up" if publisher.ping() else "down",
    }


@app.get("/metrics", include_in_schema=False)
def metrics():
    return Response(content=generate_latest(), media_type=CONTENT_TYPE_LATEST)


@app.post("/api/tasks", response_model=TaskResponse, status_code=201, tags=["Tasks"])
def create_task(
    payload: CreateTaskRequest,
    db: Session = Depends(get_db),
    x_auth_user: Optional[str] = Header(default="anonymous", alias="X-Auth-User"),
    x_trace_id: Optional[str] = Header(default=None, alias="X-Trace-Id"),
):
    trace_id = x_trace_id or str(uuid.uuid4())
    task = Task(
        id=str(uuid.uuid4()),
        title=payload.title.strip(),
        status="QUEUED",
        created_by=x_auth_user or "anonymous",
        trace_id=trace_id,
        message="Task accepted and queued for background processing.",
        created_at=utc_now(),
        updated_at=utc_now(),
    )
    db.add(task)
    db.commit()
    db.refresh(task)

    TASKS_CREATED_COUNTER.inc()
    log.info("[traceId=%s] Created task id=%s by user=%s", trace_id, task.id, task.created_by)

    event = {
        "event": "task.created",
        "taskId": task.id,
        "title": task.title,
        "status": task.status,
        "createdBy": task.created_by,
        "traceId": trace_id,
        "message": task.message,
        "updatedAt": task.updated_at.isoformat(),
    }
    publisher.publish(TASK_CREATED_CHANNEL, event)
    return to_response(task)


@app.get("/api/tasks", response_model=List[TaskResponse], tags=["Tasks"])
def list_tasks(db: Session = Depends(get_db)):
    rows = db.query(Task).order_by(desc(Task.created_at)).limit(50).all()
    return [to_response(row) for row in rows]


@app.get("/api/tasks/{task_id}", response_model=TaskResponse, tags=["Tasks"])
def get_task(task_id: str, db: Session = Depends(get_db)):
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    return to_response(task)


@app.patch("/api/tasks/{task_id}/status", response_model=TaskResponse, tags=["Internal"])
def update_task_status(
    task_id: str,
    payload: UpdateStatusRequest,
    db: Session = Depends(get_db),
    x_trace_id: Optional[str] = Header(default=None, alias="X-Trace-Id"),
):
    """Used by worker-service so only task-service writes to its own database."""
    task = db.query(Task).filter(Task.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    task.status = payload.status
    task.message = payload.message
    task.updated_at = utc_now()
    db.commit()
    db.refresh(task)

    TASK_UPDATES_COUNTER.labels(status=payload.status).inc()
    log.info(
        "[traceId=%s] Task id=%s updated to status=%s",
        x_trace_id or task.trace_id,
        task.id,
        task.status,
    )
    return to_response(task)
