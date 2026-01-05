#!/usr/bin/env python3
import argparse
import html
import json
import logging
import re
import sqlite3
import threading
import time
from abc import ABC, abstractmethod
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Tuple
from urllib.parse import parse_qs, urlencode, urljoin, urlparse, urlunparse

import requests
import yaml
from bs4 import BeautifulSoup
from ebooklib import epub

try:
    from opencc import OpenCC
except ImportError:
    OpenCC = None

try:
    from tqdm import tqdm
except ImportError:
    tqdm = None

USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36"

IXDZS_MIRRORS = ["ixdzs8.com", "ixdzs.hk", "ixdzs.tw"]
MAX_SHUHAIGE_INDEX_PAGES = 500  # ✅ 提升分页限制到500页
DEFAULT_CACHE_EXPIRE_DAYS = 30

TRAD_ONLY_CHARS = set(
    "體國書裡後麼鬧發愛覺與將當關數電這那著對處風題學簡繁傳權畫廣興價"
    "裏們輕顯靈嚴陰陽龍鳳點帶醫歲邊雲聲貓貝魚開閉過還靜兒離萬壞樂鬥藝護寶壓驚"
    "臺灣網絡軟硬件資訊計畫製進運達選連環現錶鍾鐘濟經緯線綫織組細終紅約級紀純紛紙給統絲絕絡結編緣練縣總繼續維綿綱罷羅義習翻聯聲舊舉艱藥薦術衛衝補裝褲視覺覽親觀規設證認該詞詢詩話誌誤說誰課調談請諸講謀證識護譯讀變讓豐負貞責貢財貨販賣賞賢質賴賺購贊趕超連進遠適選邊鄉鄰釋針鋼錄錯鑽長門關闊陣隊階際陳陸陰險雖雙難雲零霧靜韻響頂頁順須頓頭類願顏顧風飄餘館馬駐驗體髮鳥鹽麗黨齊齡"
)
SIMP_ONLY_CHARS = set(
    "体国书里后么闹发爱觉与将当关数电这那着对处风题学简繁传权画广兴价"
    "里们轻显灵严阴阳龙凤点带医岁边云声猫贝鱼开闭过还静儿离万坏乐斗艺护宝压惊"
    "台湾网络软硬件资讯计划制进运达选连环现表钟济经纬线织组细终红约级纪纯纷纸给统丝绝络结编缘练县总继续维绵纲罢罗义习翻联声旧举艰药荐术卫冲补装裤视觉览亲观规设证认该词询诗话志误说谁课调谈请诸讲谋证识护译读变让丰负贞责贡财货贩卖赏贤质赖赚购赞赶超连进远适选边乡邻释针钢录错钻长门关阔阵队阶际陈陆阴险虽双难云零雾静韵响顶页顺须顿头类愿颜顾风飘余馆马驻验体发鸟盐丽党齐龄"
)

BOILERPLATE_PATTERNS = [
    re.compile(r"^本章未完"),
    re.compile(r"^这章没有结束"),
    re.compile(r"请点击下一页继续阅读"),
    re.compile(r"喜欢.*请大家收藏"),
    re.compile(r"书海阁小说网更新速度"),
    re.compile(r"爱下电子书"),
    re.compile(r"最新网址"),
    re.compile(r"手机阅读"),
    re.compile(r"加入书签"),
    re.compile(r"投票推荐"),
    re.compile(r"(shuhaige|ixdzs)", re.IGNORECASE),
]


class ScraperError(RuntimeError):
    pass


class NetworkError(ScraperError):
    pass


class ChallengeError(ScraperError):
    pass


class ParseError(ScraperError):
    pass


class ContentError(ScraperError):
    pass


@dataclass
class Chapter:
    index: int
    title: str
    url: str
    paragraphs: List[str]


@dataclass
class BookMeta:
    title: str
    author: str
    cover_url: Optional[str] = None


class ZhConverter:
    def __init__(self, mode: str, min_trad_chars: int = 10, ratio_threshold: float = 1.5) -> None:
        self.mode = mode
        self.min_trad_chars = max(1, min_trad_chars)
        self.ratio_threshold = max(1.1, ratio_threshold)
        self._decision_cache: Dict[str, bool] = {}
        self._lock = threading.Lock()
        if mode != "never":
            if OpenCC is None:
                raise SystemExit("OpenCC is required for Simplified conversion. Install opencc and retry.")
            self.converter = OpenCC("t2s")
        else:
            self.converter = None

    def _create_sample(self, title: str, paragraphs: List[str], max_len: int = 2000) -> str:
        if not paragraphs:
            return title[:max_len]
        if len(paragraphs) > 20:
            mid = len(paragraphs) // 2
            sample_paras = paragraphs[:3] + paragraphs[mid : mid + 3] + paragraphs[-3:]
        else:
            sample_paras = paragraphs[:10]
        sample = title + "".join(sample_paras)
        return sample[:max_len]

    def should_convert(self, text: str, cache_key: Optional[str] = None) -> bool:
        if self.mode == "always":
            return True
        if self.mode == "never":
            return False
        if not text:
            return False
        if cache_key:
            with self._lock:
                if self._decision_cache.get(cache_key):
                    return True
        trad_count = 0
        simp_count = 0
        for ch in text:
            if ch in TRAD_ONLY_CHARS:
                trad_count += 1
            elif ch in SIMP_ONLY_CHARS:
                simp_count += 1
            if trad_count >= self.min_trad_chars and trad_count >= simp_count * self.ratio_threshold:
                if cache_key:
                    with self._lock:
                        self._decision_cache[cache_key] = True
                return True
            if simp_count >= self.min_trad_chars and simp_count >= trad_count * (self.ratio_threshold + 0.5):
                return False
        if trad_count < self.min_trad_chars:
            return False
        result = trad_count >= simp_count * self.ratio_threshold
        if result and cache_key:
            with self._lock:
                self._decision_cache[cache_key] = True
        return result

    def convert_text(self, text: str) -> str:
        if not text or not self.converter:
            return text
        return self.converter.convert(text)

    def has_trad_chars(self, text: str) -> bool:
        if not text:
            return False
        return any(ch in TRAD_ONLY_CHARS for ch in text)

    def needs_conversion_sample(self, title: str, paragraphs: List[str]) -> bool:
        if self.mode == "never" or not self.converter:
            return False
        sample = self._create_sample(title, paragraphs)
        return self.has_trad_chars(sample)

    def convert_if_needed(
        self,
        title: str,
        paragraphs: List[str],
        cache_key: Optional[str] = None,
    ) -> Tuple[str, List[str]]:
        if self.mode == "never" or not self.converter:
            return title, paragraphs
        sample = self._create_sample(title, paragraphs)
        if not self.should_convert(sample, cache_key=cache_key):
            return title, paragraphs
        return self.convert_text(title), [self.convert_text(p) for p in paragraphs]

    def book_should_convert(self, cache_key: str) -> bool:
        if self.mode == "always":
            return True
        if self.mode == "never":
            return False
        if not cache_key:
            return False
        with self._lock:
            return self._decision_cache.get(cache_key, False)


