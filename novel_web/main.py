import uvicorn

from novel_web.config import load_settings


def main() -> None:
    settings = load_settings()
    uvicorn.run(
        "novel_web.api.app:app",
        host=settings.host,
        port=settings.port,
        log_level=settings.log_level.lower(),
    )


if __name__ == "__main__":
    main()
