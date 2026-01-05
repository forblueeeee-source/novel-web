import threading
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Dict, List, Optional, Tuple
from urllib.parse import urlparse

from shuhaige_epub import (
    BaseParser,
    BookMeta,
    Chapter,
    ContentError,
    HttpClient,
    ScraperError,
    SQLiteCache,
    ZhConverter,
    build_epub,
    dedupe_chapters,
    fetch_chapter_with_retries,
    safe_filename,
)


@dataclass
class DownloadOptions:
    toc_url: str
    output_dir: Path
    cache_dir: Path
    output_path: Optional[Path] = None
    delay: float = 0.5
    timeout: float = 20.0
    retries: int = 3
    retry_backoff: float = 0.8
    min_paragraphs: int = 2
    min_chars: int = 120
    use_mirrors: bool = False
    convert_simplified: str = "auto"
    start: int = 1
    end: Optional[int] = None
    max_chapters: Optional[int] = None
    chapter_indices: Optional[List[int]] = None
    workers: int = 1
    refresh_cache: bool = False
    no_cache: bool = False
    strict: bool = False


@dataclass
class DownloadResult:
    meta: BookMeta
    output_path: Path
    skipped_path: Optional[Path]
    total: int
    skipped_count: int


@dataclass(frozen=True)
class SelectedChapter:
    index: int
    title: str
    url: str


def select_chapters(
    chapters: List[Tuple[str, str]],
    start: int,
    end: Optional[int],
    max_chapters: Optional[int],
    indices: Optional[List[int]],
) -> List[SelectedChapter]:
    indexed = [SelectedChapter(index=i + 1, title=title, url=url) for i, (title, url) in enumerate(chapters)]
    if indices:
        selected: List[SelectedChapter] = []
        for index in indices:
            if 1 <= index <= len(indexed):
                selected.append(indexed[index - 1])
        return selected
    start_idx = max(1, start)
    end_idx = end if end is not None else len(indexed)
    sliced = indexed[start_idx - 1 : end_idx]
    if max_chapters is not None:
        sliced = sliced[:max_chapters]
    return sliced


