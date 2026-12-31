<p align="center">
  <img src="02-DOCS/wiki/ftd/img/readme/portada.webp" width="100%" alt="RF Web Bridge: la aplicación RF del almacén en tres pantallas táctiles, un menú, una recepción de línea y una lista de albaranes">
</p>

<p align="center">
  <a href="#empezar"><b>Empezar</b></a> ·
  <a href="#tres-vistas-una-misma-sesión"><b>Las tres vistas</b></a> ·
  <a href="#modern2-de-cerca"><b>Modern2 de cerca</b></a> ·
  <a href="#configuración"><b>Configuración</b></a> ·
  <a href="#desarrollo"><b>Desarrollo</b></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Python-3.8+-14171a?logo=python&logoColor=ffc21a&labelColor=14171a&color=ffc21a" alt="Python 3.8 o superior">
  <img src="https://img.shields.io/badge/Frontend-sin_compilar-14171a?labelColor=14171a&color=ffc21a" alt="Frontend sin compilación">
  <img src="https://img.shields.io/badge/Windows_·_Linux_·_Android-14171a?color=14171a" alt="Windows, Linux y Android">
</p>

Tu aplicación RF habla Telnet y se pensó para una pantalla de 40 columnas y un teclado físico. **RF Web Bridge** se pone en medio: lee lo que pinta el host y lo convierte en una web con botones, campos y listas que se tocan. El host no cambia y no se entera.

<p align="center">
  <a href="02-DOCS/wiki/ftd/img/readme/demo.mp4">
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcset="02-DOCS/wiki/ftd/img/readme/demo-poster.webp">
      <img src="02-DOCS/wiki/ftd/img/readme/demo.gif" width="100%" alt="Vídeo de 29 segundos. A la izquierda, el terminal Telnet; a la derecha, Modern2. Un operario entra, busca un albarán con F1, se equivoca de referencia, la corrige y confirma la línea">
    </picture>
  </a>
</p>
<p align="center"><sub>Recibir una línea de albarán, de principio a fin. A la izquierda, lo que envía el host. A la derecha, lo que ve el operario. <a href="02-DOCS/wiki/ftd/img/readme/demo.mp4">Ver en alta calidad (MP4)</a></sub></p>

## Tres vistas, una misma sesión

Las tres hablan con el mismo host. Puedes cambiar de una a otra sin perder la pantalla en la que estabas. Este es el mismo albarán en cada una:

<table>
  <tr>
    <th width="33%">Velocity<br><code>/</code></th>
    <th width="33%">Modern<br><code>/modern</code></th>
    <th width="33%">Modern2<br><code>/modern2</code></th>
  </tr>
  <tr>
    <td><img src="02-DOCS/wiki/ftd/img/readme/modo-velocity.webp" alt="El albarán en la vista Velocity: cabecera azul y campos en columna"></td>
    <td><img src="02-DOCS/wiki/ftd/img/readme/modo-modern.webp" alt="El albarán en la vista Modern: tarjeta oscura con los campos a la derecha"></td>
    <td><img src="02-DOCS/wiki/ftd/img/readme/m2-formulario.webp" alt="El albarán en la vista Modern2: campos anchos, botones S y N, y teclas F1 y F2 como botones"></td>
  </tr>
  <tr>
    <td valign="top"><b>La de siempre.</b> Ejecuta tal cual la personalización de Ivanti Velocity para Android. Para quien ya la conoce.</td>
    <td valign="top"><b>El primer rediseño.</b> Controles web propios, colocados como en el terminal. Es la que abre el lanzador de Windows.</td>
    <td valign="top"><b>La que más crece.</b> Pensada para guantes, prisa y sol. Entiende la pantalla por su contenido.</td>
  </tr>
</table>

## Modern2 de cerca

### Cada pantalla del host, con la forma que le toca

Modern2 mira qué hay en la pantalla y decide cómo mostrarla. No necesita que el host le diga si es un menú o una lista.

<table>
  <tr>
    <td width="33%"><img src="02-DOCS/wiki/ftd/img/readme/m2-menu.webp" alt="Menú principal con seis botones numerados"></td>
    <td width="33%"><img src="02-DOCS/wiki/ftd/img/readme/m2-lista.webp" alt="Lista de albaranes con la cuarta fila marcada en amarillo"></td>
    <td width="33%"><img src="02-DOCS/wiki/ftd/img/readme/m2-login.webp" alt="Entrada del operario con usuario, contraseña y confirmación"></td>
  </tr>
  <tr>
    <td valign="top"><b>Menús.</b> Cada opción es un botón que envía su número.</td>
    <td valign="top"><b>Listas.</b> Un toque marca la fila y el segundo la elige. La selección la lleva el host.</td>
    <td valign="top"><b>Formularios.</b> El campo activo se ilumina. Las teclas de función son botones, y S y N se encienden cuando toca responder.</td>
  </tr>
  <tr>
    <td><img src="02-DOCS/wiki/ftd/img/readme/m2-error.webp" alt="Aviso rojo: Referencia 999 no existe, con los campos bordeados en rojo"></td>
    <td><img src="02-DOCS/wiki/ftd/img/readme/m2-aviso.webp" alt="Mensaje del host: Línea recibida, con un botón Aceptar"></td>
    <td><img src="02-DOCS/wiki/ftd/img/readme/m2-ajustes.webp" alt="Ajustes: teclas del terminal, tema, tamaño de texto y modo lectura"></td>
  </tr>
  <tr>
    <td valign="top"><b>Errores.</b> Aviso rojo siempre a la vista, destello, vibración y pitido.</td>
    <td valign="top"><b>Mensajes.</b> El texto del host, grande y con un solo botón.</td>
    <td valign="top"><b>Ajustes.</b> F1 a F8, tema, tamaño de texto y las preferencias del operario.</td>
  </tr>
