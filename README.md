# RF Web Bridge

A browser interface for a warehouse RF application running over Telnet. The Python bridge maintains a Telnet connection, parses the terminal stream with `pyte`, and serves two frontends over HTTP/WebSocket: the legacy page reuses the existing Ivanti Velocity customization through `velocity-shim.js`, while `/modern` parses terminal rows into native JavaScript controls. The existing `velocity_table_pares.js` remains unchanged.

```text
Browser (velocity_table_pares.js + shim) <-- WebSocket --> Python bridge <-- Telnet --> RF host
```

## Instalación en dos clics (Windows)

1. Doble clic en **`Instalar.bat`**: prepara Python (`backend\.venv`), instala dependencias y crea el acceso directo **Terminal RF** en el escritorio.
2. Doble clic en **Terminal RF** (o `TRF-Web.bat`): aparece un icono junto al reloj y se abre el navegador en `/modern`.

La primera vez se abre **Configuración**: servidor y puerto Telnet (WSL local = `127.0.0.1:23`), usuario/contraseña opcionales para el inicio automático, puerto web, acceso desde móviles, clave de acceso y arranque con Windows. Botón **Probar conexión** para comprobar el Telnet.

Icono: verde = en marcha · gris = detenido · rojo = error. Clic derecho: abrir terminal, **Dirección para móviles** (copia `http://<IP>:8000/modern`), iniciar/detener/reiniciar, configuración, ver registro (`logs/server.log`), salir.

La configuración se guarda en `launcher/config.json` (ignorado por Git). La contraseña va cifrada con DPAPI de Windows y llega al servidor por variable de entorno, nunca por línea de comandos. Los `.bat` `launch_trf_web_server*.bat` siguen funcionando igual.

## Interfaz de almacén (`/modern`, v2)

- Barra superior: estado de conexión, título de la pantalla, escanear con cámara y Ajustes.
- Formularios con la etiqueta encima de cada campo; `<dato>` como valor de solo lectura; «Clave: valor» como ficha. El campo donde está el cursor del host se resalta.
- Menús `MU#` en mosaico con número; listas `L2#/L3#` y menús `->` (p. ej. «Selecciona el branch») táctiles: tocar = mover, tocar el marcado = Enter.
- Login/contraseña sin prefijo: caja «Usuario»/«Contraseña» (oculta). Otras pantallas sin prefijo: texto del terminal + caja para escribir.
- Barra inferior fija: Volver (ESC), ▲ ▼ en listas, Teclado, Aceptar (ENTER envía el campo enfocado).
- Ajustes: F1–F8, TAB, BORRAR, flechas; tema claro (luz solar) / oscuro; tamaño de texto; mantener pantalla encendida; pitido y vibración en errores; teclado numérico en cantidades; botón de cámara por campo; copiar pantalla; texto del terminal; vista clásica.
- Errores del host (`@`/`#` en la fila 11): banner rojo, destello de pantalla, vibración y pitido.
- Escáner por cámara: `BarcodeDetector` nativo (Chrome Android). **Requiere HTTPS o `localhost`**; por `http://<IP-LAN>` el navegador bloquea la cámara. Los escáneres de gatillo (teclado) funcionan siempre.
- `GET /api/info`: versión, destino Telnet y sesiones (sin credenciales; exige `token` si hay `RF_ACCESS_TOKEN`).

Pruebas locales sin WSL: `python tests/fakehost.py 2323`, `python backend/main.py -H 127.0.0.1 -p 2323 --listen-port 8077`, `python tests/ui_smoke.py` y `node tests/parser_selftest.js`.

## Project layout

```text
backend/
  main.py             Telnet/WebSocket bridge and static frontend server
  requirements.txt    Python dependencies
frontend/
  index.html
  app.js              WebSocket client, keyboard handling, menu, and themes for legacy renderer
  modern.html         Native JavaScript renderer page served at /modern
  modern.js           Modern renderer WebSocket client and controls
  web_trf_parser.js   Native parser from Telnet screen rows to HTML controls
  modern.css          Modern renderer layout and field styles (self-contained)
  rf-operator.js      Draft keeping + error beep/vibration (both pages)
  rf-scanner.js       Camera barcode scanner for /modern
  manifest.json, icon.svg  Install-to-home-screen metadata
launcher/
  trf-tray.ps1        Tray launcher + settings window (PowerShell/WinForms)
tests/
  fakehost.py         Simulated Telnet host for local tests
  ui_smoke.py         Playwright walk-through of /modern
  parser_selftest.js  Pure checks of the screen classifier/parser
Instalar.bat, TRF-Web.bat          Two-click install and tray launcher
  style.css           Shared frontend layout and Dark/Light theme colors
  velocity-shim.js    Browser implementation of the Velocity screen API
  velocity_table_pares.js  Existing Velocity customization; do not edit
launch_trf_web_server.bat          Local Windows launcher using backend\.venv (ignored by Git)
```

## Setup

From the project root on Windows:

```powershell
py -3 -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
```

On macOS/Linux, create and activate a virtual environment in `backend/.venv`, then install `backend/requirements.txt` with `pip`.

## Run against the warehouse host

The default web server listens on all network interfaces at port `8000`, and the default Telnet port is `23`.

Use the root launchers on Windows:

- `launch_trf_web_server.bat` connects using configured/default Telnet host settings.

Or launch explicitly:

```powershell
backend\.venv\Scripts\python.exe backend\main.py --host <warehouse-host> --telnet-user <username> --telnet-pass <password>
```

Open `http://<computer-LAN-IP>:8000` from another device on the same network. Allow inbound TCP port `8000` through the computer firewall if needed. `localhost` may resolve to IPv6 `::1`; if the server is bound only to IPv4, use `127.0.0.1` locally or the computer's LAN IPv4 address remotely.

