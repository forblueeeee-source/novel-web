import asyncio
import json
import logging
import time
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import ValidationError

from novel_web.config import load_settings
from novel_web.core.constants import MIN_SSE_HEARTBEAT_SECONDS
from novel_web.engines import EngineRegistry
from novel_web.jobs import JobManager, JobRequest
from novel_web.storage import SQLiteStore, ensure_paths
from novel_web.api.models import (
    BookmarkCreateRequest,
    BookmarkResponse,
    JobCreateRequest,
    JobEventsResponse,
    JobStatusResponse,
    ScrapeRequest,
    ScrapingTaskResponse,
    SiteRuleRequest,
    SiteRuleResponse,
    SiteRulePreviewRequest,
    TaskProgressResponse,
    TocParseRequest,
    TocParseResponse,
)
from novel_web.api.utils import parse_toc_with_parser, validate_remote_url
from novel_web.rules import RuleBasedParser
from shuhaige_epub import HttpClient, ParseError, ScraperError


settings = load_settings()
logging.basicConfig(level=settings.log_level.upper())
logger = logging.getLogger("novel_web.api")
ensure_paths([settings.data_dir, settings.output_dir, settings.cache_dir, settings.db_path.parent])
store = SQLiteStore(settings.db_path)
job_manager = JobManager(store, settings)
registry = EngineRegistry(store)


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield
    job_manager.shutdown(wait=True)
    store.close()


app = FastAPI(title="novel-web", version="0.1.0", lifespan=lifespan)

# ✅ CORS配置：允许前端访问
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:5174",
        "http://localhost:5175",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:5174",
        "http://127.0.0.1:5175",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)


def _get_job_or_404(job_id: str):
    job = store.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


def _safe_output_path(raw_path: Optional[str]) -> Path:
    if not raw_path:
        raise HTTPException(status_code=404, detail="Output not ready")
    output_path = Path(raw_path).resolve()
    output_root = settings.output_dir.resolve()
    try:
        output_path.relative_to(output_root)
    except ValueError as exc:
        raise HTTPException(status_code=403, detail="Invalid output path") from exc
    if not output_path.exists():
        raise HTTPException(status_code=404, detail="Output not found")
    return output_path


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


@app.middleware("http")
async def log_requests(request: Request, call_next):
    start = time.monotonic()
    try:
        response = await call_next(request)
    except Exception:
        logger.exception("Request failed: %s %s", request.method, request.url.path)
        raise
    duration = time.monotonic() - start
    logger.info("%s %s %s %.3fs", request.method, request.url.path, response.status_code, duration)
    return response