</table>

### Tres temas, según dónde trabajes

<table>
  <tr>
    <td width="33%"><img src="02-DOCS/wiki/ftd/img/readme/m2-tema-oscuro.webp" alt="Recepción de línea en tema oscuro"></td>
    <td width="33%"><img src="02-DOCS/wiki/ftd/img/readme/m2-tema-claro.webp" alt="La misma pantalla en tema claro"></td>
    <td width="33%"><img src="02-DOCS/wiki/ftd/img/readme/m2-tema-sol.webp" alt="La misma pantalla en tema Sol: blanco, negro y bordes gruesos"></td>
  </tr>
  <tr>
    <td valign="top"><b>Oscuro.</b> El de fábrica, para el interior de la nave.</td>
    <td valign="top"><b>Claro.</b> Con texto grande si activas el modo lectura.</td>
    <td valign="top"><b>Sol.</b> Blanco opaco y bordes negros, para el muelle.</td>
  </tr>
</table>

### Hecha para trabajar de pie

- **Dedos con guantes.** Todo lo que se toca mide al menos 48 px, comprobado en 62 plantillas.
- **Teclado justo.** Numérico en cantidades y fechas, completo en el resto.
- **Lector de códigos.** El de gatillo escribe en el campo activo. La cámara también sirve, con HTTPS o en `localhost`.
- **Gestos.** Deslizar a la derecha es Volver y a la izquierda, Aceptar. Se puede desactivar.
- **Wi-Fi de almacén.** Si se corta, avisa y se reconecta a la misma pantalla durante 60 segundos.
- **Lo que escribes no se pierde.** Si el host repinta a mitad de palabra, el texto sigue ahí.
- **Accesible.** Contraste WCAG AA, foco visible y nombres para lectores de pantalla, revisados con axe-core.

> [!NOTE]
> Modern2 se ha probado con 56 pantallas de la aplicación real en su entorno de pruebas. Falta validarla en producción y con un lector de pantalla.

## Empezar

### Windows, en dos clics

1. Doble clic en **`Instalar.bat`**. Prepara Python y deja un acceso directo en el escritorio.
2. Doble clic en **Terminal RF**. La primera vez te pide el servidor Telnet.

Aparece un icono junto al reloj y se abre el navegador en `/modern`. Para usar Modern2, cambia el final de la dirección a `/modern2`.

Con clic derecho en el icono puedes copiar la dirección para móviles, reiniciar el servicio o ver el registro. La contraseña se guarda cifrada con DPAPI de Windows y nunca pasa por la línea de comandos.

### Linux, como servicio

```bash
sudo ./install-linux.sh
```

Instala el servicio `trf-web`, crea un token de acceso aleatorio en `/etc/trf-web.env`, abre el puerto en el cortafuegos y te enseña la dirección para los terminales. Puedes repetirlo tras un `git pull`: conserva la configuración.

### Android, para terminales Zebra

La carpeta [`android/`](android) contiene una app que abre la web a pantalla completa. El botón Atrás envía ESC al host; mantenerlo pulsado cambia la dirección del servidor. GitHub Actions la compila y deja el APK en el artefacto `TerminalRF-apk`.

### Probarlo sin almacén

Trae un host simulado. En dos terminales, con las dependencias de `backend/requirements.txt` instaladas:

```bash
python tests/fakehost.py 2323
```

```bash
python backend/main.py -H 127.0.0.1 -p 2323
```

Abre `http://127.0.0.1:8000/modern2` y entra con cualquier usuario y contraseña.

## Configuración

Lo habitual cabe en una línea:

```bash
python backend/main.py --host mi-host --port 23 --listen-port 8000
```

<details>
<summary><b>Todos los parámetros</b></summary>
<br>

