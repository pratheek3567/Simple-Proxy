@echo off
rem Starts Simple Proxy on Windows. Needs Node.js 18 or newer (https://nodejs.org).
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get it from https://nodejs.org and run this again.
  pause
  exit /b 1
)
call npm install --omit=dev --no-audit --no-fund --loglevel=error
node server.js
pause
