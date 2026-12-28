@echo off
rem Same as "RUN server.bat", plus the demo controls: in a control room press D for the crowd simulator and "Reset day".
rem Not for a real site: anyone who can open the control room could fake a crowd or wipe the day's data.
set "HF_DEMO=1"
call "%~dp0RUN server.bat"
