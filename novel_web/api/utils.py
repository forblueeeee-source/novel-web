import ipaddress
import socket
from typing import Optional
from urllib.parse import urlparse

from shuhaige_epub import BaseParser, HttpClient, dedupe_chapters

from novel_web.api.models import TocChapter, TocParseResponse


def parse_toc_with_parser(
    parser: BaseParser,
    toc_url: str,
    client: HttpClient,
    max_chapters: Optional[int] = None,
) -> TocParseResponse:
    meta, chapters = parser.fetch_book(client, toc_url)
    chapters = dedupe_chapters(chapters)
    total = len(chapters)
    if max_chapters is not None:
        chapters = chapters[:max_chapters]
    payload_chapters = [
        TocChapter(index=index + 1, title=title, url=url) for index, (title, url) in enumerate(chapters)
    ]
    return TocParseResponse(
        parser=parser.name,
        title=meta.title,
        author=meta.author,
        cover_url=meta.cover_url,
        total=total,
        chapters=payload_chapters,
    )


def validate_remote_url(raw_url: str) -> str:
    parsed = urlparse(raw_url)
    if parsed.scheme not in {"http", "https"}:
        raise ValueError("Only http/https URLs are allowed")
    if not parsed.netloc:
        raise ValueError("URL host is required")
    if parsed.username or parsed.password:
        raise ValueError("URL credentials are not allowed")
    host = parsed.hostname
    if not host:
        raise ValueError("URL host is invalid")
    if host in {"localhost", "localhost."} or host.endswith(".localhost"):
        raise ValueError("Localhost is not allowed")
    _ensure_public_host(host)
    return raw_url


def _ensure_public_host(host: str) -> None:
    try:
        ip = ipaddress.ip_address(host)
    except ValueError:
        _ensure_public_dns(host)
        return
    _ensure_public_ip(ip)


def _ensure_public_dns(host: str) -> None:
    try:
        infos = socket.getaddrinfo(host, None)
    except socket.gaierror as exc:
        raise ValueError("URL host could not be resolved") from exc
    ip_values = {info[4][0] for info in infos}
    for ip_value in ip_values:
        _ensure_public_ip(ipaddress.ip_address(ip_value))


def _ensure_public_ip(ip: ipaddress._BaseAddress) -> None:
    if (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_reserved
        or ip.is_multicast
        or ip.is_unspecified
    ):
        raise ValueError("Private or local network addresses are not allowed")