class Throttle:
    def __init__(self, delay: float) -> None:
        self.delay = max(0.0, delay)
        self._last = 0.0
        self._lock = threading.Lock()

    def wait(self) -> None:
        if self.delay <= 0:
            return
        with self._lock:
            now = time.monotonic()
            elapsed = now - self._last
            if elapsed < self.delay:
                time.sleep(self.delay - elapsed)
            self._last = time.monotonic()


def compute_backoff(base: float, attempt: int, cap: float = 30.0) -> float:
    if base <= 0:
        return 0.0
    return min(base * (2 ** (attempt - 1)), cap)


class HttpClient:
    def __init__(self, delay: float, timeout: float, retries: int, backoff: float, logger: logging.Logger) -> None:
        self.timeout = timeout
        self.retries = max(1, retries)
        self.backoff = max(0.0, backoff)
        self.throttle = Throttle(delay)
        self.logger = logger
        self.pool_connections = 20
        self.pool_maxsize = 50
        self._local = threading.local()

    def _get_session(self) -> requests.Session:
        session = getattr(self._local, "session", None)
        if session is None:
            session = requests.Session()
            adapter = requests.adapters.HTTPAdapter(
                pool_connections=self.pool_connections,
                pool_maxsize=self.pool_maxsize,
                max_retries=0,
            )
            session.mount("http://", adapter)
            session.mount("https://", adapter)
            session.headers.update({
                "User-Agent": USER_AGENT,
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                "Accept-Language": "en-US,en;q=0.9",
            })
            self._local.session = session
        return session

    def _request(self, method: str, url: str, **kwargs: object) -> requests.Response:
        last_exc: Optional[requests.RequestException] = None
        for attempt in range(1, self.retries + 1):
            try:
                self.throttle.wait()
                start = time.monotonic()
                resp = self._get_session().request(method, url, timeout=self.timeout, **kwargs)
                elapsed = time.monotonic() - start
                self.logger.debug("%s %s -> %s (%.2fs)", method.upper(), url, resp.status_code, elapsed)
                if resp.status_code in {429, 500, 502, 503, 504}:
                    raise requests.RequestException(f"HTTP {resp.status_code} for {url}")
                return resp
            except requests.RequestException as exc:
                last_exc = exc
                self.logger.debug("Request failed (%s/%s): %s", attempt, self.retries, exc)
                if attempt == self.retries:
                    break
                time.sleep(compute_backoff(self.backoff, attempt))
        raise NetworkError(f"Request failed for {url}") from last_exc

    def fetch_html(self, url: str) -> str:
        target_url = url
        for attempt in range(1, self.retries + 1):
            resp = self._request("get", target_url, allow_redirects=True)
            resp.encoding = resp.apparent_encoding
            html_text = resp.text
            if not is_challenge_page(html_text):
                return html_text
            token = extract_challenge_token(html_text)
            if not token:
                break
            target_url = add_challenge_param(url, token)
            if attempt < self.retries:
                time.sleep(compute_backoff(self.backoff, attempt))
        raise ChallengeError(f"Challenge page did not resolve for {url}")

    def fetch_bytes(self, url: str) -> bytes:
        resp = self._request("get", url)
        return resp.content

    def post_json(self, url: str, data: dict) -> dict:
        resp = self._request("post", url, data=data)
        try:
            return resp.json()
        except ValueError as exc:
            raise ParseError(f"Invalid JSON from {url}") from exc


