import fnmatch
from typing import Optional
from urllib.parse import urlparse

from shuhaige_epub import BaseParser, ParseError, SiteParserFactory

from novel_web.rules import RuleBasedParser, SiteRule
from novel_web.storage import SQLiteStore


class EngineRegistry:
    def __init__(self, store: SQLiteStore) -> None:
        self.store = store
        self.factory = SiteParserFactory()

    def get_parser(self, toc_url: str) -> BaseParser:
        try:
            return self.factory.get_parser(toc_url)
        except SystemExit as exc:
            raise ParseError(str(exc)) from exc
        host = urlparse(toc_url).netloc.lower()
        rule = self._match_rule(host)
        if not rule:
            raise ParseError(f"Unsupported site: {host}")
        return RuleBasedParser(rule)

    def _match_rule(self, host: str) -> Optional[SiteRule]:
        for record in self.store.list_site_rules():
            pattern = record.host_pattern.lower()
            if host == pattern or host.endswith(f".{pattern}"):
                return SiteRule(**record.rule, id=record.id, name=record.name, host_pattern=record.host_pattern)
            if fnmatch.fnmatch(host, pattern):
                return SiteRule(**record.rule, id=record.id, name=record.name, host_pattern=record.host_pattern)
        return None
