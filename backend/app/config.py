"""Runtime configuration for the backend."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path


def _default_data_dir() -> Path:
    base = os.environ.get("APPDATA") or str(Path.home() / ".config")
    return Path(base) / "NossoPDF"


@dataclass
class Settings:
    data_dir: Path = field(default_factory=_default_data_dir)
    token: str | None = None
    static_dir: Path | None = None

    @property
    def workspace_dir(self) -> Path:
        return self.data_dir / "workspace"

    @property
    def db_path(self) -> Path:
        return self.data_dir / "nossopdf.db"

    def ensure_dirs(self) -> None:
        self.workspace_dir.mkdir(parents=True, exist_ok=True)


def settings_from_env() -> Settings:
    data_dir = os.environ.get("NOSSOPDF_DATA_DIR")
    static_dir = os.environ.get("NOSSOPDF_STATIC_DIR")
    return Settings(
        data_dir=Path(data_dir) if data_dir else _default_data_dir(),
        token=os.environ.get("NOSSOPDF_TOKEN") or None,
        static_dir=Path(static_dir) if static_dir else None,
    )
