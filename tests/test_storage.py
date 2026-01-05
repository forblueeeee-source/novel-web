import pytest

from novel_web.storage import SQLiteStore


def test_store_job_roundtrip(tmp_path) -> None:
    db_path = tmp_path / "novel.db"
    store = SQLiteStore(db_path)
    store.create_job("job-1", "https://example.com/toc", {"delay": 0.5})
    job = store.get_job("job-1")
    assert job is not None
    assert job.toc_url == "https://example.com/toc"
    assert job.config["delay"] == 0.5

    event_id = store.add_job_event("job-1", "progress", {"completed": 1, "total": 2})
    events = store.list_job_events("job-1")
    assert events
    assert events[0].id == event_id


def test_update_job_rejects_invalid_fields(tmp_path) -> None:
    db_path = tmp_path / "novel.db"
    store = SQLiteStore(db_path)
    store.create_job("job-1", "https://example.com/toc", {})
    with pytest.raises(ValueError, match="Invalid fields"):
        store.update_job("job-1", malicious="value")