class SQLiteCache:
    def __init__(self, db_path: Path, logger: logging.Logger, legacy_dir: Optional[Path]) -> None:
        self.db_path = db_path
        self.logger = logger
        self.legacy_dir = legacy_dir
        self._lock = threading.Lock()
        self._conn = sqlite3.connect(db_path, check_same_thread=False)
        self._conn.execute("PRAGMA journal_mode=WAL")
        self._conn.execute("PRAGMA synchronous=NORMAL")
        self._init_db()

    def _init_db(self) -> None:
        with self._lock:
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS chapters (
                    book_key TEXT NOT NULL,
                    chapter_index INTEGER NOT NULL,
                    url TEXT NOT NULL,
                    title TEXT NOT NULL,
                    paragraphs TEXT NOT NULL,
                    convert_mode TEXT NOT NULL,
                    min_paragraphs INTEGER NOT NULL,
                    min_chars INTEGER NOT NULL,
                    updated_at INTEGER NOT NULL,
                    PRIMARY KEY (book_key, chapter_index)
                )
                """
            )
            self._conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_chapters_url ON chapters (book_key, url)"
            )
            self._conn.commit()

    def get(
        self,
        book_key: str,
        chapter_index: int,
        url: str,
        convert_mode: str,
        min_paragraphs: int,
        min_chars: int,
    ) -> Optional[Tuple[str, List[str]]]:
        with self._lock:
            row = self._conn.execute(
                """
                SELECT title, paragraphs FROM chapters
                WHERE book_key = ? AND chapter_index = ? AND url = ?
                  AND convert_mode = ? AND min_paragraphs = ? AND min_chars = ?
                """,
                (book_key, chapter_index, url, convert_mode, min_paragraphs, min_chars),
            ).fetchone()
        if row:
            title, paragraphs_json = row
            try:
                paragraphs = json.loads(paragraphs_json)
            except json.JSONDecodeError:
                return None
            if not isinstance(paragraphs, list):
                return None
            return title, paragraphs
        legacy = self._load_legacy_json(book_key, chapter_index, url, convert_mode, min_paragraphs, min_chars)
        if legacy:
            self.set(book_key, chapter_index, url, legacy[0], legacy[1], convert_mode, min_paragraphs, min_chars)
        return legacy

    def get_batch(
        self,
        book_key: str,
        chapters: List[Tuple[int, str]],
        convert_mode: str,
        min_paragraphs: int,
        min_chars: int,
    ) -> Dict[int, Tuple[str, List[str]]]:
        if not chapters:
            return {}
        expected = {index: url for index, url in chapters}
        indices = list(expected.keys())
        cached: Dict[int, Tuple[str, List[str]]] = {}
        chunk_size = 900
        for start in range(0, len(indices), chunk_size):
            chunk = indices[start : start + chunk_size]
            placeholders = ", ".join(["?"] * len(chunk))
            params = [book_key, convert_mode, min_paragraphs, min_chars, *chunk]
            with self._lock:
                rows = self._conn.execute(
                    f"""
                    SELECT chapter_index, url, title, paragraphs FROM chapters
                    WHERE book_key = ? AND convert_mode = ? AND min_paragraphs = ? AND min_chars = ?
                      AND chapter_index IN ({placeholders})
                    """,
                    params,
                ).fetchall()
            for chapter_index, url, title, paragraphs_json in rows:
                if expected.get(chapter_index) != url:
                    continue
                try:
                    paragraphs = json.loads(paragraphs_json)
                except json.JSONDecodeError:
                    continue
                if not isinstance(paragraphs, list):
                    continue
                cached[chapter_index] = (title, paragraphs)
        missing = [(idx, expected[idx]) for idx in indices if idx not in cached]
        for chapter_index, url in missing:
            legacy = self._load_legacy_json(book_key, chapter_index, url, convert_mode, min_paragraphs, min_chars)
            if legacy:
                cached[chapter_index] = legacy
                self.set(book_key, chapter_index, url, legacy[0], legacy[1], convert_mode, min_paragraphs, min_chars)
        return cached

    def get_chapters_batch(
        self,
        book_key: str,
        chapters: List[Tuple[int, str]],
        convert_mode: str,
        min_paragraphs: int,
        min_chars: int,
    ) -> Dict[int, Tuple[str, List[str]]]:
        return self.get_batch(book_key, chapters, convert_mode, min_paragraphs, min_chars)

    def set(
        self,
        book_key: str,
        chapter_index: int,
        url: str,
        title: str,
        paragraphs: List[str],
        convert_mode: str,
        min_paragraphs: int,
        min_chars: int,
    ) -> None:
        payload = json.dumps(paragraphs, ensure_ascii=False)
        with self._lock:
            self._conn.execute(
                """
                INSERT OR REPLACE INTO chapters
                (book_key, chapter_index, url, title, paragraphs, convert_mode, min_paragraphs, min_chars, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (book_key, chapter_index, url, title, payload, convert_mode, min_paragraphs, min_chars, int(time.time())),
            )
            self._conn.commit()

    def clear_old_entries(self, days: int = DEFAULT_CACHE_EXPIRE_DAYS) -> int:
        cutoff = int(time.time()) - days * 86400
        with self._lock:
            cursor = self._conn.execute(
                "DELETE FROM chapters WHERE updated_at < ?",
                (cutoff,),
            )
            deleted = cursor.rowcount if cursor.rowcount is not None else 0
            self._conn.commit()
            if deleted > 0:
                self._conn.execute("VACUUM")
                self._conn.commit()
        return deleted

    def close(self) -> None:
        with self._lock:
            self._conn.close()

    def _load_legacy_json(
        self,
        book_key: str,
        chapter_index: int,
        url: str,
        convert_mode: str,
        min_paragraphs: int,
        min_chars: int,
    ) -> Optional[Tuple[str, List[str]]]:
        if not self.legacy_dir:
            return None
        path = self.legacy_dir / safe_filename(book_key) / f"chapter_{chapter_index:04d}.json"
        if not path.exists():
            return None
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return None
        if data.get("url") != url:
            return None
        if data.get("convert_mode") != convert_mode:
            return None
        title = data.get("title") or ""
        paragraphs = data.get("paragraphs")
        if not isinstance(paragraphs, list):
            return None
        if not is_content_valid(paragraphs, min_paragraphs, min_chars):
            return None
        self.logger.debug("Imported legacy cache: %s", path)
        return title, paragraphs


class BaseParser(ABC):
    @property
    @abstractmethod
    def name(self) -> str:
        raise NotImplementedError

    @abstractmethod
    def fetch_book(self, client: HttpClient, toc_url: str) -> Tuple[BookMeta, List[Tuple[str, str]]]:
        raise NotImplementedError

    @abstractmethod
    def fetch_chapter(self, client: HttpClient, chapter_url: str) -> Tuple[str, List[str]]:
        raise NotImplementedError

    def mirror_urls(self, chapter_url: str, use_mirrors: bool) -> List[str]:
        return [chapter_url]


class ShuhaigeParser(BaseParser):
    @property
    def name(self) -> str:
        return "shuhaige"

    def fetch_book(self, client: HttpClient, toc_url: str) -> Tuple[BookMeta, List[Tuple[str, str]]]:
        toc_html = client.fetch_html(toc_url)
        toc_soup = BeautifulSoup(toc_html, "lxml")
        meta = parse_shuhaige_book_meta(toc_html, toc_url, soup=toc_soup)
        index_pages = collect_shuhaige_index_pages(client, toc_url, toc_html, soup=toc_soup)
        chapter_links: List[Tuple[str, str]] = []
        for page_url in index_pages:
            page_html = client.fetch_html(page_url)
            page_chapters = parse_shuhaige_chapter_links(page_html, page_url)
            if not page_chapters and len(index_pages) > 1:
                raise ParseError(f"Pagination failed: empty chapter list on {page_url}")
            chapter_links.extend(page_chapters)
        return meta, chapter_links

    def fetch_chapter(self, client: HttpClient, chapter_url: str) -> Tuple[str, List[str]]:
        current_url = chapter_url
        all_paragraphs: List[str] = []
        title = ""
        seen_urls = set()
        while current_url and current_url not in seen_urls:
            seen_urls.add(current_url)
            html_text = client.fetch_html(current_url)
            chapter_id, page_title, paragraphs, next_page = parse_shuhaige_chapter_page(html_text, current_url)
            if not title:
                title = page_title
            all_paragraphs.extend(paragraphs)
            current_url = next_page
        return title or "Untitled", all_paragraphs


