@echo off
rem Removes Paidscripts Posts shortcuts and the right-click entries (your logins and settings stay).
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\install.ps1" -Uninstall
echo.
pause