def download_book(
    options: DownloadOptions,
    parser: BaseParser,
    progress_cb: Optional[Callable[[int, int], None]] = None,
    log_cb: Optional[Callable[[str], None]] = None,
    cancel_event: Optional[threading.Event] = None,
) -> DownloadResult:
    if cancel_event and cancel_event.is_set():
        raise RuntimeError("Cancelled")
    converter = None
    if options.convert_simplified != "never":
        converter = ZhConverter(options.convert_simplified)

    client = HttpClient(
        delay=options.delay,
        timeout=options.timeout,
        retries=options.retries,
        backoff=options.retry_backoff,
        logger=_NoopLogger(),
    )

    meta, all_chapter_links = parser.fetch_book(client, options.toc_url)

    cover_bytes = None
    if meta.cover_url:
        try:
            cover_bytes = client.fetch_bytes(meta.cover_url)
        except ScraperError:
            cover_bytes = None
    all_chapter_links = dedupe_chapters(all_chapter_links)
    selected_chapters = select_chapters(
        all_chapter_links,
        options.start,
        options.end,
        options.max_chapters,
        options.chapter_indices,
    )

    cache = None
    book_key = meta.title
    try:
        if not options.no_cache:
            options.cache_dir.mkdir(parents=True, exist_ok=True)
            db_path = options.cache_dir / f"{safe_filename(book_key)}.sqlite3"
            legacy_dir = options.cache_dir if options.cache_dir.exists() else None
            cache = SQLiteCache(db_path, _NoopLogger(), legacy_dir)

        total = len(selected_chapters)
        skipped: List[str] = []
        results: List[Optional[Chapter]] = [None] * total
        cached_chapters: Dict[int, Tuple[str, List[str]]] = {}
        if cache and not options.refresh_cache:
            chapter_pairs = [(chapter.index, chapter.url) for chapter in selected_chapters]
            cached_chapters = cache.get_batch(
                book_key,
                chapter_pairs,
                options.convert_simplified,
                options.min_paragraphs,
                options.min_chars,
            )

        if progress_cb:
            progress_cb(0, total)

        def handle_skip(index: int, title_hint: str, url: str, exc: Exception) -> None:
            message = f"{index}\t{url}\t{title_hint}\t{exc}"
            skipped.append(message)
            if log_cb:
                log_cb(f"Skip chapter {index}: {exc}")

        def worker(
            task_index: int, selected: SelectedChapter
        ) -> Tuple[int, Optional[Chapter], Optional[Exception]]:
            if cancel_event and cancel_event.is_set():
                return task_index, None, RuntimeError("Cancelled")
            chapter_index = selected.index
            title_hint = selected.title
            url = selected.url
            if cache and not options.refresh_cache:
                cached = cached_chapters.get(chapter_index)
                if cached:
                    title, paragraphs = cached
                    return task_index, Chapter(index=chapter_index, title=title or title_hint, url=url, paragraphs=paragraphs), None
            try:
                title, paragraphs = fetch_chapter_with_retries(
                    client,
                    parser,
                    url,
                    options.retries,
                    converter,
                    options.min_paragraphs,
                    options.min_chars,
                    book_key,
                    options.use_mirrors,
                    _NoopLogger(),
                )
            except ScraperError as exc:
                return task_index, None, ContentError(str(exc))
            final_title = title_hint if title == "Untitled" else title
            chapter = Chapter(index=chapter_index, title=final_title, url=url, paragraphs=paragraphs)
            if cache:
                cache.set(
                    book_key,
                    chapter_index,
                    url,
                    final_title,
                    paragraphs,
                    options.convert_simplified,
                    options.min_paragraphs,
                    options.min_chars,
                )
            return task_index, chapter, None

        def update_progress(count: int) -> None:
            if progress_cb:
                progress_cb(count, total)

        if options.workers <= 1:
            for task_index, selected in enumerate(selected_chapters):
                if cancel_event and cancel_event.is_set():
                    raise RuntimeError("Cancelled")
                _, chapter, error = worker(task_index, selected)
                if error:
                    if cancel_event and cancel_event.is_set():
                        raise RuntimeError("Cancelled")
                    if options.strict:
                        raise RuntimeError(str(error))
                    handle_skip(selected.index, selected.title, selected.url, error)
                else:
                    results[task_index] = chapter
                update_progress(task_index + 1)
        else:
            from concurrent.futures import ThreadPoolExecutor, as_completed

            with ThreadPoolExecutor(max_workers=options.workers) as executor:
                future_map = {
                    executor.submit(worker, task_index, selected): task_index
                    for task_index, selected in enumerate(selected_chapters)
                }
                completed = 0
                for future in as_completed(future_map):
                    if cancel_event and cancel_event.is_set():
                        for pending in future_map:
                            pending.cancel()
                        raise RuntimeError("Cancelled")
                    task_index, chapter, error = future.result()
                    selected = selected_chapters[task_index]
                    if error:
                        if cancel_event and cancel_event.is_set():
                            raise RuntimeError("Cancelled")
                        if options.strict:
                            raise RuntimeError(str(error))
                        handle_skip(selected.index, selected.title, selected.url, error)
                    else:
                        results[task_index] = chapter
                    completed += 1
                    update_progress(completed)

        if cancel_event and cancel_event.is_set():
            raise RuntimeError("Cancelled")
        chapters = [ch for ch in results if ch is not None]
        if not chapters:
            raise RuntimeError("No chapters found. Check toc url.")

        if converter and converter.book_should_convert(book_key):
            if converter.has_trad_chars(meta.title):
                meta.title = converter.convert_text(meta.title)
            if converter.has_trad_chars(meta.author):
                meta.author = converter.convert_text(meta.author)
            for chapter in chapters:
                if converter.needs_conversion_sample(chapter.title, chapter.paragraphs):
                    chapter.title = converter.convert_text(chapter.title)
                    chapter.paragraphs = [converter.convert_text(p) for p in chapter.paragraphs]

        identifier = urlparse(options.toc_url).netloc
        if options.output_path:
            output_path = options.output_path
        else:
            filename = f"{safe_filename(meta.title)}.epub"
            output_path = options.output_dir / filename
        skipped_path = output_path.with_suffix(".skipped.txt")

        if cancel_event and cancel_event.is_set():
            raise RuntimeError("Cancelled")
        build_epub(meta, chapters, output_path, identifier, cover_bytes=cover_bytes)
        if skipped:
            skipped_path.parent.mkdir(parents=True, exist_ok=True)
            skipped_path.write_text("\n".join(skipped), encoding="utf-8")
        else:
            skipped_path = None

        return DownloadResult(
            meta=meta,
            output_path=output_path,
            skipped_path=skipped_path,
            total=total,
            skipped_count=len(skipped),
        )
    finally:
        if cache:
            cache.close()


class _NoopLogger:
    def debug(self, *args: object, **kwargs: object) -> None:
        return None

    def info(self, *args: object, **kwargs: object) -> None:
        return None

    def warning(self, *args: object, **kwargs: object) -> None:
        return None

    def error(self, *args: object, **kwargs: object) -> None:
        return None
