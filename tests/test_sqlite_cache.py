from pathlib import Path

from shuhaige_epub import SQLiteCache


class DummyLogger:
    def debug(self, *args, **kwargs):
        return None

    def info(self, *args, **kwargs):
        return None

    def warning(self, *args, **kwargs):
        return None

    def error(self, *args, **kwargs):
        return None


def test_sqlite_cache_batch(tmp_path: Path) -> None:
    db_path = tmp_path / "cache.sqlite3"
    cache = SQLiteCache(db_path, DummyLogger(), legacy_dir=None)
    cache.set("book", 1, "https://example.com/1", "t1", ["p1"], "auto", 1, 1)
    cache.set("book", 2, "https://example.com/2", "t2", ["p2"], "auto", 1, 1)
    result = cache.get_batch(
        "book",
        [(1, "https://example.com/1"), (2, "https://example.com/2")],
        "auto",
        1,
        1,
    )
    assert result[1][0] == "t1"
    assert result[2][0] == "t2"
    cache.close()
