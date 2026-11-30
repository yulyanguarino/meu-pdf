# Builds the Windows installer: release\NossoPDF-Setup-<version>.exe
#   1. tests  2. frontend (Vite)  3. backend (PyInstaller)  4. installer (electron-builder)
param([switch]$SkipTests)
$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..")

function Step($name, [scriptblock]$action) {
    Write-Host "`n==> $name" -ForegroundColor Cyan
    & $action
    if ($LASTEXITCODE -ne 0) { throw "Falhou: $name (código $LASTEXITCODE)" }
}

Push-Location $root
try {
    if (-not $SkipTests) {
        Step "Testes do backend" {
            Push-Location backend
            try { & .\.venv\Scripts\python -m pytest -q }
            finally { Pop-Location }
        }
        Step "Testes do frontend" { npm --prefix frontend test }
    }
    Step "Build do frontend" { npm --prefix frontend run build }
    Step "Build do backend" {
        Push-Location backend
        try { & .\.venv\Scripts\pyinstaller nossopdf-backend.spec --noconfirm --log-level WARN }
        finally { Pop-Location }
    }
    Step "Instalador" { npm --prefix desktop run dist }
    $setup = Get-ChildItem release\*.exe | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    Write-Host "`nPronto: $($setup.FullName)" -ForegroundColor Green
} finally {
    Pop-Location
}
