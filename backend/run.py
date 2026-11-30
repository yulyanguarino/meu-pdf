"""Entry point used in development and by the packaged executable."""

from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

import uvicorn


def main() -> None:
    parser = argparse.ArgumentParser(description="NossoPDF backend")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--token", default=None, help="Required header value for API calls")
    parser.add_argument("--static-dir", default=None, help="Serve the built frontend from here")
    parser.add_argument("--data-dir", default=None)
    parser.add_argument("--reload", action="store_true")
    args = parser.parse_args()

    # Settings are read from the environment so uvicorn's reloader sees them too.
    if args.token:
        os.environ["NOSSOPDF_TOKEN"] = args.token
    if args.static_dir:
        os.environ["NOSSOPDF_STATIC_DIR"] = str(Path(args.static_dir).resolve())
    if args.data_dir:
        os.environ["NOSSOPDF_DATA_DIR"] = str(Path(args.data_dir).resolve())

    if args.reload:
        uvicorn.run("app.main:create_app", factory=True, host=args.host, port=args.port, reload=True)
        return

    from app.main import create_app

    # PyInstaller windowed builds have no stdout; uvicorn's logging needs one.
    if sys.stdout is None:
        sys.stdout = open(os.devnull, "w")  # noqa: SIM115
    if sys.stderr is None:
        sys.stderr = open(os.devnull, "w")  # noqa: SIM115

    uvicorn.run(create_app(), host=args.host, port=args.port, log_level="warning")


if __name__ == "__main__":
    main()
