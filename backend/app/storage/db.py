"""SQLite persistence for user assets: signatures, stamps and recent files."""

from __future__ import annotations

import sqlite3
import threading
from datetime import UTC, datetime
from pathlib import Path

from app.models.schemas import RecentFile, Signature, SignatureIn, Stamp, StampIn

_SCHEMA = """
CREATE TABLE IF NOT EXISTS signatures (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    data_url TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS stamps (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    text TEXT NOT NULL,
    r REAL NOT NULL, g REAL NOT NULL, b REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS recent_files (
    path TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    opened_at TEXT NOT NULL
);
"""

DEFAULT_STAMPS = [
    ("APROVADO", (0.09, 0.55, 0.27)),
    ("REPROVADO", (0.8, 0.1, 0.1)),
    ("CONFIDENCIAL", (0.8, 0.1, 0.1)),
    ("RECEBIDO", (0.15, 0.35, 0.8)),
    ("PAGO", (0.09, 0.55, 0.27)),
]

MAX_RECENTS = 15


def _now() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds")


class Database:
    def __init__(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        self._conn = sqlite3.connect(path, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._lock = threading.Lock()
        with self._lock, self._conn:
            self._conn.executescript(_SCHEMA)
            if self._conn.execute("SELECT COUNT(*) FROM stamps").fetchone()[0] == 0:
                self._conn.executemany(
                    "INSERT INTO stamps (text, r, g, b) VALUES (?, ?, ?, ?)",
                    [(t, *c) for t, c in DEFAULT_STAMPS],
                )

    def close(self) -> None:
        self._conn.close()

    # signatures
    def list_signatures(self) -> list[Signature]:
        with self._lock:
            rows = self._conn.execute("SELECT * FROM signatures ORDER BY id DESC").fetchall()
        return [Signature(**dict(r)) for r in rows]

    def add_signature(self, sig: SignatureIn) -> Signature:
        created = _now()
        with self._lock, self._conn:
            cur = self._conn.execute(
                "INSERT INTO signatures (name, data_url, created_at) VALUES (?, ?, ?)",
                (sig.name, sig.data_url, created),
            )
        return Signature(id=cur.lastrowid, created_at=created, **sig.model_dump())

    def delete_signature(self, sig_id: int) -> bool:
        with self._lock, self._conn:
            cur = self._conn.execute("DELETE FROM signatures WHERE id = ?", (sig_id,))
        return cur.rowcount > 0

    # stamps
    def list_stamps(self) -> list[Stamp]:
        with self._lock:
            rows = self._conn.execute("SELECT * FROM stamps ORDER BY id").fetchall()
        return [Stamp(id=r["id"], text=r["text"], color=(r["r"], r["g"], r["b"])) for r in rows]

    def add_stamp(self, stamp: StampIn) -> Stamp:
        with self._lock, self._conn:
            cur = self._conn.execute(
                "INSERT INTO stamps (text, r, g, b) VALUES (?, ?, ?, ?)",
                (stamp.text, *stamp.color),
            )
        return Stamp(id=cur.lastrowid, **stamp.model_dump())

    def delete_stamp(self, stamp_id: int) -> bool:
        with self._lock, self._conn:
            cur = self._conn.execute("DELETE FROM stamps WHERE id = ?", (stamp_id,))
        return cur.rowcount > 0

    # recent files
    def list_recents(self) -> list[RecentFile]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM recent_files ORDER BY opened_at DESC LIMIT ?", (MAX_RECENTS,)
            ).fetchall()
        return [RecentFile(**dict(r)) for r in rows]

    def touch_recent(self, path: str, name: str) -> None:
        with self._lock, self._conn:
            self._conn.execute(
                "INSERT INTO recent_files (path, name, opened_at) VALUES (?, ?, ?) "
                "ON CONFLICT(path) DO UPDATE SET opened_at = excluded.opened_at, name = excluded.name",
                (path, name, _now()),
            )
            self._conn.execute(
                "DELETE FROM recent_files WHERE path NOT IN "
                "(SELECT path FROM recent_files ORDER BY opened_at DESC LIMIT ?)",
                (MAX_RECENTS,),
            )

    def remove_recent(self, path: str) -> None:
        with self._lock, self._conn:
            self._conn.execute("DELETE FROM recent_files WHERE path = ?", (path,))
