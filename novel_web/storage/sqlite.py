import json
import sqlite3
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional

from novel_web.core.constants import DEFAULT_EVENT_LIST_LIMIT, DEFAULT_JOB_LIST_LIMIT


@dataclass(frozen=True)
class JobRecord:
    id: str
    status: str
    toc_url: str
    title: Optional[str]
    author: Optional[str]
    total_chapters: Optional[int]
    completed_chapters: Optional[int]
    output_path: Optional[str]
    error_message: Optional[str]
    config: Dict[str, Any]
    created_at: int
    updated_at: int


@dataclass(frozen=True)
class JobEventRecord:
    id: int
    job_id: str
    event_type: str
    payload: Dict[str, Any]
    created_at: int


@dataclass(frozen=True)
class SiteRuleRecord:
    id: str
    name: str
    host_pattern: str
    rule: Dict[str, Any]
    created_at: int
    updated_at: int


@dataclass(frozen=True)
class BookmarkRecord:
    id: str
    name: str
    url: str
    created_at: int
    updated_at: int


ALLOWED_JOB_FIELDS = {
    "status",
    "title",
    "author",
    "total_chapters",
    "completed_chapters",
    "output_path",
    "error_message",
}


class SQLiteStore:
    def __init__(self, db_path: Path) -> None:
        self.db_path = db_path
        self._lock = threading.Lock()
        self._conn = sqlite3.connect(db_path, check_same_thread=False)
        self._conn.execute("PRAGMA journal_mode=WAL")
        self._conn.execute("PRAGMA synchronous=NORMAL")
        self._init_db()

    def _init_db(self) -> None:
        with self._lock:
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS jobs (
                    id TEXT PRIMARY KEY,
                    status TEXT NOT NULL,
                    toc_url TEXT NOT NULL,
                    title TEXT,
                    author TEXT,
                    total_chapters INTEGER,
                    completed_chapters INTEGER,
                    output_path TEXT,
                    error_message TEXT,
                    config_json TEXT NOT NULL,
                    created_at INTEGER NOT NULL,
                    updated_at INTEGER NOT NULL
                )
                """
            )
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS job_events (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    job_id TEXT NOT NULL,
                    event_type TEXT NOT NULL,
                    payload_json TEXT NOT NULL,
                    created_at INTEGER NOT NULL
                )
                """
            )
            self._conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_job_events_job ON job_events (job_id, id)"
            )
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS site_rules (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    host_pattern TEXT NOT NULL,
                    rule_json TEXT NOT NULL,
                    created_at INTEGER NOT NULL,
                    updated_at INTEGER NOT NULL
                )
                """
            )
            self._conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_site_rules_host ON site_rules (host_pattern)"
            )
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS bookmarks (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    url TEXT NOT NULL,
                    created_at INTEGER NOT NULL,
                    updated_at INTEGER NOT NULL
                )
                """
            )
            self._conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_bookmarks_url ON bookmarks (url)"
            )
            self._conn.commit()

    def _now(self) -> int:
        return int(time.time())

    def create_job(self, job_id: str, toc_url: str, config: Dict[str, Any]) -> None:
        now = self._now()
        payload = json.dumps(config, ensure_ascii=False)
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO jobs (id, status, toc_url, config_json, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (job_id, "pending", toc_url, payload, now, now),
            )
            self._conn.commit()

    def update_job(self, job_id: str, **fields: Any) -> None:
        if not fields:
            return
        invalid_fields = set(fields.keys()) - ALLOWED_JOB_FIELDS
        if invalid_fields:
            raise ValueError(f"Invalid fields: {sorted(invalid_fields)}")
        fields["updated_at"] = self._now()
        columns = ", ".join(f"{key} = ?" for key in fields.keys())
        values = list(fields.values())
        values.append(job_id)
        with self._lock:
            self._conn.execute(
                f"UPDATE jobs SET {columns} WHERE id = ?",
                values,
            )
            self._conn.commit()

    def get_job(self, job_id: str) -> Optional[JobRecord]:
        with self._lock:
            row = self._conn.execute(
                """
                SELECT id, status, toc_url, title, author, total_chapters, completed_chapters,
                       output_path, error_message, config_json, created_at, updated_at
                FROM jobs WHERE id = ?
                """,
                (job_id,),
            ).fetchone()
        if not row:
            return None
        config = json.loads(row[9]) if row[9] else {}
        return JobRecord(
            id=row[0],
            status=row[1],
            toc_url=row[2],
            title=row[3],
            author=row[4],
            total_chapters=row[5],
            completed_chapters=row[6],
            output_path=row[7],
            error_message=row[8],
            config=config,
            created_at=row[10],
            updated_at=row[11],
        )

    def list_jobs(self, limit: int = DEFAULT_JOB_LIST_LIMIT) -> List[JobRecord]:
        with self._lock:
            rows = self._conn.execute(
                """
                SELECT id, status, toc_url, title, author, total_chapters, completed_chapters,
                       output_path, error_message, config_json, created_at, updated_at
                FROM jobs ORDER BY created_at DESC LIMIT ?
                """,
                (limit,),
            ).fetchall()
        jobs: List[JobRecord] = []
        for row in rows:
            config = json.loads(row[9]) if row[9] else {}
            jobs.append(
                JobRecord(
                    id=row[0],
                    status=row[1],
                    toc_url=row[2],
                    title=row[3],
                    author=row[4],
                    total_chapters=row[5],
                    completed_chapters=row[6],
                    output_path=row[7],
                    error_message=row[8],
                    config=config,
                    created_at=row[10],
                    updated_at=row[11],
                )
            )
        return jobs

    def add_job_event(self, job_id: str, event_type: str, payload: Dict[str, Any]) -> int:
        now = self._now()
        payload_json = json.dumps(payload, ensure_ascii=False)
        with self._lock:
            cursor = self._conn.execute(
                """
                INSERT INTO job_events (job_id, event_type, payload_json, created_at)
                VALUES (?, ?, ?, ?)
                """,
                (job_id, event_type, payload_json, now),
            )
            self._conn.commit()
            return cursor.lastrowid if cursor.lastrowid is not None else 0

    def list_job_events(
        self, job_id: str, after_id: int = 0, limit: int = DEFAULT_EVENT_LIST_LIMIT
    ) -> List[JobEventRecord]:
        with self._lock:
            rows = self._conn.execute(
                """
                SELECT id, job_id, event_type, payload_json, created_at
                FROM job_events WHERE job_id = ? AND id > ?
                ORDER BY id ASC LIMIT ?
                """,
                (job_id, after_id, limit),
            ).fetchall()
        events: List[JobEventRecord] = []
        for row in rows:
            payload = json.loads(row[3]) if row[3] else {}
            events.append(
                JobEventRecord(
                    id=row[0],
                    job_id=row[1],
                    event_type=row[2],
                    payload=payload,
                    created_at=row[4],
                )
            )
        return events

    def upsert_site_rule(self, rule_id: str, name: str, host_pattern: str, rule: Dict[str, Any]) -> None:
        now = self._now()
        payload = json.dumps(rule, ensure_ascii=False)
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO site_rules (id, name, host_pattern, rule_json, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    name = excluded.name,
                    host_pattern = excluded.host_pattern,
                    rule_json = excluded.rule_json,
                    updated_at = excluded.updated_at
                """,
                (rule_id, name, host_pattern, payload, now, now),
            )
            self._conn.commit()

    def list_site_rules(self) -> List[SiteRuleRecord]:
        with self._lock:
            rows = self._conn.execute(
                """
                SELECT id, name, host_pattern, rule_json, created_at, updated_at
                FROM site_rules ORDER BY created_at DESC
                """
            ).fetchall()
        rules: List[SiteRuleRecord] = []
        for row in rows:
            payload = json.loads(row[3]) if row[3] else {}
            rules.append(
                SiteRuleRecord(
                    id=row[0],
                    name=row[1],
                    host_pattern=row[2],
                    rule=payload,
                    created_at=row[4],
                    updated_at=row[5],
                )
            )
        return rules

    def get_site_rule(self, rule_id: str) -> Optional[SiteRuleRecord]:
        with self._lock:
            row = self._conn.execute(
                """
                SELECT id, name, host_pattern, rule_json, created_at, updated_at
                FROM site_rules WHERE id = ?
                """,
                (rule_id,),
            ).fetchone()
        if not row:
            return None
        payload = json.loads(row[3]) if row[3] else {}
        return SiteRuleRecord(
            id=row[0],
            name=row[1],
            host_pattern=row[2],
            rule=payload,
            created_at=row[4],
            updated_at=row[5],
        )

    def delete_site_rule(self, rule_id: str) -> None:
        with self._lock:
            self._conn.execute("DELETE FROM site_rules WHERE id = ?", (rule_id,))
            self._conn.commit()

    def create_bookmark(self, bookmark_id: str, name: str, url: str) -> None:
        now = self._now()
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO bookmarks (id, name, url, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (bookmark_id, name, url, now, now),
            )
            self._conn.commit()

    def list_bookmarks(self) -> List[BookmarkRecord]:
        with self._lock:
            rows = self._conn.execute(
                """
                SELECT id, name, url, created_at, updated_at
                FROM bookmarks ORDER BY created_at DESC
                """
            ).fetchall()
        return [
            BookmarkRecord(id=row[0], name=row[1], url=row[2], created_at=row[3], updated_at=row[4])
            for row in rows
        ]

    def get_bookmark(self, bookmark_id: str) -> Optional[BookmarkRecord]:
        with self._lock:
            row = self._conn.execute(
                """
                SELECT id, name, url, created_at, updated_at
                FROM bookmarks WHERE id = ?
                """,
                (bookmark_id,),
            ).fetchone()
        if not row:
            return None
        return BookmarkRecord(id=row[0], name=row[1], url=row[2], created_at=row[3], updated_at=row[4])

    def delete_bookmark(self, bookmark_id: str) -> None:
        with self._lock:
            self._conn.execute("DELETE FROM bookmarks WHERE id = ?", (bookmark_id,))
            self._conn.commit()

    def close(self) -> None:
        with self._lock:
            self._conn.close()


def ensure_paths(paths: Iterable[Path]) -> None:
    for path in paths:
        path.mkdir(parents=True, exist_ok=True)
