from typing import List, Optional

from pydantic import BaseModel, Field, field_validator


class JobRequest(BaseModel):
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
    @field_validator("end")
    @classmethod
    def validate_end(cls, value: Optional[int], info) -> Optional[int]:
        start = info.data.get("start")
        if value is not None and start is not None and value < start:
            raise ValueError("end must be >= start")
        return value

    @field_validator("chapter_indices")
    @classmethod
    def validate_indices(cls, value: Optional[List[int]]) -> Optional[List[int]]:
        if value is None:
            return value
        if any(index < 1 for index in value):
            raise ValueError("chapter_indices must be >= 1")
        return value
