@echo off
rem Sends the latest committed version of this folder to the online test server (Proxmox container) and restarts it.
rem First-time setup: see deploy\README.md
cd /d "%~dp0"
git remote get-url online >nul 2>&1
if errorlevel 1 (
  echo No online server is set up yet. See deploy\README.md
  ping -n 6 127.0.0.1 >nul
  exit /b 1
)
for /f %%i in ('git status --porcelain') do (
  echo Note: you have changes that aren't committed yet. Only committed changes are sent.
  goto push
)
:push
echo Sending to the online server...
git push online HEAD:refs/heads/live --force
if errorlevel 1 (
  echo.
  echo The push failed. Is the container running, and can this PC reach it?
) else (
  echo.
  echo Done. Open https://ric.tail0687a3.ts.net/
)
ping -n 8 127.0.0.1 >nul