class IxdzsParser(BaseParser):
    @property
    def name(self) -> str:
        return "ixdzs"

    def fetch_book(self, client: HttpClient, toc_url: str) -> Tuple[BookMeta, List[Tuple[str, str]]]:
        toc_html = client.fetch_html(toc_url)
        toc_soup = BeautifulSoup(toc_html, "lxml")
        meta = parse_ixdzs_meta(toc_html, toc_url, soup=toc_soup)
        if not meta:
            meta = BookMeta(title="IxDzs Book", author="Unknown")
        bid = parse_ixdzs_book_id(toc_html, toc_url, soup=toc_soup)
        if not bid:
            raise ParseError("Could not determine book id from toc url.")
        api_url = urljoin(toc_url, "/novel/clist/")
        data = client.post_json(api_url, {"bid": bid})
        if data.get("rs") != 200:
            raise ParseError("Chapter list request failed.")
        items = data.get("data", [])
        chapters: List[Tuple[int, str, str]] = []
        for item in items:
            if str(item.get("ctype")) != "0":
                continue
            order_raw = item.get("ordernum")
            try:
                order_num = int(order_raw)
            except (TypeError, ValueError):
                continue
            title = item.get("title") or f"Chapter {order_num}"
            url = urljoin(toc_url, f"/read/{bid}/p{order_num}.html")
            chapters.append((order_num, title, url))
        chapters.sort(key=lambda row: row[0])
        return meta, [(title, url) for _, title, url in chapters]

    def fetch_chapter(self, client: HttpClient, chapter_url: str) -> Tuple[str, List[str]]:
        html_text = client.fetch_html(chapter_url)
        return parse_ixdzs_chapter_page(html_text)

    def mirror_urls(self, chapter_url: str, use_mirrors: bool) -> List[str]:
        if not use_mirrors:
            return [chapter_url]
        parsed = urlparse(chapter_url)
        candidates = [urlunparse(parsed._replace(netloc=mirror)) for mirror in IXDZS_MIRRORS]
        if parsed.netloc not in IXDZS_MIRRORS:
            candidates.insert(0, chapter_url)
        return list(dict.fromkeys(candidates))


class SiteParserFactory:
    def __init__(self) -> None:
        self.parsers = {
            "ixdzs": IxdzsParser(),
            "shuhaige": ShuhaigeParser(),
        }

    def get_parser(self, toc_url: str) -> BaseParser:
        host = urlparse(toc_url).netloc.lower()
        if "ixdzs" in host:
            return self.parsers["ixdzs"]
        if "shuhaige" in host:
            return self.parsers["shuhaige"]
        raise SystemExit(f"Unsupported site: {host}")


def is_challenge_page(html_text: str) -> bool:
    if "正在验证浏览器" in html_text or "安全验证" in html_text:
        return True
    lowered = html_text.lower()
    if "challenge" in lowered and "token" in lowered and "location.href" in lowered:
        return True
    return False


def extract_challenge_token(html_text: str) -> Optional[str]:
    match = re.search(r'token\s*=\s*"([^"]+)"', html_text)
    if not match:
        return None
    return match.group(1)


def add_challenge_param(url: str, token: str) -> str:
    parsed = urlparse(url)
    query = parse_qs(parsed.query)
    query["challenge"] = [token]
    new_query = urlencode(query, doseq=True)
    return urlunparse(parsed._replace(query=new_query))


def parse_shuhaige_book_meta(html_text: str, base_url: str, soup: Optional[BeautifulSoup] = None) -> BookMeta:
    if soup is None:
        soup = BeautifulSoup(html_text, "lxml")
    title_node = soup.select_one("p.name strong")
    author_node = soup.select_one("p.author a")
    cover_node = soup.select_one("div.detail img")
    if not title_node:
        raise ParseError("Missing book title")
    title = title_node.get_text(strip=True)
    author = author_node.get_text(strip=True) if author_node else "Unknown"
    cover_url = None
    if cover_node and cover_node.get("src"):
        cover_url = urljoin(base_url, cover_node["src"])
    if not cover_url:
        meta_cover = soup.find("meta", {"property": "og:image"}) or soup.find("meta", {"name": "og:image"})
        if meta_cover and meta_cover.get("content"):
            cover_url = urljoin(base_url, meta_cover["content"])
    if not title:
        raise ParseError("Missing book title")
    if not author:
        author = "Unknown"
    return BookMeta(title=title, author=author, cover_url=cover_url)


def parse_shuhaige_index_pages(html_text: str, base_url: str, soup: Optional[BeautifulSoup] = None) -> List[str]:
    if soup is None:
        soup = BeautifulSoup(html_text, "lxml")
    pages: List[str] = []
    options = soup.select("div.pagelist select option[value]")
    for opt in options:
        pages.append(urljoin(base_url, opt["value"]))
    for anchor in soup.select("div.pagelist a[href]"):
        href = anchor.get("href", "").strip()
        if href:
            pages.append(urljoin(base_url, href))
    if pages:
        pages = list(dict.fromkeys(pages))
        if base_url not in pages:
            pages.insert(0, base_url)
        pages = sort_shuhaige_index_pages(pages)
        return pages
    return [base_url]


def sort_shuhaige_index_pages(pages: List[str]) -> List[str]:
    def page_num(url: str) -> Optional[int]:
        match = re.search(r"/\d+_(\d+)/", url)
        if match:
            return int(match.group(1))
        match = re.search(r"/\d+_(\d+)\.html", url)
        if match:
            return int(match.group(1))
        match = re.search(r"[?&]page=(\d+)", url)
        if match:
            return int(match.group(1))
        return None

    nums = [page_num(url) for url in pages]
    if any(num is None for num in nums):
        return pages
    return [url for _, url in sorted(zip(nums, pages), key=lambda pair: pair[0])]


