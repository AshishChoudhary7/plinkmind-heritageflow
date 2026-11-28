@echo off
rem Stops the Audience Flow sites started by "START server.bat" (ports 8080-8083).
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$c = Get-NetTCPConnection -LocalPort 8080,8081,8082,8083 -State Listen -ErrorAction SilentlyContinue;" ^
  "if (-not $c) { 'Nothing was running on ports 8080-8083.'; exit }" ^
  "$c | Select-Object -ExpandProperty OwningProcess -Unique | ForEach-Object { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue };" ^
  "'Stopped the sites on ports ' + (($c.LocalPort | Sort-Object -Unique) -join ', ') + '.'"
ping -n 4 127.0.0.1 >nul
