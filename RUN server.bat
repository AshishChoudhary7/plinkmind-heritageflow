@echo off
rem Plinkmind Audience Flow: double-click to run every site on this computer.
rem First run: sets itself up (needs Python 3.10 or newer, and internet once to download packages).
rem Stop with "STOP server.bat", Ctrl+C here, or by closing this window.
setlocal
cd /d "%~dp0"
title Plinkmind Audience Flow
echo.
echo   Plinkmind Audience Flow
echo   =======================
echo.

rem ---- 1. Python: prefer 3.12 or 3.13 (the app's packages are tested there), then 3.11 / 3.10,
rem         then whatever "python" is, and only last the newest Python the "py" launcher knows
set "PY="
for %%v in (3.12 3.13 3.11 3.10) do if not defined PY py -%%v -c "import sys" >nul 2>&1 && set "PY=py -%%v"
if not defined PY python -c "import sys; sys.exit(0 if (3, 10) <= sys.version_info[:2] <= (3, 13) else 1)" >nul 2>&1 && set "PY=python"
if not defined PY py -3 -c "import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)" >nul 2>&1 && set "PY=py -3"
if not defined PY python -c "import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)" >nul 2>&1 && set "PY=python"
if not defined PY (
  echo   Python 3.10 or newer is needed ^(3.12 recommended^) and wasn't found.
  echo.
  echo   1. Download it from https://www.python.org/downloads/
  echo   2. In the installer, tick "Add python.exe to PATH", then Install.
  echo   3. Double-click this file again.
  echo.
  pause
  exit /b 1
)

rem ---- 2. First run: a private Python environment with the packages this app needs
if not exist ".venv\Scripts\python.exe" (
  echo   First run: setting up with %PY% ^(about a minute^)...
  %PY% -m venv .venv
  if errorlevel 1 (
    echo   Could not create the Python environment in this folder.
    pause
    exit /b 1
  )
)
.venv\Scripts\python.exe -c "import fastapi, uvicorn, segno, cryptography" >nul 2>&1
if errorlevel 1 (
  echo   Installing packages ^(needs internet this once^)...
  .venv\Scripts\python.exe -m pip install --disable-pip-version-check -q -r requirements.txt
  if errorlevel 1 (
    echo   Package install failed. Check the internet connection and run this file again.
    pause
    exit /b 1
  )
)

rem      The camera guide's picture matching. Without it everything else still works.
.venv\Scripts\python.exe -c "import cv2" >nul 2>&1
if errorlevel 1 (
  echo   Installing the camera guide's picture matching ^(needs internet this once^)...
  .venv\Scripts\python.exe -m pip install --disable-pip-version-check -q numpy opencv-python-headless
  if errorlevel 1 echo   That didn't work, so the camera guide will be limited. Everything else runs as usual.
)

rem ---- 3. Certificate for this computer's current addresses (https, so phone cameras and GPS work)
.venv\Scripts\python.exe tools\make_certs.py >nul
if errorlevel 1 (
  echo   Could not make the certificate.
  pause
  exit /b 1
)

echo   Starting. The browser opens the Sites page in a few seconds.
echo.
echo   - The browser warns that the certificate isn't trusted. That's expected:
echo     click "Advanced", then "Proceed" ^(once; it covers every site^).
echo   - Phones: join the same Wi-Fi, then open a site's Phones and QR page.
echo   - If Windows asks about the firewall, allow "Private networks" so phones can connect.
echo.
start "" /b cmd /c "ping -n 6 127.0.0.1 >nul & start https://localhost:8080/"
.venv\Scripts\python.exe tools\run_all_sites.py
echo.
echo   Server stopped.
pause