@app.post("/api/toc/parse", response_model=TocParseResponse)
def parse_toc(request: TocParseRequest) -> TocParseResponse:
    try:
        validate_remote_url(request.toc_url)
        parser = registry.get_parser(request.toc_url)
    except ParseError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    client = HttpClient(
        delay=settings.request_delay,
        timeout=settings.request_timeout,
        retries=settings.retries,
        backoff=settings.retry_backoff,
        logger=logger,
    )
    try:
        return parse_toc_with_parser(parser, request.toc_url, client, request.max_chapters)
    except (ScraperError, ParseError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/jobs")
def create_job(request: JobCreateRequest) -> dict:
    try:
        job_request = JobRequest(**request.model_dump())
        validate_remote_url(job_request.toc_url)
    except ValidationError as exc:
        raise HTTPException(status_code=400, detail=exc.errors()) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    job_id = job_manager.submit(job_request)
    return {"id": job_id}


@app.get("/api/jobs/{job_id}", response_model=JobStatusResponse)
def get_job(job_id: str) -> JobStatusResponse:
    job = _get_job_or_404(job_id)
    return JobStatusResponse(
        id=job.id,
        status=job.status,
        toc_url=job.toc_url,
        title=job.title,
        author=job.author,
        total_chapters=job.total_chapters,
        completed_chapters=job.completed_chapters,
        output_path=job.output_path,
        error_message=job.error_message,
        created_at=job.created_at,
        updated_at=job.updated_at,
    )


@app.get("/api/jobs/{job_id}/events", response_model=JobEventsResponse)
def list_job_events(job_id: str, after_id: int = Query(default=0, ge=0)) -> JobEventsResponse:
    _get_job_or_404(job_id)
    events = store.list_job_events(job_id, after_id=after_id)
    return JobEventsResponse(
        events=[
            {
                "id": event.id,
                "event_type": event.event_type,
                "payload": event.payload,
                "created_at": event.created_at,
            }
            for event in events
        ]
    )


@app.get("/api/jobs/{job_id}/stream")
def stream_job_events(request: Request, job_id: str, after_id: int = Query(default=0, ge=0)) -> StreamingResponse:
    _get_job_or_404(job_id)

    async def event_stream():
        last_id = after_id
        heartbeat = max(MIN_SSE_HEARTBEAT_SECONDS, settings.sse_heartbeat_seconds)
        while True:
            if await request.is_disconnected():
                break
            events = store.list_job_events(job_id, after_id=last_id)
            if events:
                for event in events:
                    last_id = event.id
                    payload = json.dumps(event.payload, ensure_ascii=False)
                    yield f"id: {event.id}\nevent: {event.event_type}\ndata: {payload}\n\n"
            else:
                yield "event: ping\ndata: {}\n\n"
                await asyncio.sleep(heartbeat)

    return StreamingResponse(event_stream(), media_type="text/event-stream")


@app.post("/api/jobs/{job_id}/cancel")
def cancel_job(job_id: str) -> dict:
    if not job_manager.cancel(job_id):
        raise HTTPException(status_code=404, detail="Job not found")
    return {"status": "cancelled"}


@app.get("/api/jobs/{job_id}/file")
def download_job_file(job_id: str) -> FileResponse:
    job = _get_job_or_404(job_id)
    output_path = _safe_output_path(job.output_path)
    if not output_path.exists():
        raise HTTPException(status_code=404, detail="Output not found")
    return FileResponse(path=output_path, filename=output_path.name)


@app.get("/api/jobs", response_model=list[JobStatusResponse])
def list_jobs(limit: int = Query(default=50, ge=1, le=200)) -> list[JobStatusResponse]:
    jobs = store.list_jobs(limit=limit)
    return [
        JobStatusResponse(
            id=job.id,
            status=job.status,
            toc_url=job.toc_url,
            title=job.title,
            author=job.author,
            total_chapters=job.total_chapters,
            completed_chapters=job.completed_chapters,
            output_path=job.output_path,
            error_message=job.error_message,
            created_at=job.created_at,
            updated_at=job.updated_at,
        )
        for job in jobs
    ]


@app.post("/api/bookmarks", response_model=BookmarkResponse)
def create_bookmark(request: BookmarkCreateRequest) -> BookmarkResponse:
    bookmark_id = str(uuid.uuid4())
    store.create_bookmark(bookmark_id, request.name, request.url)
    record = store.get_bookmark(bookmark_id)
    if not record:
        raise HTTPException(status_code=500, detail="Failed to save bookmark")
    return BookmarkResponse(
        id=record.id,
        name=record.name,
        url=record.url,
        created_at=record.created_at,
        updated_at=record.updated_at,
    )


@app.get("/api/bookmarks", response_model=list[BookmarkResponse])
def list_bookmarks() -> list[BookmarkResponse]:
    bookmarks = store.list_bookmarks()
    return [
        BookmarkResponse(
            id=record.id,
            name=record.name,
            url=record.url,
            created_at=record.created_at,
            updated_at=record.updated_at,
        )
        for record in bookmarks
    ]


@app.delete("/api/bookmarks/{bookmark_id}")
def delete_bookmark(bookmark_id: str) -> dict:
    store.delete_bookmark(bookmark_id)
    return {"status": "ok"}


@app.post("/api/site-rules", response_model=SiteRuleResponse)
def upsert_site_rule(request: SiteRuleRequest) -> SiteRuleResponse:
    rule_payload = request.model_dump(exclude={"id", "name", "host_pattern"})
    store.upsert_site_rule(request.id, request.name, request.host_pattern, rule_payload)
    record = store.get_site_rule(request.id)
    if not record:
        raise HTTPException(status_code=500, detail="Failed to save rule")
    return SiteRuleResponse(
        id=record.id,
        name=record.name,
        host_pattern=record.host_pattern,
        rule=record.rule,
        created_at=record.created_at,
        updated_at=record.updated_at,
    )


@app.post("/api/site-rules/preview", response_model=TocParseResponse)
def preview_site_rule(request: SiteRulePreviewRequest) -> TocParseResponse:
    try:
        validate_remote_url(request.toc_url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    parser = RuleBasedParser(request.rule)
    client = HttpClient(
        delay=settings.request_delay,
        timeout=settings.request_timeout,
        retries=settings.retries,
        backoff=settings.retry_backoff,
        logger=logger,
    )
    try:
        return parse_toc_with_parser(parser, request.toc_url, client, request.max_chapters)
    except (ScraperError, ParseError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/site-rules", response_model=list[SiteRuleResponse])
def list_site_rules() -> list[SiteRuleResponse]:
    rules = store.list_site_rules()
    return [
        SiteRuleResponse(
            id=record.id,
            name=record.name,
            host_pattern=record.host_pattern,
            rule=record.rule,
            created_at=record.created_at,
            updated_at=record.updated_at,
        )
        for record in rules
    ]


@app.get("/api/site-rules/{rule_id}", response_model=SiteRuleResponse)
def get_site_rule(rule_id: str) -> SiteRuleResponse:
    record = store.get_site_rule(rule_id)
    if not record:
        raise HTTPException(status_code=404, detail="Rule not found")
    return SiteRuleResponse(
        id=record.id,
        name=record.name,
        host_pattern=record.host_pattern,
        rule=record.rule,
        created_at=record.created_at,
        updated_at=record.updated_at,
    )


@app.delete("/api/site-rules/{rule_id}")
def delete_site_rule(rule_id: str) -> dict:
    store.delete_site_rule(rule_id)
    return {"status": "ok"}


@app.post("/api/scrape", response_model=dict)
def scrape_compat(request: ScrapeRequest) -> dict:
    if request.format and request.format != "epub":
        raise HTTPException(status_code=400, detail="Only epub format is supported")
    try:
        validate_remote_url(request.url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    job_request = JobRequest(toc_url=request.url)
    job_id = job_manager.submit(job_request)
    return {"taskId": job_id}


@app.get("/api/tasks/{task_id}", response_model=TaskProgressResponse)
def task_progress(task_id: str, after_id: int = Query(default=0, ge=0)) -> TaskProgressResponse:
    job = _get_job_or_404(task_id)
    events = store.list_job_events(task_id, after_id=after_id)
    logs = [
        event.payload.get("message", "")
        for event in events
        if event.event_type == "log" and isinstance(event.payload, dict)
    ]
    last_event_id = events[-1].id if events else after_id
    total = job.total_chapters or 0
    completed = job.completed_chapters or 0
    progress = 0.0
    if total > 0:
        progress = min(100.0, (completed / total) * 100.0)
    elif job.status == "completed":
        progress = 100.0
    return TaskProgressResponse(
        taskId=job.id,
        status=job.status,
        progress=progress,
        logs=[line for line in logs if line],
        error=job.error_message,
        lastEventId=last_event_id,
    )


@app.post("/api/tasks/{task_id}/cancel")
def cancel_task_compat(task_id: str) -> dict:
    return cancel_job(task_id)


@app.get("/api/download/{task_id}")
def download_task_compat(task_id: str) -> FileResponse:
    return download_job_file(task_id)


@app.get("/api/history", response_model=list[ScrapingTaskResponse])
def history_compat(limit: int = Query(default=50, ge=1, le=200)) -> list[ScrapingTaskResponse]:
    jobs = store.list_jobs(limit=limit)
    results: list[ScrapingTaskResponse] = []
    for job in jobs:
        total = job.total_chapters or 0
        completed = job.completed_chapters or 0
        progress = 0.0
        if total > 0:
            progress = min(100.0, (completed / total) * 100.0)
        elif job.status == "completed":
            progress = 100.0
        created_at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(job.created_at))
        completed_at = None
        if job.status in {"completed", "failed", "cancelled"}:
            completed_at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(job.updated_at))
        results.append(
            ScrapingTaskResponse(
                taskId=job.id,
                url=job.toc_url,
                status=job.status,
                progress=progress,
                createdAt=created_at,
                completedAt=completed_at,
                error=job.error_message,
            )
        )
    return results
