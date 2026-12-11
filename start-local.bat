@echo off
cd /d "%~dp0"
where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [Loi] May chua cai Node.js. Vui long tai Node.js LTS tai https://nodejs.org/
  pause
  exit /b 1
)
node scripts/run-local.mjs
if %errorlevel% neq 0 (
  echo.
  echo [Loi] Khong the khoi chay du an. Kiem tra thong bao phia tren.
  pause
  exit /b %errorlevel%
)

