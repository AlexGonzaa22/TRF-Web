@echo off
setlocal
cd /d "%~dp0"
"%~dp0backend\.venv\Scripts\python.exe" "%~dp0backend\main.py" -H prg20
endlocal
