# Creates the backend virtual environment and installs its dependencies.
$ErrorActionPreference = "Stop"
$backend = Join-Path $PSScriptRoot "..\backend"
Push-Location $backend
try {
    if (-not (Test-Path ".venv")) { python -m venv .venv }
    & .\.venv\Scripts\python -m pip install --upgrade pip
    & .\.venv\Scripts\pip install -r requirements-dev.txt
} finally {
    Pop-Location
}
