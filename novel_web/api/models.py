from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field, field_validator

from novel_web.rules import SiteRule


class TocParseRequest(BaseModel):
    toc_url: str = Field(..., min_length=1)
    max_chapters: Optional[int] = None


class TocChapter(BaseModel):
    index: int
    title: str
    url: str


class TocParseResponse(BaseModel):
    parser: str
    title: str
    author: str
    cover_url: Optional[str] = None
    total: int
    chapters: List[TocChapter]


class JobCreateRequest(BaseModel):
    toc_url: str = Field(..., min_length=1)
    start: int = Field(default=1, ge=1)
    end: Optional[int] = Field(default=None, ge=1)
    max_chapters: Optional[int] = Field(default=None, ge=1)
    chapter_indices: Optional[List[int]] = None
    convert_simplified: Optional[str] = Field(default=None, pattern="^(auto|always|never)$")
    use_mirrors: Optional[bool] = None
    workers: Optional[int] = Field(default=None, ge=1, le=16)
    delay: Optional[float] = Field(default=None, ge=0.0, le=10.0)
    timeout: Optional[float] = Field(default=None, ge=1.0, le=120.0)
    retries: Optional[int] = Field(default=None, ge=1, le=10)
    retry_backoff: Optional[float] = Field(default=None, ge=0.0, le=10.0)
    min_paragraphs: Optional[int] = Field(default=None, ge=0, le=1000)
    min_chars: Optional[int] = Field(default=None, ge=0, le=100000)
    refresh_cache: bool = False
    no_cache: bool = False
    @field_validator("chapter_indices")
    @classmethod
    def validate_indices(cls, value: Optional[List[int]]) -> Optional[List[int]]:
        if value is None:
            return value
        if any(index < 1 for index in value):
            raise ValueError("chapter_indices must be >= 1")
        return value

    @field_validator("end")
    @classmethod
    def validate_end(cls, value: Optional[int], info) -> Optional[int]:
        start = info.data.get("start")
        if value is not None and start is not None and value < start:
            raise ValueError("end must be >= start")
        return value



class JobStatusResponse(BaseModel):
    id: str
    status: str
    toc_url: str
    title: Optional[str] = None
    author: Optional[str] = None
    total_chapters: Optional[int] = None
    completed_chapters: Optional[int] = None
    output_path: Optional[str] = None
    error_message: Optional[str] = None
    created_at: int
    updated_at: int


class JobEvent(BaseModel):
    id: int
    event_type: str
    payload: Dict[str, Any]
    created_at: int


class JobEventsResponse(BaseModel):
    events: List[JobEvent]


class BookmarkCreateRequest(BaseModel):
    name: str = Field(..., min_length=1)
    url: str = Field(..., min_length=1)


class BookmarkResponse(BaseModel):
    id: str
    name: str
    url: str
    created_at: int
    updated_at: int


class SiteRuleRequest(SiteRule):
    pass


class SiteRuleResponse(BaseModel):
    id: str
    name: str
    host_pattern: str
    rule: Dict[str, Any]
    created_at: int
    updated_at: int


class SiteRulePreviewRequest(BaseModel):
    toc_url: str = Field(..., min_length=1)
    rule: SiteRule
    max_chapters: Optional[int] = None


class ScrapeRequest(BaseModel):
    url: str = Field(..., min_length=1)
    format: Optional[str] = "epub"


class TaskProgressResponse(BaseModel):
    taskId: str
    status: str
    progress: float
    logs: List[str] = []
    error: Optional[str] = None
    lastEventId: Optional[int] = None


class ScrapingTaskResponse(BaseModel):
    taskId: str
    url: str
    status: str
    progress: float
    createdAt: str
    completedAt: Optional[str] = None
    error: Optional[str] = None
