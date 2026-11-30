@echo off
title Paidscripts Posts
cd /d "%~dp0"
where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get the LTS version from https://nodejs.org and run this again.
  pause
  exit /b 1
)
if not exist "node_modules\electron" (
  echo First run: downloading Electron and ffmpeg. This takes a minute...
  call npm install --no-audit --no-fund
)
call npm start
