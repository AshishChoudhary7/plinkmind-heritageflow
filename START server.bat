@echo off
rem Starts every site (Heritage Fort 8080, Campus Live 8081, Jaigarh 8082, Chittorgarh 8083) over https.
rem The crowd simulator stays idle: start it from a control room (press D, then "Start simulation").
rem Stop with "STOP server.bat", Ctrl+C here, or by closing this window.
cd /d "%~dp0"
title Audience Flow - live (https)
if not exist ".venv\Scripts\python.exe" (
  echo The Python environment is missing. In this folder run:
  echo    py -3.12 -m venv .venv
  echo    .venv\Scripts\python.exe -m pip install -r requirements.txt pillow
  pause
  exit /b 1
)
echo Making the https certificate for this laptop's current addresses...
.venv\Scripts\python.exe tools\make_certs.py >nul
if errorlevel 1 (
  echo Could not make the certificate.
  pause
  exit /b 1
)
echo.
echo   Browsers will warn that the certificate isn't trusted. That's expected:
echo   click "Advanced" then "Proceed" once per site address (each port counts separately).
echo.
start "" /b cmd /c "ping -n 5 127.0.0.1 >nul & start https://localhost:8080/"
.venv\Scripts\python.exe tools\run_all_sites.py
echo.
echo Server stopped.
pause
