@echo off
rem Terminal RF - instalacion en dos clics: prepara Python y crea el acceso directo.
setlocal
cd /d "%~dp0"
echo.
echo  Instalando Terminal RF...
echo.
"backend\.venv\Scripts\python.exe" -c "import sys" >/dev/null 2>nul
if errorlevel 1 (
  echo  Creando entorno de Python...
  where py >/dev/null 2>nul
  if errorlevel 1 ( python -m venv --clear backend\.venv ) else ( py -3 -m venv --clear backend\.venv )
)
if not exist "backend\.venv\Scripts\python.exe" goto :nopython
echo  Instalando dependencias...
"backend\.venv\Scripts\python.exe" -m pip install --disable-pip-version-check -q -r backend\requirements.txt
if errorlevel 1 goto :error
"backend\.venv\Scripts\python.exe" -c "import fastapi, uvicorn, pyte"
if errorlevel 1 goto :error
powershell -NoProfile -ExecutionPolicy Bypass -File "launcher\trf-tray.ps1" -InstallShortcut
echo.
echo  Listo. Usa el icono "Terminal RF" del escritorio.
echo  Se abre ahora el lanzador; la primera vez pide la configuracion.
start "" "%~dp0TRF-Web.bat"
timeout /t 5 >nul
exit /b 0
:nopython
echo  No se encontro Python 3. Instalalo desde https://www.python.org (marca "Add to PATH") y repite.
pause
exit /b 1
:error
echo  Fallo la instalacion de dependencias. Revisa la conexion a Internet y repite.
pause
exit /b 1
