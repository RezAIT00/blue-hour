@echo off
rem Double-click to play BLUE HOUR on this PC. The same as: npm run play
title BLUE HOUR
cd /d "%~dp0"
where node >nul 2>nul || (
  echo BLUE HOUR needs Node.js, version 22 or newer: https://nodejs.org
  echo Install it, then double-click this file again.
  pause
  exit /b 1
)
if not exist node_modules (
  echo First start: fetching what the build needs ...
  call npm ci --no-audit --no-fund || (pause & exit /b 1)
)
node src\core\tools\play.mjs --open %*
if errorlevel 1 (
  echo.
  echo The game could not start. The lines above say why.
  pause
)
