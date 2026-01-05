import pytest

from shuhaige_epub import ParseError, ShuhaigeParser


class DummyClient:
    def fetch_html(self, url: str) -> str:
        return "<html></html>"


def test_shuhaige_parser_missing_meta_raises() -> None:
    parser = ShuhaigeParser()
    with pytest.raises(ParseError):
        parser.fetch_book(DummyClient(), "https://example.com/book")