def find_shuhaige_next_index_page_url(html_text: str, base_url: str) -> Optional[str]:
    soup = BeautifulSoup(html_text, "lxml")
    for anchor in soup.select("div.pagelist a[href]"):
        label = anchor.get_text(strip=True)
        if "下一" in label or "下页" in label:
            href = anchor.get("href", "").strip()
            if href:
                return urljoin(base_url, href)
    next_anchor = soup.select_one("a[rel='next'][href]")
    if next_anchor:
        return urljoin(base_url, next_anchor["href"])
    return None


def collect_shuhaige_index_pages(
    client: "HttpClient",
    toc_url: str,
    toc_html: str,
    soup: Optional[BeautifulSoup] = None,
    max_pages: int = MAX_SHUHAIGE_INDEX_PAGES,
) -> List[str]:
    """
    Collect all index pages for a book with robust error handling.
    Prevents infinite loops and preserves collected data on failures.
    """
    logger = client.logger
    pages = parse_shuhaige_index_pages(toc_html, toc_url, soup=soup)
    if len(pages) > 1:
        return pages

    next_url = find_shuhaige_next_index_page_url(toc_html, toc_url)
    if not next_url:
        return pages

    collected = [toc_url]
    seen = {toc_url}
    current_url = next_url
    consecutive_failures = 0
    MAX_CONSECUTIVE_FAILURES = 3

    for attempt in range(max_pages - 1):
        if not current_url or current_url in seen:
            break
        
        collected.append(current_url)
        seen.add(current_url)
        
        try:
            current_html = client.fetch_html(current_url)
            consecutive_failures = 0  # Reset on success
        except ScraperError as exc:
            consecutive_failures += 1
            logger.warning(f"Failed to fetch index page {current_url}: {exc}")
            if consecutive_failures >= MAX_CONSECUTIVE_FAILURES:
                logger.error(f"Too many consecutive failures ({MAX_CONSECUTIVE_FAILURES}), stopping pagination")
                break  # Preserve collected pages
            continue  # Skip this page, try next
        
        current_url = find_shuhaige_next_index_page_url(current_html, current_url)

    if len(collected) == 1:
        raise ParseError("Pagination detected but failed to advance. Check toc url or site structure.")
    
    # Changed from error to warning - preserve data
    if len(collected) >= max_pages and current_url:
        logger.warning(
            f"Pagination limit reached ({max_pages} pages), some chapters may be missing. "
            f"Consider increasing MAX_SHUHAIGE_INDEX_PAGES if needed."
        )
    
    logger.info(f"Collected {len(collected)} index pages")
    return collected


def parse_shuhaige_chapter_links(html_text: str, base_url: str) -> List[Tuple[str, str]]:
    soup = BeautifulSoup(html_text, "lxml")
    chapters: List[Tuple[str, str]] = []
    for anchor in soup.select("ul.read li a[href]"):
        title = anchor.get_text(strip=True)
        href = urljoin(base_url, anchor["href"])
        if title and href:
            chapters.append((title, href))
    return chapters


def parse_shuhaige_page_index(url: str, chapter_id: str) -> int:
    match = re.search(rf"/{re.escape(chapter_id)}_(\d+)\.html", url)
    if match:
        return int(match.group(1))
    return 1


def find_shuhaige_next_page_url(soup: BeautifulSoup, base_url: str, chapter_id: str, current_page: int) -> Optional[str]:
    candidates: List[Tuple[int, str]] = []
    for anchor in soup.select("div.pager a[href]"):
        href = anchor.get("href", "")
        match = re.search(rf"/{re.escape(chapter_id)}_(\d+)\.html", href)
        if not match:
            continue
        page_num = int(match.group(1))
        if page_num > current_page:
            candidates.append((page_num, href))
    if not candidates:
        return None
    candidates.sort(key=lambda item: item[0])
    return urljoin(base_url, candidates[0][1])


def parse_shuhaige_chapter_page(html_text: str, url: str) -> Tuple[str, str, List[str], Optional[str]]:
    soup = BeautifulSoup(html_text, "lxml")
    title_node = soup.select_one("h1.headline")
    content_node = soup.select_one("div.content")
    title = title_node.get_text(strip=True) if title_node else "Untitled"
    chapter_id = None
    body = soup.select_one("body")
    if body:
        chapter_id = body.get("chapter-id")
    if not chapter_id:
        # Try multiple patterns to extract chapter ID
        patterns = [
            r"/(\d+)\.html",           # /12345.html
            r"/chapter/(\d+)",          # /chapter/12345
            r"[?&]id=(\d+)",           # ?id=12345
            r"/(\d+)_\d+\.html",       # /12345_1.html
        ]
        for pattern in patterns:
            match = re.search(pattern, url)
            if match:
                chapter_id = match.group(1)
                break
        else:
            # Generate unique fallback ID using URL hash
            import hashlib
            chapter_id = f"fallback_{hashlib.md5(url.encode()).hexdigest()[:8]}"
            logger = logging.getLogger("scraper")
            logger.warning(f"Could not extract chapter ID from {url}, using fallback: {chapter_id}")
    paragraphs: List[str] = []
    if content_node:
        for para in content_node.find_all("p"):
            text = " ".join(para.stripped_strings)
            if text:
                paragraphs.append(text)
    current_page = parse_shuhaige_page_index(url, chapter_id) if chapter_id else 1
    next_page = find_shuhaige_next_page_url(soup, url, chapter_id, current_page) if chapter_id else None
    return chapter_id, title, paragraphs, next_page


def parse_ixdzs_meta(html_text: str, base_url: str, soup: Optional[BeautifulSoup] = None) -> Optional[BookMeta]:
    if soup is None:
        soup = BeautifulSoup(html_text, "lxml")

    def meta_value(prop: str) -> Optional[str]:
        node = soup.find("meta", {"property": prop})
        if not node:
            return None
        content = node.get("content", "").strip()
        return content or None

    title = meta_value("og:novel:book_name") or meta_value("og:title")
    author = meta_value("og:novel:author")
    cover_url = meta_value("og:image")
    if cover_url:
        cover_url = urljoin(base_url, cover_url)
    if not title:
        return None
    if not author:
        author = "Unknown"
    return BookMeta(title=title, author=author, cover_url=cover_url)


