from typing import Optional

from pydantic import BaseModel, Field


class TocRule(BaseModel):
    title_selector: str
    author_selector: Optional[str] = None
    cover_selector: Optional[str] = None
    cover_attr: str = "src"
    chapter_links_selector: str
    chapter_title_attr: Optional[str] = None
    toc_page_links_selector: Optional[str] = None
    toc_page_links_attr: str = "href"


class ChapterRule(BaseModel):
    title_selector: str
    content_selector: str
    paragraph_selector: Optional[str] = "p"
    next_page_selector: Optional[str] = None
    next_page_attr: str = "href"


class SiteRule(BaseModel):
    id: str = Field(..., min_length=1)
    name: str = Field(..., min_length=1)
    host_pattern: str = Field(..., min_length=1)
    toc: TocRule
    chapter: ChapterRule
