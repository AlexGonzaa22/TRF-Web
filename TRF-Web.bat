@echo off
rem Terminal RF: abre el lanzador con icono en la bandeja (junto al reloj).
start "" powershell -NoProfile -STA -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0launcher\trf-tray.ps1"
