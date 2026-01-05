import pytest

from novel_web.api.utils import validate_remote_url


def test_validate_remote_url_rejects_localhost() -> None:
    with pytest.raises(ValueError, match="Localhost"):
        validate_remote_url("http://localhost/resource")


def test_validate_remote_url_rejects_private_ip() -> None:
    with pytest.raises(ValueError, match="Private"):
        validate_remote_url("http://127.0.0.1/resource")


def test_validate_remote_url_rejects_invalid_scheme() -> None:
    with pytest.raises(ValueError, match="http/https"):
        validate_remote_url("ftp://example.com/resource")


def test_validate_remote_url_allows_public_ip() -> None:
    assert validate_remote_url("https://1.1.1.1/resource") == "https://1.1.1.1/resource"