def parse_ixdzs_book_id(html_text: str, toc_url: str, soup: Optional[BeautifulSoup] = None) -> Optional[str]:
    if soup is None:
        soup = BeautifulSoup(html_text, "lxml")
    bid_node = soup.select_one("input#bid")
    if bid_node:
        value = bid_node.get("value", "").strip()
        if value:
            return value
    match = re.search(r"/read/(\d+)/", toc_url)
    if match:
        return match.group(1)
    return None


def parse_ixdzs_chapter_page(html_text: str) -> Tuple[str, List[str]]:
    soup = BeautifulSoup(html_text, "lxml")
    title_node = soup.select_one("h1.page-d-name")
    if not title_node:
        title_node = soup.select_one("article.page-content h3")
    if not title_node:
        title_node = soup.select_one("title")
    title = title_node.get_text(strip=True) if title_node else "Untitled"

    content_node = soup.select_one("article.page-content section")
    if not content_node:
        content_node = soup.select_one("article.page-content")

    paragraphs: List[str] = []
    if content_node:
        for para in content_node.find_all("p"):
            text = " ".join(para.stripped_strings)
            if text:
                paragraphs.append(text)

    if not paragraphs and content_node:
        text = content_node.get_text("\n", strip=True)
        paragraphs = [line for line in text.splitlines() if line]

    return title, paragraphs


def normalize_text(text: str) -> str:
    text = text.replace("\u00a0", " ").replace("\u3000", " ")
    text = re.sub(r"\s+", " ", text)
    return text.strip()


def filter_paragraphs(paragraphs: Iterable[str]) -> List[str]:
    cleaned: List[str] = []
    prev: Optional[str] = None
    for para in paragraphs:
        text = normalize_text(para)
        if not text:
            continue
        if any(pattern.search(text) for pattern in BOILERPLATE_PATTERNS):
            continue
        if text == prev:
            continue
        cleaned.append(text)
        prev = text
    return cleaned


def content_stats(paragraphs: Iterable[str]) -> Tuple[int, int]:
    para_list = list(paragraphs)
    char_count = sum(len(p) for p in para_list)
    return len(para_list), char_count


def is_content_valid(paragraphs: List[str], min_paragraphs: int, min_chars: int) -> bool:
    if not paragraphs:
        return False
    para_count, char_count = content_stats(paragraphs)
    if min_paragraphs <= 0 and min_chars <= 0:
        return True
    if min_paragraphs > 0 and min_chars > 0:
        return para_count >= min_paragraphs and char_count >= min_chars
    if min_paragraphs > 0:
        return para_count >= min_paragraphs
    return char_count >= min_chars


def process_chapter(
    title: str,
    paragraphs: List[str],
    converter: Optional[ZhConverter],
    min_paragraphs: int,
    min_chars: int,
    convert_cache_key: Optional[str],
) -> Tuple[str, List[str]]:
    if converter:
        title, paragraphs = converter.convert_if_needed(title, paragraphs, cache_key=convert_cache_key)
    paragraphs = filter_paragraphs(paragraphs)
    if not is_content_valid(paragraphs, min_paragraphs, min_chars):
        raise ContentError("Content too short after cleaning")
    return title, paragraphs


def fetch_chapter_with_retries(
    client: HttpClient,
    parser: BaseParser,
    chapter_url: str,
    retries: int,
    converter: Optional[ZhConverter],
    min_paragraphs: int,
    min_chars: int,
    convert_cache_key: Optional[str],
    use_mirrors: bool,
    logger: logging.Logger,
) -> Tuple[str, List[str]]:
    last_exc: Optional[Exception] = None
    mirror_urls = parser.mirror_urls(chapter_url, use_mirrors)
    for attempt in range(1, retries + 1):
        for url in mirror_urls:
            try:
                title, paragraphs = parser.fetch_chapter(client, url)
                return process_chapter(
                    title,
                    paragraphs,
                    converter,
                    min_paragraphs,
                    min_chars,
                    convert_cache_key,
                )
            except ScraperError as exc:
                last_exc = exc
                logger.debug("Chapter fetch failed (%s/%s) %s: %s", attempt, retries, url, exc)
                continue
        if attempt < retries:
            time.sleep(compute_backoff(client.backoff, attempt))
    if last_exc:
        raise ContentError(str(last_exc))
    raise ContentError(f"Empty content for {chapter_url}")


def render_paragraphs(paragraphs: Iterable[str]) -> str:
    lines = [f"<p>{html.escape(p)}</p>" for p in paragraphs if p.strip()]
    return "\n".join(lines)


def safe_filename(name: str) -> str:
    cleaned = re.sub(r'[\\/:*?"<>|]', "_", name)
    cleaned = "".join(ch if ch.isprintable() else "_" for ch in cleaned)
    cleaned = cleaned.strip()
    return cleaned or "book"


def build_epub(meta: BookMeta, chapters: List[Chapter], output_path: Path, identifier: str, cover_bytes: Optional[bytes]) -> None:
    book = epub.EpubBook()
    book.set_identifier(identifier)
    book.set_title(meta.title)
    book.set_language("zh")
    book.add_author(meta.author)

    style_text = """
    body { font-family: serif; line-height: 1.6; font-size: 1em; }
    p { text-indent: 2em; margin: 0 0 0.8em 0; }
    h1 { font-size: 1.3em; font-weight: bold; margin: 0 0 1em 0; }
    nav[epub\\:type~="toc"] { font-size: 0.9em; }
    nav[epub\\:type~="toc"] h1,
    nav[epub\\:type~="toc"] h2 { font-size: 1.1em; margin: 0 0 0.6em 0; }
    nav[epub\\:type~="toc"] ol { padding-left: 1em; }
    """.strip()
    style_item = epub.EpubItem(uid="style", file_name="style.css", media_type="text/css", content=style_text)
    book.add_item(style_item)

    if cover_bytes:
        book.set_cover("cover.jpg", cover_bytes)

    epub_chapters = []
    for chapter in chapters:
        content_html = render_paragraphs(chapter.paragraphs)
        epub_chapter = epub.EpubHtml(
            title=chapter.title,
            file_name=f"chapter_{chapter.index:04d}.xhtml",
            lang="zh",
        )
        epub_chapter.content = f"<h1>{html.escape(chapter.title)}</h1>\n{content_html}"
        epub_chapter.add_item(style_item)
        book.add_item(epub_chapter)
        epub_chapters.append(epub_chapter)

    book.toc = tuple(epub_chapters)
    book.spine = ["nav", *epub_chapters]
    book.add_item(epub.EpubNcx())
    nav = epub.EpubNav()
    nav.add_item(style_item)
    book.add_item(nav)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    epub.write_epub(str(output_path), book)


