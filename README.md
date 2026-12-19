<div align="center">

# 📡 RF Web Bridge

**Convierte una aplicación RF basada en Telnet en una interfaz web moderna para navegador y móvil.**

[![Python](https://img.shields.io/badge/Python-3.8%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/Web-HTTP%20%2B%20WebSocket-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Windows](https://img.shields.io/badge/Windows-Instalaci%C3%B3n%20en%202%20clics-0078D6?logo=windows&logoColor=white)](#instalaci%C3%B3n-en-dos-clics-windows)
[![License](https://img.shields.io/badge/Estado-Listo%20para%20uso-2EA44F)](#)

</div>

---

## 🚀 ¿Qué hace?

**RF Web Bridge** mantiene una conexión Telnet con el host del almacén, interpreta la pantalla del terminal mediante `pyte` y la expone en el navegador a través de HTTP y WebSocket.

Incluye tres interfaces:

| Interfaz | Ruta | Descripción |
|---|---|---|
| **Legacy** | `/` | Reutiliza la personalización existente de Ivanti Velocity mediante `velocity-shim.js`. |
| **Modern** | `/modern` | Convierte las filas del terminal en controles HTML nativos, optimizados para táctil y móvil. |
| **Modern2** | `/modern2` | Evolución táctil-first: parsea plantillas WMB del almacén en formularios con breadcrumb, teclado contextual y modo lectura. [Detalles](#-interfaz-de-almacén--modern2) |

La personalización existente `velocity_table_pares.js` permanece **sin cambios**.

```text
┌──────────────────────────────┐
│ Navegador / móvil            │
│  /        Velocity (shim)    │
│  /modern   renderizador v1   │
│  /modern2  renderizador v2   │◄─ táctil-first, plantillas WMB
└──────────────┬───────────────┘
               │ WebSocket
┌──────────────▼───────────────┐
│ RF Web Bridge                │
│ Python + pyte                │
└──────────────┬───────────────┘
               │ Telnet
┌──────────────▼───────────────┐
│ Host RF del almacén          │
└──────────────────────────────┘
```

---

## ⚡ Instalación en dos clics — Windows

### 1. Instalar

Haz doble clic en **`Instalar.bat`**.

El instalador:

- Crea el entorno virtual en `backend\.venv`
- Instala las dependencias de Python
- Crea el acceso directo **Terminal RF** en el escritorio

### 2. Ejecutar

Haz doble clic en **`Terminal RF`** o en **`TRF-Web.bat`**.

Se mostrará un icono junto al reloj y se abrirá el navegador en `/modern`.

### Primera configuración

La primera vez se abre la ventana de **Configuración**, donde puedes definir:

- Servidor y puerto Telnet. Para WSL local: `127.0.0.1:23`
- Usuario y contraseña opcionales para inicio automático
- Puerto web
- Acceso desde móviles
- Clave de acceso
- Arranque automático con Windows
- Comprobación de conexión mediante **Probar conexión**

### Estado del icono

| Color | Estado |
|---|---|
| 🟢 Verde | En marcha |
| ⚪ Gris | Detenido |
| 🔴 Rojo | Error |

Con clic derecho sobre el icono puedes abrir la terminal, copiar la **dirección para móviles**, iniciar, detener o reiniciar el servicio, abrir la configuración, consultar el registro en `logs/server.log` o salir.

### Seguridad y configuración

- La configuración se guarda en `launcher/config.json`, ignorado por Git.
- La contraseña se cifra con **DPAPI de Windows**.
- La contraseña se envía al servidor mediante variable de entorno, nunca por línea de comandos.
- Los scripts `launch_trf_web_server*.bat` siguen funcionando igual.

---

## 🐧 Instalación en un servidor Linux

Clona el repo en el servidor (en una carpeta propia, junto al TRF) y ejecuta:

```bash
sudo ./install-linux.sh
```

Crea el entorno Python, escribe `/etc/trf-web.env` (con un token aleatorio y permisos 600), instala el servicio systemd `trf-web`, abre el puerto en `ufw`/`firewalld` si están activos y te muestra la URL para los terminales. Por defecto conecta a `127.0.0.1:23`. Para otro puerto: `sudo RF_TELNET_PORT=2323 ./install-linux.sh`. Puedes volver a ejecutarlo tras un `git pull`: la configuración se conserva.

---

## 📱 Interfaz de almacén — `/modern` v2

La interfaz moderna está diseñada para operar de forma rápida desde un móvil o tablet.

### Controles principales

- **Barra superior:** estado de conexión, título de pantalla, escaneo con cámara y Ajustes.
- **Formularios:** etiqueta encima de cada campo; `<dato>` se muestra como valor de solo lectura; `Clave: valor` se representa como ficha.
- **Campo activo:** se resalta el campo donde está situado el cursor del host.
- **Menús `MU#`:** se muestran como mosaico con número.
- **Listas `L2#` / `L3#` y menús `->`:** controles táctiles. Tocar mueve la selección; tocar el elemento marcado equivale a pulsar Enter.
- **Login:** campos de usuario y contraseña sin prefijo; la contraseña se oculta.
- **Barra inferior fija:** Volver (`ESC`), flechas ▲ ▼ en listas, teclado y Aceptar (`ENTER` envía el campo enfocado).

### Ajustes disponibles

- Teclas `F1` a `F8`, `TAB`, `BORRAR` y flechas
- Tema claro **Luz solar** u oscuro
- Tamaño de texto
- Mantener la pantalla encendida
- Pitido y vibración en errores
- Teclado numérico en campos de cantidad
- Botón de cámara por campo
- Copiar pantalla
- Ver texto del terminal
- Cambiar a la vista clásica

### Errores del host

Si el host devuelve un error —por ejemplo, `@` o `#` en la fila 11— la interfaz muestra:

- Banner rojo
- Destello de pantalla
- Vibración
- Pitido

### Escáner por cámara

El escaneo por cámara utiliza `BarcodeDetector` nativo en Chrome Android.

> ⚠️ **Requiere HTTPS o `localhost`.**  
> Si accedes mediante `http://<IP-LAN>`, el navegador bloquea la cámara.  
> Los escáneres de gatillo por teclado funcionan siempre.

### API de información

```http
GET /api/info
```

Devuelve la versión, destino Telnet y sesiones activas, sin credenciales. Si está configurado `RF_ACCESS_TOKEN`, la petición requiere el parámetro `token`.

---

## ✨ Interfaz de almacén — `/modern2`

La evolución de `/modern` pensada para **operarios con guantes y pantallas táctiles**. Convierte plantillas de terminal WMB (40×25) en formularios web táctiles, sin tocar el host.

<p align="center">
  <img src="02-DOCS/wiki/ftd/img/readme/hero-recepcion.png" width="280" alt="Formulario REC. PEDIDO con breadcrumb" />
</p>

### 🎯 Características clave

| Característica | Descripción |
|----------------|-------------|
| **Parser de plantillas** | Convierte plantillas WMB (`tests/plantillas/wmb/*.v*`) en formularios web. Campos `[entrada]` editables, `<datos>` de solo lectura, separadores, sub-etiquetas. |
| **Táctil primero** | Todos los controles ≥48px. Verificado con `tests/touch_audit.py` (62 plantillas, 0 violaciones). |
| **Teclado contextual** | Campos de fecha → teclado numérico; campos de cantidad → numérico; campos de texto → teclado completo. |
| **Breadcrumb de navegación** | Ruta de títulos del host (`MENU PRINCIPAL › ENTRADAS › REC. PEDIDO`). Tocar un peldaño envía `ESC` al host. |
| **Modo lectura** | Un toque: escala de texto 130% + tema claro. Persiste entre sesiones. |
| **Estados dobles** | Campo activo: borde 3px + marcador ▸ (daltónicos/luz solar). Error del host: banner rojo + inputs marcados. |
| **Swipe horizontal** | Deslizar → `ESC`, deslizar ← → `ENTER`. Configurable en Ajustes. |
| **Keepalive** | Ping cada 15s; indicador de conexión fresco (<30s) o atenuado. Vibración al perder conexión. |

### 📐 Jerarquía visual

<p align="center">
  <img src="02-DOCS/wiki/ftd/img/readme/error-estado.png" width="280" alt="Error del host con inputs marcados" />
  <img src="02-DOCS/wiki/ftd/img/readme/menu-principal.png" width="280" alt="Menú principal en mosaicos" />
</p>

- **Datos de solo lectura** (`.m-pair.is-data`): fondo `surface-2` para distinguirlos de los editables.
- **Títulos de rango** (`Desde:`, `Hasta:`): píldoras en color de acento.
- **Separadores** (`----` del host): líneas con margen vertical 8px.
- **Errores del host** (`@` en fila 11): banner rojo + todos los inputs del formulario con borde rojo 3px hasta el siguiente snapshot limpio.

### ⚙️ Ajustes y preferencias

<p align="center">
  <img src="02-DOCS/wiki/ftd/img/readme/ajustes.png" width="280" alt="Panel de ajustes con temas y modo lectura" />
</p>

- **Temas:** Oscuro (por defecto), Claro, Luz solar (alto contraste para exterior).
- **Tamaño de texto:** 85% a 150% (5 pasos).
- **Modo lectura:** atajo de un toque → 130% + tema claro.
- **Teclas F1–F8, ESC, TAB, BORRAR, flechas** como botones táctiles.
- **Teclado numérico** en campos de cantidad/fecha/lote (configurable).
- **Escáner por cámara** (botón por campo o barra superior).
- **Swipe horizontal** para `ESC`/`ENTER` (configurable).
- **Mantener pantalla encendida** (WakeLock API).
- **Pitido y vibración** en errores del host.
- **Copiar pantalla** al portapapeles.
- **Ver texto del terminal** (modo raw).

### 🔧 Parser de plantillas WMB

El parser (`frontend/modern2/web_trf_parser.js`) convierte cada fila de plantilla en un elemento de formulario:

```
Numero  [     ]           →  <label>Numero</label> <input type="text" maxlength="5">
Lot<                    >  →  <div class="m-value">LOT-2024-001</div>
F. Caducidad <  /  /    > →  <label>F. Caducidad</label> <input inputmode="numeric" placeholder="dd/mm/aaaa">
Envase [   ]-[          ] →  <label>Envase</label> <input> [separador] <input>
```

**Reglas del parser:**
- **Una línea de plantilla = una fila de pantalla.** Nunca divide una línea en dos niveles.
- **Etiqueta al lado del campo** (`.m-pair.is-inline`), nunca apilada, salvo excepciones (continuaciones, celdas sin etiqueta).
- **Préstamo de etiquetas:** una línea `Codigo:` etiqueta el campo de la línea siguiente (tipo standalone o pair, según contexto).
- **Campos múltiples por fila:** `Envase [   ]-[          ]` renderiza ambos inputs en la misma línea.
- **Rangos** (`Desde:Al< >Ps< >`): rejilla de celdas de solo lectura con título.
- **Teclas de función:** el host las interpreta; la web solo reenvía la pulsación (`{type:"key"}`).

**Validación:** `node tests/parser_selftest.js` + `tests/render_template.py` + `tests/touch_audit.py`.

### 🧪 Testing

```powershell
# Renderizar una plantilla y comparar terminal vs. web
python tests/render_template.py s_invent.v1 --footer

# Auditoría de objetivos táctiles (≥48px)
python tests/touch_audit.py

# Selftest del parser
node tests/parser_selftest.js

# Host simulado + backend + smoke test
python tests/fakehost.py 2323 --wmb
python backend/main.py -H 127.0.0.1 -p 2323 --listen-port 8077
python tests/ui_smoke.py
```

**Viewport objetivo:** 380×844 (dispositivos RF reales). Todas las pruebas usan `has_touch=True, is_mobile=True` y verifican `scrollWidth == clientWidth` (sin overflow horizontal).

### 📚 Documentación

- [`02-DOCS/wiki/ftd/modern2-template-parser.md`](02-DOCS/wiki/ftd/modern2-template-parser.md) — Especificación del parser y fases de implementación.
- [`02-DOCS/wiki/ftd/modern2-mejoras.md`](02-DOCS/wiki/ftd/modern2-mejoras.md) — Backlog de mejoras mobile-first (N1–N5, F1–F6, C1–C4).

---

## 🧪 Pruebas locales sin WSL

```powershell
python tests/fakehost.py 2323
python backend/main.py -H 127.0.0.1 -p 2323 --listen-port 8077
python tests/ui_smoke.py
node tests/parser_selftest.js
```

---

## 🗂️ Estructura del proyecto

```text
backend/
├── main.py                 Puente Telnet/WebSocket y servidor estático
└── requirements.txt        Dependencias de Python

frontend/
├── index.html              Interfaz legacy
├── app.js                  Cliente WebSocket, teclado, menús y temas legacy
├── modern.html             Página del renderizador moderno, servida en /modern
├── modern.js               Cliente WebSocket y controles del renderizador moderno
├── web_trf_parser.js       Parser de filas Telnet a controles HTML
├── modern.css              Estilos del renderizador moderno
├── modern2/                Evolución /modern2 (plantillas WMB, táctil primero)
│   ├── modern.html         Página /modern2
│   ├── modern.js           Cliente WebSocket, breadcrumb, swipe, modo lectura
│   ├── web_trf_parser.js   Parser de plantillas WMB → formularios táctiles
│   └── modern.css          Estilos /modern2 (temas, estados dobles, jerarquía)
├── rf-operator.js          Borrador, pitido y vibración en errores
├── rf-scanner.js           Escáner de códigos por cámara para /modern
├── manifest.json           Metadatos para instalar como app
├── icon.svg                Icono de la aplicación
├── style.css               Estilos compartidos y temas claro/oscuro
├── velocity-shim.js        Implementación web de la API de Velocity
└── velocity_table_pares.js Personalización Velocity existente. No editar

launcher/
└── trf-tray.ps1            Lanzador de bandeja y ventana de configuración

tests/
├── fakehost.py             Host Telnet simulado para pruebas locales
├── ui_smoke.py             Recorrido Playwright de /modern
├── parser_selftest.js      Comprobaciones del clasificador y parser de pantalla
├── render_template.py      Renderiza una plantilla WMB y compara terminal vs. web
├── touch_audit.py          Auditoría de objetivos táctiles ≥48px (todas las plantillas)
└── plantillas/wmb/         Plantillas WMB del host del almacén (40×25)

Instalar.bat                Instalación en dos clics
TRF-Web.bat                 Lanzador de bandeja
launch_trf_web_server.bat   Lanzador local de Windows usando backend\.venv
```

---

## ⚙️ Configuración manual

Desde la raíz del proyecto en **Windows**:

```powershell
py -3 -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
```

En **macOS o Linux**, crea y activa un entorno virtual en `backend/.venv` e instala las dependencias:

```bash
python3 -m venv backend/.venv
source backend/.venv/bin/activate
pip install -r backend/requirements.txt
```

---

## 🏭 Conectar con el host del almacén

El servidor web escucha por defecto en todas las interfaces de red, puerto `8000`. El puerto Telnet por defecto es `23`.

### Opción recomendada en Windows

```powershell
launch_trf_web_server.bat
```

Este lanzador utiliza la configuración guardada o los valores por defecto de Telnet.

### Lanzamiento explícito

```powershell
backend\.venv\Scripts\python.exe backend\main.py `
  --host <warehouse-host> `
  --telnet-user <username> `
  --telnet-pass <password>
```

Abre desde otro dispositivo de la misma red:

```text
http://<IP-LAN-del-ordenador>:8000
```

Si es necesario, permite el puerto TCP `8000` entrante en el firewall de Windows.

> 💡 Si `localhost` resuelve a IPv6 `::1` y el servidor está vinculado solo a IPv4, usa `127.0.0.1` en local o la dirección IPv4 de la red local para acceder desde otro dispositivo.

---

## 🔧 Variables y parámetros

| Parámetro | Variable de entorno | Valor por defecto | Descripción |
|---|---|---:|---|
| `-H`, `--host` | `RF_TELNET_HOST` | `127.0.0.1` | Host Telnet del almacén |
| `-p`, `--port` | `RF_TELNET_PORT` | `23` | Puerto Telnet del almacén |
| `--listen-host` | `RF_LISTEN_HOST` | `0.0.0.0` | Dirección de escucha web; `0.0.0.0` permite conexiones LAN |
| `--listen-port` | `RF_LISTEN_PORT` | `8000` | Puerto HTTP/WebSocket |
| `--telnet-user` | `RF_TELNET_USER` | Vacío | Usuario enviado al detectar un prompt de login |
| `--telnet-pass` | `RF_TELNET_PASS` | Vacío | Contraseña enviada al detectar un prompt de contraseña |
| `--reconnect-grace` | `RF_RECONNECT_GRACE` | `60` segundos | Tiempo durante el que una sesión desconectada conserva su conexión Telnet |
| `--encoding` | `RF_ENCODING` | `latin-1` | Codificación de texto Telnet; `cp437` puede encajar con algunos hosts IBM |
| `--term` | `RF_TERM` | `vt100` | Tipo de terminal informado durante la negociación Telnet |
| `--cols` | `RF_SCREEN_COLS` | `40` | Ancho de la cuadrícula del terminal |
| `--rows` | `RF_SCREEN_ROWS` | `25` | Alto de la cuadrícula del terminal |
| `--settle-ms` | `RF_SETTLE_MS` | `150` | Tiempo de inactividad antes de enviar una instantánea de pantalla |
| `--token` | `RF_ACCESS_TOKEN` | Vacío | Token opcional de acceso al WebSocket |
| `--debug` | `RF_DEBUG` | Desactivado | Registra instantáneas detalladas y tráfico del host |
| `--debug-io` | `RF_DEBUG_IO` | Desactivado | Registra datos Telnet y ciclo de vida de sesiones, sin instantáneas completas |

### Ejemplo con variables de entorno

```powershell
$env:RF_TELNET_HOST = "<warehouse-host>"
$env:RF_TELNET_USER = "<username>"
$env:RF_TELNET_PASS = "<password>"

backend\.venv\Scripts\python.exe backend\main.py --debug-io
```

> 🔒 Las credenciales solo se envían cuando el puente detecta prompts convencionales de usuario o contraseña.  
> No subas credenciales al repositorio ni compartas comandos que contengan contraseñas reales.

---

## 🎛️ Controles del navegador

El menú hamburguesa incluye:

| Control | Función |
|---|---|
| **Visual style** | Cambia entre tema oscuro y claro. La preferencia se guarda en `localStorage` |
| **Modern renderer** | Abre `/modern`, que genera controles HTML nativos desde las filas del terminal |
| **Keyboard** | Muestra u oculta el input oculto que actúa como proxy del teclado móvil |
| **Toggle Raw** | Alterna entre la interfaz renderizada y la cuadrícula original del terminal |
| **Fullscreen** | Activa o desactiva pantalla completa, si el navegador lo permite |
| **Aviso de error** | Activa vibración y pitido cuando aparece un nuevo mensaje de error del host |

El tema claro usa `#F2F4F2` como fondo principal y `#3C88C8` como color de acento, cabecera y botones.

### Comportamiento del teclado

- `F1`–`F8` y `Escape` se capturan antes que los atajos del navegador y se envían al host Telnet.
- En listas `L2` / `L3` de `/modern`, la fila del cursor del host se resalta; las flechas y `Enter` se envían a Telnet.
- En otras pantallas, las flechas envían teclas de cursor si no hay un campo de texto enfocado.
- En campos editables, `Arriba` y `Abajo` mueven entre campos; `Izquierda` y `Derecha` conservan el movimiento normal del cursor.
- Los caracteres se envían tal cual se escriben.
- El input oculto gestiona la entrada IME de Android y evita envíos duplicados de `keydown` / `input`.

### Recuperación al redibujar la pantalla

Si el host redibuja la pantalla mientras estás escribiendo, el texto parcial, el cursor y el foco se conservan siempre que la pantalla y el valor del campo del host no cambien.

Al enviar cualquier tecla al host —`Enter`, `ESC`, teclas de función— se descarta el borrador: la siguiente pantalla del host tiene prioridad.

---

## 🔁 Reconexión y cierre de sesión

Las rutas `/` y `/modern` usan un ID de sesión por pestaña almacenado en `sessionStorage`.

Al recargar, cambiar de renderizador o recuperar una pérdida breve de red, la sesión reutiliza la misma conexión Telnet en memoria si vuelve antes de que termine el periodo de gracia.

- Periodo por defecto: **60 segundos**
- Configurable con `--reconnect-grace` o `RF_RECONNECT_GRACE`
- La sesión sobrevive solo mientras el proceso Python siga activo y el host mantenga abierta la conexión Telnet
- Al cerrar Python —incluido `Ctrl+C`— las sesiones Telnet retenidas se cierran inmediatamente

---

## 🧩 Compatibilidad y seguridad

- El puente interpreta flujos de terminal VT/ANSI mediante `pyte`.
- Los flujos de datos **IBM 5250 requieren una implementación TN5250**, no este puente.
- Las asignaciones de teclas de función están en `KEYMAP`, dentro de `backend/main.py`.
- Las flechas siguen el modo de cursor del host como un VT100 con `--arrow-mode auto`, que es el valor por defecto.
- Puedes forzar el modo con `--arrow-mode ss3` o `--arrow-mode csi`, también mediante `RF_ARROW_MODE`.
- La personalización Velocity espera una pantalla de **40 columnas** y lee cabecera, cuerpo y pie desde filas configuradas.
- Ajusta `RF_SCREEN_COLS` y `RF_SCREEN_ROWS` para que coincidan con el host.

> 🔐 Para usar el servicio fuera de una red local de confianza, colócalo detrás de un reverse proxy con TLS y configura un token de acceso. Usa `wss://` para las conexiones WebSocket seguras.

---

<div align="center">

**RF Web Bridge** · Terminal RF en el navegador, sin cambiar la lógica existente del host.

</div>
