@echo off
rem Starts Simple Proxy on Windows. Needs Node.js 18 or newer (https://nodejs.org).
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get it from https://nodejs.org and run this again.
  pause
  exit /b 1
)
if not exist node_modules call npm install --omit=dev
node server.js
pause