def slice_chapters(chapters: List[Tuple[str, str]], start: int, end: Optional[int], max_chapters: Optional[int]) -> List[Tuple[str, str]]:
    if start < 1:
        start = 1
    sliced = chapters[start - 1 : end]
    if max_chapters is not None:
        sliced = sliced[: max_chapters]
    return sliced


def dedupe_chapters(chapters: List[Tuple[str, str]]) -> List[Tuple[str, str]]:
    seen = set()
    unique: List[Tuple[str, str]] = []
    for title, url in chapters:
        if url in seen:
            continue
        seen.add(url)
        unique.append((title, url))
    return unique


def validate_args(parser: argparse.ArgumentParser, args: argparse.Namespace) -> None:
    if not args.toc_url:
        parser.error("--toc-url is required (or set toc_url in config)")
    if args.end is not None and args.start > args.end:
        parser.error("--start must be <= --end")
    if args.min_paragraphs < 0 or args.min_chars < 0:
        parser.error("--min-paragraphs and --min-chars must be >= 0")
    if args.workers < 1:
        parser.error("--workers must be >= 1")


def load_config(path: str) -> dict:
    config_path = Path(path)
    try:
        raw = config_path.read_text(encoding="utf-8")
    except OSError as exc:
        raise SystemExit(f"Failed to read config: {path}") from exc
    try:
        data = yaml.safe_load(raw)
    except yaml.YAMLError as exc:
        raise SystemExit(f"Invalid YAML in config: {path}") from exc
    if not data:
        return {}
    if not isinstance(data, dict):
        raise SystemExit("Config file must be a YAML mapping")
    return data


def coerce_config_value(action: argparse.Action, value: Any, key: str) -> Any:
    if isinstance(action.default, bool) or action.const in (True, False):
        if isinstance(value, bool):
            return value
        if isinstance(value, str):
            lowered = value.strip().lower()
            if lowered in {"true", "1", "yes", "y", "on"}:
                return True
            if lowered in {"false", "0", "no", "n", "off"}:
                return False
        raise SystemExit(f"Invalid boolean value for config key '{key}'")
    if action.type and value is not None and not isinstance(value, action.type):
        try:
            value = action.type(value)
        except (TypeError, ValueError) as exc:
            raise SystemExit(f"Invalid value for config key '{key}': {value}") from exc
    if action.choices and value not in action.choices:
        choices = ", ".join(str(choice) for choice in action.choices)
        raise SystemExit(f"Invalid value for config key '{key}': {value} (choices: {choices})")
    return value


def apply_config_defaults(parser: argparse.ArgumentParser, config_data: dict) -> None:
    if not config_data:
        return
    action_map = {action.dest: action for action in parser._actions}
    normalized: dict = {}
    for raw_key, raw_value in config_data.items():
        if not isinstance(raw_key, str):
            raise SystemExit("Config keys must be strings")
        key = raw_key.replace("-", "_")
        action = action_map.get(key)
        if not action:
            raise SystemExit(f"Unknown config key: {raw_key}")
        normalized[key] = coerce_config_value(action, raw_value, raw_key)
    parser.set_defaults(**normalized)


def configure_logging(level: str, log_file: Optional[str]) -> logging.Logger:
    logger = logging.getLogger("scraper")
    logger.setLevel(getattr(logging, level, logging.INFO))
    handler: logging.Handler
    if log_file:
        handler = logging.FileHandler(log_file, encoding="utf-8")
    else:
        handler = logging.StreamHandler()
    formatter = logging.Formatter("%(asctime)s %(levelname)s %(message)s")
    handler.setFormatter(formatter)
    logger.handlers = [handler]
    return logger


