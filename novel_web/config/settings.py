import os
from pathlib import Path
from typing import Any, Dict, Optional

import yaml
from pydantic import BaseModel, ConfigDict, Field


class Settings(BaseModel):
    app_name: str = "novel-web"
    host: str = "0.0.0.0"
    port: int = 8000
    log_level: str = "INFO"

    data_dir: Path = Path("data")
    output_dir: Path = Path("data/outputs")
    cache_dir: Path = Path("data/cache")
    db_path: Path = Path("data/novel.db")

    job_workers: int = 4
    chapter_workers: int = 4
    sse_heartbeat_seconds: int = 15

    request_timeout: float = 20.0
    request_delay: float = 0.5
    retries: int = 3
    retry_backoff: float = 0.8
    min_paragraphs: int = 2
    min_chars: int = 120
    convert_simplified: str = Field(default="auto", pattern="^(auto|always|never)$")
    use_mirrors: bool = False
    allowed_origins: list[str] = [
        "http://localhost:5173",
        "http://localhost:5174",
        "http://localhost:5175",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:5174",
        "http://127.0.0.1:5175",
    ]

    model_config = ConfigDict(extra="ignore")


def _load_yaml(path: Path) -> Dict[str, Any]:
    if not path.exists():
        return {}
    raw = path.read_text(encoding="utf-8")
    data = yaml.safe_load(raw)
    if not data:
        return {}
    if not isinstance(data, dict):
        raise ValueError("Config file must be a YAML mapping")
    return data


def load_settings(config_path: Optional[str] = None) -> Settings:
    if config_path is None:
        config_path = os.getenv("NOVEL_CONFIG", "config.yaml")
    yaml_data = _load_yaml(Path(config_path))
    env_data: Dict[str, Any] = {}
    for field in Settings.model_fields:
        env_key = f"NOVEL_{field.upper()}"
        if env_key in os.environ:
            raw_value = os.environ[env_key]
            if field == "allowed_origins":
                env_data[field] = [item.strip() for item in raw_value.split(",") if item.strip()]
            else:
                env_data[field] = raw_value
    merged = {**yaml_data, **env_data}
    return Settings(**merged)
