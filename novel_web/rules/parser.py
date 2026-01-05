from typing import List, Optional, Tuple
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from shuhaige_epub import BaseParser, BookMeta, ParseError

from .models import SiteRule


class RuleBasedParser(BaseParser):
    def __init__(self, rule: SiteRule) -> None:
        self.rule = rule

    @property
    def name(self) -> str:
        return f"rule:{self.rule.id}"

    def fetch_book(self, client, toc_url: str) -> Tuple[BookMeta, List[Tuple[str, str]]]:
        toc_html = client.fetch_html(toc_url)
        soup = BeautifulSoup(toc_html, "lxml")
        meta = self._parse_meta(soup, toc_url)
        index_pages = self._parse_toc_pages(soup, toc_url)
        chapter_links: List[Tuple[str, str]] = []
        for page_url in index_pages:
            page_html = toc_html if page_url == toc_url else client.fetch_html(page_url)
            page_soup = BeautifulSoup(page_html, "lxml")
            chapter_links.extend(self._parse_chapter_links(page_soup, page_url))
        return meta, chapter_links

    def fetch_chapter(self, client, chapter_url: str) -> Tuple[str, List[str]]:
        current_url = chapter_url
        seen = set()
        paragraphs: List[str] = []
        title = ""
        while current_url and current_url not in seen:
            seen.add(current_url)
            html_text = client.fetch_html(current_url)
            soup = BeautifulSoup(html_text, "lxml")
            if not title:
                title_node = soup.select_one(self.rule.chapter.title_selector)
                title = title_node.get_text(strip=True) if title_node else "Untitled"
            content_node = soup.select_one(self.rule.chapter.content_selector)
            if not content_node:
                raise ParseError("Missing chapter content")
            if self.rule.chapter.paragraph_selector:
                for para in content_node.select(self.rule.chapter.paragraph_selector):
                    text = " ".join(para.stripped_strings)
                    if text:
                        paragraphs.append(text)
            else:
                text = content_node.get_text("\n", strip=True)
                paragraphs.extend([line for line in text.splitlines() if line])
            next_url = self._parse_next_page(soup, current_url)
            if not next_url or next_url in seen:
                break
            current_url = next_url
        return title or "Untitled", paragraphs

    def _parse_meta(self, soup: BeautifulSoup, base_url: str) -> BookMeta:
        title_node = soup.select_one(self.rule.toc.title_selector)
        if not title_node:
            raise ParseError("Missing book title")
        title = title_node.get_text(strip=True)
        author = "Unknown"
        if self.rule.toc.author_selector:
            author_node = soup.select_one(self.rule.toc.author_selector)
            if author_node:
                author = author_node.get_text(strip=True) or "Unknown"
        cover_url = None
        if self.rule.toc.cover_selector:
            cover_node = soup.select_one(self.rule.toc.cover_selector)
            if cover_node and cover_node.get(self.rule.toc.cover_attr):
                cover_url = urljoin(base_url, cover_node[self.rule.toc.cover_attr])
        if not cover_url:
            meta_cover = soup.find("meta", {"property": "og:image"}) or soup.find("meta", {"name": "og:image"})
            if meta_cover and meta_cover.get("content"):
                cover_url = urljoin(base_url, meta_cover["content"])
        return BookMeta(title=title, author=author, cover_url=cover_url)

    def _parse_toc_pages(self, soup: BeautifulSoup, base_url: str) -> List[str]:
        pages = [base_url]
        selector = self.rule.toc.toc_page_links_selector
        if not selector:
            return pages
        for anchor in soup.select(selector):
            href = anchor.get(self.rule.toc.toc_page_links_attr)
            if href:
                pages.append(urljoin(base_url, href))
        return list(dict.fromkeys(pages))

    def _parse_chapter_links(self, soup: BeautifulSoup, base_url: str) -> List[Tuple[str, str]]:
        chapters: List[Tuple[str, str]] = []
        for anchor in soup.select(self.rule.toc.chapter_links_selector):
            href = anchor.get("href")
            if not href:
                continue
            title: Optional[str] = None
            if self.rule.toc.chapter_title_attr:
                title = anchor.get(self.rule.toc.chapter_title_attr)
            if not title:
                title = anchor.get_text(strip=True)
            if not title:
                continue
            chapters.append((title, urljoin(base_url, href)))
        return chapters

    def _parse_next_page(self, soup: BeautifulSoup, base_url: str) -> Optional[str]:
        selector = self.rule.chapter.next_page_selector
        if not selector:
            return None
        node = soup.select_one(selector)
        if not node:
            return None
        href = node.get(self.rule.chapter.next_page_attr)
        if not href:
            return None
        return urljoin(base_url, href)