## Configuration

Options can be supplied as command-line arguments or environment variables where listed.

| Setting | Default | Purpose |
| --- | --- | --- |
| `-H`, `--host` / `RF_TELNET_HOST` | `127.0.0.1` | Warehouse Telnet host |
| `-p`, `--port` / `RF_TELNET_PORT` | `23` | Warehouse Telnet port |
| `--listen-host` / `RF_LISTEN_HOST` | `0.0.0.0` | Web bind address; `0.0.0.0` allows LAN connections |
| `--listen-port` / `RF_LISTEN_PORT` | `8000` | HTTP/WebSocket port |
| `--telnet-user` / `RF_TELNET_USER` | empty | Username sent when a conventional login/user prompt appears |
| `--telnet-pass` / `RF_TELNET_PASS` | empty | Password sent when a conventional password prompt appears |
| `--reconnect-grace` / `RF_RECONNECT_GRACE` | `60` seconds | How long a disconnected browser session retains its Telnet connection |
| `--encoding` / `RF_ENCODING` | `latin-1` | Telnet text encoding; `cp437` may suit some IBM hosts |
| `--term` / `RF_TERM` | `vt100` | Terminal type reported during Telnet negotiation |
| `--cols` / `RF_SCREEN_COLS` | `40` | Terminal grid width |
| `--rows` / `RF_SCREEN_ROWS` | `25` | Terminal grid height |
| `--settle-ms` / `RF_SETTLE_MS` | `150` | Idle time before a screen snapshot is sent |
| `--token` / `RF_ACCESS_TOKEN` | empty | Optional WebSocket access token |
| `--debug` / `RF_DEBUG` | off | Log detailed snapshots and host traffic |
| `--debug-io` / `RF_DEBUG_IO` | off | Log host/Telnet data and session lifecycle without full snapshots |

Environment-variable example in PowerShell:

```powershell
$env:RF_TELNET_HOST = "<warehouse-host>"
$env:RF_TELNET_USER = "<username>"
$env:RF_TELNET_PASS = "<password>"
backend\.venv\Scripts\python.exe backend\main.py --debug-io
```

Credentials are sent only when the bridge recognizes conventional login/user and password prompts. Avoid committing credentials or sharing command lines containing real passwords.

## Browser controls and keyboard

The hamburger menu provides:

- **Visual style**: choose Dark or Light. The selection is saved in browser `localStorage` and restored on reload. Light uses `#F2F4F2` for the main background and `#3C88C8` for the accent/header/button color.
- **Modern renderer**: open `/modern`, which builds native HTML controls directly from terminal rows and does not load the Velocity shim/customization.
- **Keyboard**: focus or dismiss the hidden mobile keyboard input proxy.
- **Toggle Raw**: switch between rendered UI and the raw terminal grid. Adding `?raw` starts in raw mode.
- **Fullscreen**: toggle browser fullscreen where supported.
- **Aviso de error (Sí/No)**: when a new host message (`@`/`#` on the footer row) appears, the phone vibrates and plays a short beep, like an RF terminal. The same message redrawn does not repeat unless you sent input in between. Saved in `localStorage` (`rf_alert`); on by default. Audio starts after your first tap or key press.

If the host redraws the screen while you are typing in a field, the half-typed text, cursor and focus are kept as long as the screen and the field's host value are unchanged. Any key sent to the host (Enter, ESC, F-keys) discards it: the host's next screen wins.

The connection status banner is hidden while connected and appears during connection failures or reconnect attempts. `mostrarValorDebug` remains defined by the protected Velocity script; the web app also logs its supplied text to the browser console.

Keyboard behavior:

- F1-F8 and Escape are captured before focused controls/browser shortcuts and sent to the Telnet host.
- On L2/L3 selection lists in `/modern`, the host cursor row is highlighted; Up/Down and Enter are sent to Telnet so the host controls selection and activation.
- On other screens, arrows send cursor keys when no text input is focused. In editable RF fields, Up/Down moves between fields, while Left/Right retain normal caret movement.
- Character keys are sent as typed. The hidden proxy input also handles Android IME input, avoiding duplicate keydown/input sends.

## Session reconnection and shutdown

Both `/` and `/modern` use a per-tab session ID in `sessionStorage`. Switching renderers, refreshing, or recovering from brief network loss reuses the same in-memory Telnet session if it returns before the grace period expires. The default retention is 60 seconds and can be changed with `--reconnect-grace` or `RF_RECONNECT_GRACE`.

The session only survives browser reconnects while the Python process remains running and the warehouse host keeps the Telnet connection open. On Python shutdown (including Ctrl+C), retained Telnet sessions are closed immediately rather than waiting for the reconnect grace period.

## Terminal compatibility notes

- The bridge parses a VT/ANSI-style terminal stream using `pyte`. IBM 5250 data streams require a TN5250 implementation instead.
- Function key mappings are in `KEYMAP` in `backend/main.py`. Arrows follow the host's cursor mode like a VT100 (`--arrow-mode auto`, the default): `ESC O A/B/C/D` after the host sends `ESC[?1h`, `ESC [ A/B/C/D` otherwise. Use `--arrow-mode ss3` or `--arrow-mode csi` (env `RF_ARROW_MODE`) to force one; confirm host behavior before changing them.
- The Velocity customization expects a 40-column screen and reads its header, body, and footer from configured rows. Adjust `RF_SCREEN_COLS` and `RF_SCREEN_ROWS` to match the host.
- For use beyond a trusted LAN, put the bridge behind a reverse proxy with TLS (`wss://`) and configure an access token.
