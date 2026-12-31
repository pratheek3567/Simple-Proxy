@echo off
rem Builds everything in one go: Simple Proxy, its smaller copy, the joke page and the Stunt Cars 3 page.
rem Double-click it, or run it in a terminal. It stops at the first step that fails.
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%~dp0"

rem ---------------------------------------------------------------- your folders
rem Where the pages go. Change these if your folders are somewhere else.
if not defined JOKE_OUT set "JOKE_OUT=%~dp0..\Totally Legit Proxy.html"
rem The folder with the Madalin-Cars repo, and the name of the Stunt Cars 3 page in it.
if not defined MSC_DIR set "MSC_DIR=%~dp0..\Madalin-Cars"
if not defined MSC_FILE set "MSC_FILE=Madalin Stunt Cars (USE THIS VERSION).html"
rem --------------------------------------------------------------------------------

set "STEP=Looking for Node.js"
set "WHY=Node.js 18 or newer is needed: https://nodejs.org"
where node >nul 2>nul || goto fail
where npm >nul 2>nul || goto fail

rem No Madalin-Cars folder on this computer: the page goes in "build" here, and git leaves that alone.
set "MSC_FOUND=1"
if exist "%MSC_DIR%\" goto ask
set "MSC_FOUND="
set "MSC_DIR=%~dp0build"
if not exist "%MSC_DIR%\" mkdir "%MSC_DIR%"

:ask
echo.
choice /c YN /n /m "Change the password first? [Y/N] "
if errorlevel 3 goto noanswer
if errorlevel 2 goto build
if errorlevel 1 goto password
:noanswer
set "STEP=Asking about the password"
set "WHY=There was no answer."
goto fail

:password
set "STEP=Changing the password"
set "WHY=See the message above. The old password is still the one in the file."
echo.
node tools\set-password.js || goto fail
echo.
echo Remember: PROXY_PASSWORD on your server has to be the same new password.

:build
set "STEP=1 of 4: Simple Proxy (index.html and dist)"
set "WHY=See the message above. The other pages were not made."
echo.
echo [%STEP%]
call npm run build
if errorlevel 1 goto fail
if not exist "index.html" goto fail

set "STEP=2 of 4: the smaller copy (dist\Simple-Proxy-gz.html)"
set "WHY=See the message above. The joke page and the Stunt Cars 3 page were not made."
echo.
echo [%STEP%]
node tools\make-alts.js
if errorlevel 1 goto fail
if not exist "dist\Simple-Proxy-gz.html" goto fail

set "STEP=3 of 4: the joke page"
set "WHY=See the message above. The Stunt Cars 3 page was not made."
echo.
echo [%STEP%]
node tools\make-joke-page.js . "%JOKE_OUT%"
if errorlevel 1 goto fail
if not exist "%JOKE_OUT%" goto fail

set "STEP=4 of 4: the Stunt Cars 3 page"
set "WHY=See the message above."
echo.
echo [%STEP%]
node tools\make-game-page.js . "%MSC_DIR%\%MSC_FILE%" "" msc3
if errorlevel 1 goto fail
if not exist "%MSC_DIR%\%MSC_FILE%" goto fail

echo.
echo ------------------------------------------------------------
echo Everything is built:
echo   Simple Proxy:   "%~dp0index.html"
echo   Smaller copy:   "%~dp0dist\Simple-Proxy-gz.html"
echo   Joke page:      "%JOKE_OUT%"
echo   Stunt Cars 3:   "%MSC_DIR%\%MSC_FILE%"
if not defined MSC_FOUND echo   There is no Madalin-Cars folder next to this one, so copy that page to the repo yourself.
echo Nothing is on GitHub yet: commit and push to publish it.
echo ------------------------------------------------------------
if not defined NO_PAUSE pause
exit /b 0

:fail
echo.
echo ************************************************************
echo STOPPED. This step failed:
echo   %STEP%
echo   %WHY%
echo ************************************************************
if not defined NO_PAUSE pause
exit /b 1
