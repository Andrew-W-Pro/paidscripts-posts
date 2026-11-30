@echo off
rem Adds Paidscripts Posts to the Start menu and the right-click entries: "Create Paidscripts post" on videos, "Create Paidscripts batch post" on videos and funscripts.
rem Add -Desktop after the .ps1 path below for a Desktop shortcut too.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\install.ps1" %*
echo.
pause
