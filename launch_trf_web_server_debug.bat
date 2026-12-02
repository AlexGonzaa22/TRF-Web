@echo off
setlocal
cd /d "%~dp0"
"%~dp0backend\.venv\Scripts\python.exe" "%~dp0backend\main.py" --debug-io --telnet-user a --telnet-pass a
endlocal
