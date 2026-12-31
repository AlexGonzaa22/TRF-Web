---
author: AlejandroGonzalez
branch: main
status: done
---

# /modern v2: interfaz de almacén + lanzador de bandeja

## Intent
El usuario pidió (2026-12-04) un lavado de cara completo: app más sencilla e intuitiva para almacén, con las funciones que hoy se piden a un terminal RF, e instalable por un usuario no técnico. Telnet a WSL se mantiene (primera versión).

## Scope
- `frontend/web_trf_parser.js` (reescrito): `classify()` + renderizadores por tipo de pantalla. Prefijo `MU#` → mosaico; `L2#/L3#` → lista; otro prefijo → formulario. Sin prefijo (heurística): `->` → lista `pointer`; cursor tras `login:`, `Usuario:` o `Password` → `prompt` (contraseña oculta); con campos → formulario; resto → `terminal` + caja de texto. Formularios: etiqueta encima, `<dato>` como valor, «Clave: valor» como ficha, campo del cursor resaltado, teclado numérico si la etiqueta es de cantidad.
- `frontend/modern.html|js|css` (reescritos): barra superior (estado, título, cámara, Ajustes), barra inferior fija (Volver/▲▼/Teclado/Aceptar), hoja de Ajustes (F1–F8, TAB, BORRAR, flechas, tema, texto, pantalla encendida, avisos, teclado numérico, cámara por campo, copiar, texto bruto, vista clásica), banner de desconexión, destello rojo en error.
- `frontend/rf-scanner.js` (nuevo): cámara con `BarcodeDetector` nativo.
- `frontend/manifest.json`, `icon.svg` (nuevos): icono y «añadir a inicio».
- `backend/main.py`: `APP_VERSION`, `GET /api/info` (sin credenciales; respeta `RF_ACCESS_TOKEN`). Protocolo WebSocket y `KEYMAP` sin cambios.
- `launcher/trf-tray.ps1`, `TRF-Web.bat`, `Instalar.bat` (nuevos): bandeja + configuración visual, contraseña con DPAPI.
- `tests/` (nuevo): `fakehost.py`, `ui_smoke.py`, `parser_selftest.js`.
- Sin tocar: `velocity_table_pares.js`, `index.html`, `app.js`, `velocity-shim.js`, `style.css`, `rf-operator.js`.

## Checklist
- [x] Login → contraseña (tipo password) → `->` branch → menú → formulario → error `@` → OK → lista, en móvil 412×860. Prueba: `tests/ui_smoke.py` en verde.
- [x] Toque en lista = flechas al host; toque en marcado = ENTER (sin selección local). Prueba: ui_smoke (`pointer` y `L2#`).
- [x] Foco automático en el campo del cursor (`Ubic`, fila 5); `Cant` con `inputmode=numeric`; `Lote` no. Prueba: ui_smoke + selftest.
- [x] «Aceptar» de la barra envía el campo enfocado (submit). Prueba: ui_smoke (`A-01-02` aceptado por el host).
- [x] Corte del backend → banner «Conexión perdida», barra deshabilitada; vuelve solo al reiniciar. Prueba: script Playwright (ver Evidence).
- [x] Autologin con `--telnet-user/--telnet-pass` llega a la lista `->`; la contraseña no aparece en el log. Prueba: `grep` del log = 0.
- [x] `/api/info` sin credenciales. Prueba: `curl`.
- [x] `/` (Velocity) sigue pintando sin errores JS. Prueba: Playwright.
- [x] `node --check` (parser, modern, scanner) y `py_compile` + `--help` en verde; `velocity_table_pares.js` sha256 `40af798d…` sin cambios.
- [ ] Lanzador de bandeja ejecutado en Windows real. **Pendiente**: no hay PowerShell en el entorno de pruebas.
- [ ] Host real (WSL + TRF Java) y móvil Android real: escáner, vibración, wake lock. **Pendiente** (constitución 3).

## Evidence
2026-12-04, entorno Linux con Chromium headless (Playwright), host simulado `tests/fakehost.py` (:2323) + backend (:8077/:8090).
- `tests/ui_smoke.py` → `UI smoke OK` (10 capturas en `tmp/ui-smoke/`).
- `tests/parser_selftest.js` → `parser selftest OK`.
- Reconexión: `offline overlay OK, keybar disabled: True` → `reconnected OK`; autologin `pointer OK`; vista clásica con 3 hijos en `#screen`; `errors: []`.
- Corregido de v1: al reconectar, `toggleHostControls(true)` volvía editables los campos `<dato>`; ahora `<dato>` no es un input.

## Next
1. Ejecutar `Instalar.bat` en el PC y validar el icono/configuración.
2. Probar contra el TRF real en WSL (`launch_trf_web_server_debug.bat` o el lanzador con usuario `a`) y revisar pantallas sin prefijo reales.
3. Para cámara y wake lock en móviles: servir por HTTPS (proxy inverso con certificado interno).

## Related

- [Decisions log (append-only)](../sdd/decisions.md) — entrada 2026-12-04: por qué se diseñó así
- [FTD — /modern: una fila de plantilla = una fila web](modern-row-layout.md) — reemplaza la disposición «etiqueta sobre campo»
- [/modern2: parser sin prefijos, pantalla a plantilla](modern2-template-parser.md) — la evolución sin prefijos, /modern2
- [Listas L2/L3: flechas y toque](list-arrows.md) — contrato de listas que conserva
- [Operario: conservar lo tecleado y aviso de error](operator-input-and-alerts.md) — avisos de error que sigue usando