| Parámetro | Variable de entorno | Por defecto | Para qué sirve |
|---|---|---:|---|
| `-H`, `--host` | `RF_TELNET_HOST` | `127.0.0.1` | Host Telnet del almacén |
| `-p`, `--port` | `RF_TELNET_PORT` | `23` | Puerto Telnet |
| `--listen-host` | `RF_LISTEN_HOST` | `0.0.0.0` | Dirección de escucha web; `0.0.0.0` admite la red local |
| `--listen-port` | `RF_LISTEN_PORT` | `8000` | Puerto HTTP y WebSocket |
| `--telnet-user` | `RF_TELNET_USER` | vacío | Usuario que se envía al detectar el login |
| `--telnet-pass` | `RF_TELNET_PASS` | vacío | Contraseña que se envía al detectar el login |
| `--token` | `RF_ACCESS_TOKEN` | vacío | Token de acceso |
| `--reconnect-grace` | `RF_RECONNECT_GRACE` | `60` | Segundos que se conserva una sesión sin navegador |
| `--encoding` | `RF_ENCODING` | `latin-1` | Codificación; `cp437` encaja con algunos hosts IBM |
| `--term` | `RF_TERM` | `vt100` | Tipo de terminal que se anuncia |
| `--cols`, `--rows` | `RF_SCREEN_COLS`, `RF_SCREEN_ROWS` | `40`, `25` | Tamaño de la pantalla del host |
| `--arrow-mode` | `RF_ARROW_MODE` | `auto` | Formato de las flechas: `auto`, `ss3` o `csi` |
| `--settle-ms` | `RF_SETTLE_MS` | `150` | Espera antes de enviar una pantalla al navegador |
| `--debug-io` | `RF_DEBUG_IO` | no | Registra el tráfico con el host |
| `--debug` | `RF_DEBUG` | no | Además, registra cada pantalla completa |

</details>

<details>
<summary><b>Instalación manual</b></summary>
<br>

Windows:

```powershell
py -3 -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
backend\.venv\Scripts\python.exe backend\main.py --host mi-host
```

macOS o Linux:

```bash
python3 -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt
backend/.venv/bin/python backend/main.py --host mi-host
```

Desde otro dispositivo de la red, abre `http://<IP-del-ordenador>:8000`. Si no carga, permite el puerto TCP 8000 en el cortafuegos.

</details>

<details>
<summary><b>Teclado y sesiones</b></summary>
<br>

- `F1` a `F8` y `Escape` van siempre al host, antes que los atajos del navegador.
- En las listas, las flechas y `Enter` van al host. En un formulario, arriba y abajo cambian de campo.
- Al enviar una tecla al host se descarta lo que hubiera a medio escribir: manda la pantalla siguiente.
- Cada pestaña tiene su sesión Telnet. Sobrevive a recargas y cortes breves, no al cierre del servidor.
- Dentro de la pantalla completa del navegador, ESC sale de ella y no llega al host. Usa el botón Volver o instala la app.

</details>

> [!IMPORTANT]
> Telnet viaja sin cifrar. Fuera de una red de confianza, pon el servidor detrás de un proxy con TLS y define `RF_ACCESS_TOKEN`. No subas credenciales reales al repositorio.

## Cómo funciona

```mermaid
flowchart LR
    A["Navegador o Zebra<br/>/ · /modern · /modern2"] <-->|WebSocket| B["RF Web Bridge<br/>FastAPI + pyte"]
    B <-->|Telnet| C["Host RF<br/>del almacén"]
```

El servidor mantiene una conexión Telnet por pestaña, reconstruye la pantalla de 40 × 25 y se la envía al navegador. El navegador devuelve texto y teclas. No guarda datos del almacén ni toma decisiones por el host.

Interpreta terminales VT/ANSI. **IBM 5250 no es compatible**: necesita otro emulador.

`GET /api/info` devuelve la versión, el destino Telnet y las sesiones activas, sin credenciales.

## Desarrollo

No hay paso de compilación: edita, recarga y listo.

```text
backend/main.py             Puente Telnet ↔ WebSocket y servidor web
frontend/
├── index.html, app.js      Vista Velocity
├── velocity-shim.js        Imita en el navegador la API de Velocity
├── velocity_table_pares.js Personalización original de Android. No se edita
├── modern/                 Vista Modern
├── modern2/                Vista Modern2
└── shared/                 Borradores, avisos y pitidos comunes
android/                    App para terminales Zebra
launcher/                   Lanzador de bandeja para Windows
tests/                      Host simulado, plantillas y comprobaciones
```

| Comprobación | Qué vigila |
|---|---|
| `node tests/parser_selftest.js` | Que cada pantalla se reconozca bien |
| `node tests/design_tokens_check.js` | Espaciado y tamaños de letra de Modern2 |
| `python tests/modern2_list.py` | Listas, mensajes y teclas en un navegador real |
| `python tests/touch_audit.py` | Que todo lo táctil mida 48 px o más |
| `python tests/contrast_check.py` | Contraste sobre los píxeles pintados |
| `python tests/a11y_audit.py --axe <axe.min.js>` | Accesibilidad con axe-core |
| `python tests/readme_media.py` | Regenera las capturas y el vídeo de esta página |

Para saber más: [índice de la documentación](02-DOCS/wiki/index.md) · [cómo lee Modern2 las pantallas](02-DOCS/wiki/ftd/modern2-template-parser.md) · [mejoras de Modern2](02-DOCS/wiki/ftd/modern2-mejoras.md) · [reglas para agentes](AGENTS.md)

<p align="center"><sub>Las capturas y el vídeo usan un host simulado con datos inventados.</sub></p>
