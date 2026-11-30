$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting VoiceForge Local AI Voice Bot Platform..." -ForegroundColor Cyan

$BackendPython = Join-Path $Root "backend\.venv\Scripts\python.exe"
if (-not (Test-Path $BackendPython)) {
    Write-Host "Creating Python virtual environment and installing backend packages..." -ForegroundColor Yellow
    python -m venv (Join-Path $Root "backend\.venv")
    & $BackendPython -m pip install -r (Join-Path $Root "backend\requirements.txt")
}

if (-not (Test-Path (Join-Path $Root "frontend\node_modules"))) {
    Write-Host "Installing frontend packages..." -ForegroundColor Yellow
    Push-Location (Join-Path $Root "frontend")
    npm install
    Pop-Location
}

Write-Host "Launching FastAPI backend on http://127.0.0.1:8000 ..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root\backend'; & '$BackendPython' -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload"

Write-Host "Launching React Studio UI on http://127.0.0.1:5173 ..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$Root\frontend'; npm run dev"

Write-Host ""
Write-Host "Open http://127.0.0.1:5173 in Chrome or Edge to use your AI Voice Bot Platform!" -ForegroundColor Cyan
