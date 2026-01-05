import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Dict, Optional

from novel_web.config import Settings
from novel_web.core import DownloadOptions, download_book
from novel_web.engines import EngineRegistry
from novel_web.jobs.models import JobRequest
from novel_web.storage import SQLiteStore


class JobManager:
    def __init__(self, store: SQLiteStore, settings: Settings) -> None:
        self.store = store
        self.settings = settings
        self.registry = EngineRegistry(store)
        self.executor = ThreadPoolExecutor(max_workers=settings.job_workers)
        self._cancel_flags: Dict[str, threading.Event] = {}
        self._lock = threading.Lock()

    def submit(self, request: JobRequest) -> str:
        job_id = str(uuid.uuid4())
        config = request.model_dump()
        self.store.create_job(job_id, request.toc_url, config)
        cancel_event = threading.Event()
        with self._lock:
            self._cancel_flags[job_id] = cancel_event
        self.executor.submit(self._run_job, job_id, request, cancel_event)
        return job_id

    def cancel(self, job_id: str) -> bool:
        with self._lock:
            event = self._cancel_flags.get(job_id)
        if not event:
            return False
        if not event.is_set():
            event.set()
        job = self.store.get_job(job_id)
        if job and job.status not in {"completed", "failed"}:
            self.store.update_job(job_id, status="cancelled")
            self.store.add_job_event(job_id, "cancelled", {"job_id": job_id})
        return True

    def shutdown(self, wait: bool = True) -> None:
        with self._lock:
            for event in self._cancel_flags.values():
                event.set()
        self.executor.shutdown(wait=wait, cancel_futures=True)

    def _run_job(self, job_id: str, request: JobRequest, cancel_event: threading.Event) -> None:
        self.store.update_job(job_id, status="running")
        self.store.add_job_event(job_id, "job_started", {"job_id": job_id})
        try:
            parser = self.registry.get_parser(request.toc_url)
            options = self._build_options(request)

            def progress_cb(completed: int, total: int) -> None:
                self.store.update_job(job_id, completed_chapters=completed, total_chapters=total)
                self.store.add_job_event(
                    job_id,
                    "progress",
                    {"completed": completed, "total": total},
                )

            def log_cb(message: str) -> None:
                self.store.add_job_event(job_id, "log", {"message": message})

            result = download_book(
                options=options,
                parser=parser,
                progress_cb=progress_cb,
                log_cb=log_cb,
                cancel_event=cancel_event,
            )
            self.store.update_job(
                job_id,
                status="completed",
                title=result.meta.title,
                author=result.meta.author,
                output_path=str(result.output_path),
            )
            self.store.add_job_event(
                job_id,
                "completed",
                {"output_path": str(result.output_path), "skipped": result.skipped_count},
            )
        except (Exception, SystemExit) as exc:
            if cancel_event.is_set():
                existing = self.store.get_job(job_id)
                self.store.update_job(job_id, status="cancelled", error_message=str(exc))
                if not existing or existing.status != "cancelled":
                    self.store.add_job_event(job_id, "cancelled", {"job_id": job_id})
            else:
                self.store.update_job(job_id, status="failed", error_message=str(exc))
                self.store.add_job_event(job_id, "failed", {"error": str(exc)})
        finally:
            with self._lock:
                self._cancel_flags.pop(job_id, None)

    def _build_options(self, request: JobRequest) -> DownloadOptions:
        output_dir = self.settings.output_dir
        cache_dir = self.settings.cache_dir
        output_path: Optional[Path] = None
        options = DownloadOptions(
            toc_url=request.toc_url,
            output_dir=output_dir,
            cache_dir=cache_dir,
            output_path=output_path,
            delay=request.delay if request.delay is not None else self.settings.request_delay,
            timeout=request.timeout if request.timeout is not None else self.settings.request_timeout,
            retries=request.retries if request.retries is not None else self.settings.retries,
            retry_backoff=request.retry_backoff if request.retry_backoff is not None else self.settings.retry_backoff,
            min_paragraphs=request.min_paragraphs if request.min_paragraphs is not None else self.settings.min_paragraphs,
            min_chars=request.min_chars if request.min_chars is not None else self.settings.min_chars,
            use_mirrors=request.use_mirrors if request.use_mirrors is not None else self.settings.use_mirrors,
            convert_simplified=request.convert_simplified or self.settings.convert_simplified,
            start=request.start,
            end=request.end,
            max_chapters=request.max_chapters,
            chapter_indices=request.chapter_indices,
            workers=request.workers if request.workers is not None else self.settings.chapter_workers,
            refresh_cache=request.refresh_cache,
            no_cache=request.no_cache,
            strict=False,
        )
        return options