def main() -> None:
    parser = argparse.ArgumentParser(description="Download chapters from supported sites and build an EPUB.")
    parser.add_argument("--config", help="YAML config file path")
    parser.add_argument("--toc-url", default=None, help="TOC page url, e.g. https://ixdzs8.com/read/555296/")
    parser.add_argument("--out", default=None, help="Output EPUB path (default: <book title>.epub)")
    parser.add_argument("--delay", type=float, default=0.5, help="Delay between requests in seconds")
    parser.add_argument("--timeout", type=float, default=20.0, help="HTTP timeout in seconds")
    parser.add_argument("--retries", type=int, default=3, help="Retry count for network/challenge failures")
    parser.add_argument("--retry-backoff", type=float, default=0.8, help="Retry backoff in seconds")
    parser.add_argument("--min-paragraphs", type=int, default=2, help="Minimum paragraphs to accept a chapter")
    parser.add_argument("--min-chars", type=int, default=120, help="Minimum character count to accept a chapter")
    parser.add_argument("--use-mirrors", action="store_true", help="Use ixdzs mirrors when a chapter is empty")
    parser.add_argument("--convert-simplified", choices=["auto", "always", "never"], default="auto", help="Convert Traditional to Simplified")
    parser.add_argument("--cache-dir", default="data/cache", help="Cache directory for chapters")
    parser.add_argument("--no-cache", action="store_true", help="Disable chapter cache")
    parser.add_argument("--refresh-cache", action="store_true", help="Ignore cached chapters and refetch")
    parser.add_argument("--clear-cache", action="store_true", help="Clear old cache entries before download")
    parser.add_argument("--workers", type=int, default=1, help="Concurrent workers (default 1)")
    parser.add_argument("--progress", action="store_true", help="Show progress bar")
    parser.add_argument("--log-level", default="INFO", help="Log level: DEBUG, INFO, WARNING, ERROR")
    parser.add_argument("--log-file", default=None, help="Log output file path")
    parser.add_argument("--start", type=int, default=1, help="Start chapter index (1-based)")
    parser.add_argument("--end", type=int, default=None, help="End chapter index (inclusive)")
    parser.add_argument("--max-chapters", type=int, default=None, help="Limit number of chapters")
    parser.add_argument("--strict", action="store_true", help="Fail on missing/empty chapters")
    pre_args, _ = parser.parse_known_args()
    if pre_args.config:
        config_data = load_config(pre_args.config)
        apply_config_defaults(parser, config_data)

    args = parser.parse_args()

    validate_args(parser, args)
    logger = configure_logging(args.log_level.upper(), args.log_file)

    converter = None
    if args.convert_simplified != "never":
        converter = ZhConverter(args.convert_simplified)

    client = HttpClient(
        delay=args.delay,
        timeout=args.timeout,
        retries=args.retries,
        backoff=args.retry_backoff,
        logger=logger,
    )

    factory = SiteParserFactory()
    site_parser = factory.get_parser(args.toc_url)

    meta, all_chapter_links = site_parser.fetch_book(client, args.toc_url)

    cover_bytes = None
    if meta.cover_url:
        try:
            cover_bytes = client.fetch_bytes(meta.cover_url)
        except ScraperError:
            cover_bytes = None

    all_chapter_links = dedupe_chapters(all_chapter_links)
    selected_chapters = slice_chapters(all_chapter_links, args.start, args.end, args.max_chapters)

    identifier = urlparse(args.toc_url).netloc

    cache = None
    book_key = meta.title
    try:
        if not args.no_cache:
            cache_dir = Path(args.cache_dir)
            cache_dir.mkdir(parents=True, exist_ok=True)
            db_path = cache_dir / f"{safe_filename(book_key)}.sqlite3"
            legacy_dir = cache_dir if cache_dir.exists() else None
            cache = SQLiteCache(db_path, logger, legacy_dir)
        if args.clear_cache:
            if cache:
                deleted = cache.clear_old_entries()
                logger.info("Cleared %s cached chapters older than 30 days", deleted)
            else:
                logger.warning("--clear-cache ignored because cache is disabled")

        total = len(selected_chapters)
        skipped: List[str] = []
        results: List[Optional[Chapter]] = [None] * total
        cached_chapters: Dict[int, Tuple[str, List[str]]] = {}
        if cache and not args.refresh_cache:
            chapter_pairs = [
                (args.start + idx, url) for idx, (_, url) in enumerate(selected_chapters)
            ]
            cached_chapters = cache.get_batch(
                book_key,
                chapter_pairs,
                args.convert_simplified,
                args.min_paragraphs,
                args.min_chars,
            )

        def handle_skip(index: int, title_hint: str, url: str, exc: Exception) -> None:
            message = f"{index}\t{url}\t{title_hint}\t{exc}"
            skipped.append(message)
            logger.warning("Skip chapter %s: %s", index, exc)

        def worker(task_index: int, title_hint: str, url: str) -> Tuple[int, Optional[Chapter], Optional[Exception]]:
            chapter_index = args.start + task_index
            if cache and not args.refresh_cache:
                cached = cached_chapters.get(chapter_index)
                if cached:
                    title, paragraphs = cached
                    return task_index, Chapter(index=chapter_index, title=title or title_hint, url=url, paragraphs=paragraphs), None
            try:
                title, paragraphs = fetch_chapter_with_retries(
                    client,
                    site_parser,
                    url,
                    args.retries,
                    converter,
                    args.min_paragraphs,
                    args.min_chars,
                    book_key,
                    args.use_mirrors,
                    logger,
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
                    args.convert_simplified,
                    args.min_paragraphs,
                    args.min_chars,
                )
            return task_index, chapter, None

        use_progress = args.progress and tqdm is not None
        progress = tqdm(total=total, desc="Downloading", unit="ch") if use_progress else None

        if args.workers == 1:
            for task_index, (title_hint, url) in enumerate(selected_chapters):
                logger.info("Fetching %s/%s: %s", task_index + 1, total, url)
                _, chapter, error = worker(task_index, title_hint, url)
                if error:
                    if args.strict:
                        raise SystemExit(str(error))
                    handle_skip(args.start + task_index, title_hint, url, error)
                else:
                    results[task_index] = chapter
                if progress:
                    progress.update(1)
        else:
            with ThreadPoolExecutor(max_workers=args.workers) as executor:
                future_map = {
                    executor.submit(worker, task_index, title_hint, url): task_index
                    for task_index, (title_hint, url) in enumerate(selected_chapters)
                }
                for future in as_completed(future_map):
                    task_index, chapter, error = future.result()
                    title_hint, url = selected_chapters[task_index]
                    if error:
                        if args.strict:
                            raise SystemExit(str(error))
                        handle_skip(args.start + task_index, title_hint, url, error)
                    else:
                        results[task_index] = chapter
                    if progress:
                        progress.update(1)

        if progress:
            progress.close()

        chapters = [ch for ch in results if ch is not None]
        if not chapters:
            raise SystemExit("No chapters found. Check toc url.")

        if converter and converter.book_should_convert(book_key):
            if converter.has_trad_chars(meta.title):
                meta.title = converter.convert_text(meta.title)
            if converter.has_trad_chars(meta.author):
                meta.author = converter.convert_text(meta.author)
            for chapter in chapters:
                if converter.needs_conversion_sample(chapter.title, chapter.paragraphs):
                    chapter.title = converter.convert_text(chapter.title)
                    chapter.paragraphs = [converter.convert_text(p) for p in chapter.paragraphs]

        if args.out:
            output_path = Path(args.out)
        else:
            filename = f"{safe_filename(meta.title)}.epub"
            output_path = Path(filename)
        skipped_path = output_path.with_suffix(".skipped.txt")

        build_epub(meta, chapters, output_path, identifier, cover_bytes)
        if skipped:
            skipped_path.parent.mkdir(parents=True, exist_ok=True)
            skipped_path.write_text("\n".join(skipped), encoding="utf-8")
            logger.warning("Skipped chapters list: %s", skipped_path)
        logger.info("Saved EPUB to %s", output_path)
    finally:
        if cache:
            cache.close()


if __name__ == "__main__":
    main()
