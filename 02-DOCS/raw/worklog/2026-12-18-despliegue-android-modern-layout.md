---
type: worklog
title: Despliegue Linux, campo prellenado, app Android WebView y filas de plantilla en /modern
description: Sesión 2026-12-18/24 — instalador Linux, fix del valor prellenado (/modern y Velocity), enlaces modern↔modern2, no-cache, manifest fullscreen, app Android con ESC y cambio de URL, y layout de una fila de plantilla por línea en /modern.
timestamp: 2026-12-24T00:00:00Z
topic: trf-web
status: compiled
sources: []
---

## What we did
- `install-linux.sh`: instala venv, `/etc/trf-web.env` (600, token aleatorio), unidad systemd `trf-web`, abre puerto y comprueba `/api/info`. `.gitattributes` fuerza LF en `*.sh`.
- Campo prellenado: el host conserva su copia del campo y añade lo tecleado. `/modern` (`WebTRFParser.submitMessage`) y Velocity (`velocity-shim.js` Field Enter) envían ENTER si no cambió, o solo lo añadido. Validado en host real.
- Menú lateral: `/modern` → «Probar Modern 2», `/modern2` → «Volver a Modern» (conservan `location.search`).
- `backend/main.py`: middleware `Cache-Control: no-cache` (los navegadores revalidan; adiós HTML viejo en caché).
- `manifest.json` `display: fullscreen`; sin auto-requestFullscreen dentro de `display-mode: fullscreen` (la API fullscreen se come ESC). Por http en LAN no aplica: la solución real fue un navegador kiosko y luego la app Android.
- App Android (`android/`): WebView Kotlin sin AndroidX, URL en preferencias, barras del sistema ocultas (modo inmersivo), Atrás/ESC corto = ESC al host al soltar, mantener ≥800 ms = diálogo de URL. CI `.github/workflows/android.yml` compila el APK (firma debug si no hay secretos). Spec aprobada `sdd/specs/android-webview-app.md`.
- `/modern` layout: una fila de plantilla = una línea web; etiqueta a la izquierda, campo a la derecha; ancho de campo según columnas del host. Validado en host real 2026-12-24.
- Un cambio en `modern2` se revirtió (9687028): `modern2` es de otra sesión (qwen4).

## Why
- El bug "Pedido no existe" venía de reenviar `000050` sobre un campo ya prellenado (host leía `000050000050`).
- ESC es la tecla "volver" del host; el navegador la usaba para salir de pantalla completa.
- El usuario quiere ver el formulario como en el terminal: misma fila, tamaños relativos visibles.

## Files touched
- `install-linux.sh`, `README.md`, `.gitattributes`
- `frontend/modern/web_trf_parser.js`, `frontend/modern/modern.js`, `frontend/modern/modern.css`, `frontend/modern/modern.html`
- `frontend/velocity-shim.js`, `frontend/manifest.json`, `backend/main.py`
- `android/**`, `.github/workflows/android.yml`, `tests/android_esc.js`, `tests/parser_selftest.js`
- FTD: `linux-installer`, `modern-prefilled-field`, `modern-row-layout`; spec `android-webview-app`

## Outcome
- Host real OK: prellenado (/modern y Velocity), layout de filas en /modern, barra Android oculta en Zebra.
- Pendiente: confirmar en Zebra ESC corto/mantenido; probar `install-linux.sh` en el servidor real; firma estable del APK por secretos.

## Next
- Opcional: restringir la navegación del WebView al origen del servidor; editar/reemplazar valores prellenados (necesita log `--debug-io` con borrado en el host).
