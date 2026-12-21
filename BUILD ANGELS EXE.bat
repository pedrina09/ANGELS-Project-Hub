@echo off
setlocal
title ANGELS Project Hub - Windows Build
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js LTS first: https://nodejs.org/
  pause
  exit /b 1
)
echo Installing ANGELS build dependencies...
call npm install
if errorlevel 1 goto failed
echo.
echo Building the Windows installer...
call npm run dist
if errorlevel 1 goto failed
echo.
echo SUCCESS. Your installer is in the release folder.
echo Install it, launch ANGELS, then right-click its taskbar icon and choose Pin to taskbar.
pause
exit /b 0
:failed
echo.
echo Build failed. Read the error above.
pause
exit /b 1
