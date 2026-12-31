@echo off
rem Starts the page renderer on this computer. Needs Node.js 18 or newer and Python 3.10 or newer.
title Simple Proxy: page renderer
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get it from https://nodejs.org and run this again.
  pause
  exit /b 1
)
node tools\start-renderer.js
echo.
pause
