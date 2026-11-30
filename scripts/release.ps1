# Publishes a new version: updates the version number, commits, creates the tag
# and pushes. GitHub Actions then builds the installer and every installed
# NossoPDF updates itself.
#   Usage:  npm run release -- 0.2.0
param([Parameter(Mandatory = $true)][string]$Version)
$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..")

if ($Version -notmatch '^\d+\.\d+\.\d+$') { throw "Use o formato 1.2.3 (recebido: $Version)" }

Push-Location $root
try {
    if (git status --porcelain) { throw "Há alterações sem commit. Faça o commit antes de publicar." }
    $tag = "v$Version"
    if (git tag --list $tag) { throw "A versão $Version já existe." }

    npm --prefix desktop version $Version --no-git-tag-version | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Não foi possível alterar a versão" }
    git add desktop/package.json desktop/package-lock.json
    git commit -m "chore: versão $Version"
    git tag $tag
    git push
    git push origin $tag
    if ($LASTEXITCODE -ne 0) { throw "Falha ao enviar para o GitHub" }
    Write-Host "`nVersão $Version enviada. Acompanhe o build na aba Actions do GitHub." -ForegroundColor Green
} finally {
    Pop-Location
}
