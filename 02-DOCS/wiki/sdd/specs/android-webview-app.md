---
type: spec
title: Spec — App Android WebView para TRF Web
description: Qué y por qué de una app Android mínima (WebView a pantalla completa) para usar TRF Web por http en la LAN, con ESC y Atrás llegando al host.
tags: [sdd, spec, android]
timestamp: 2026-12-18T00:00:00Z
topic: sdd
slug: android-webview-app
branch: claude/compassionate-allen-m8l9s0
status: approved
---

# Spec — App Android WebView para TRF Web

> Slug: `android-webview-app` · Status: approved · Created: 2026-12-18

## Problem & why
Los terminales abren TRF Web por `http` en la LAN. Chrome no instala la app (exige HTTPS), así que el `display: fullscreen` del manifest no se aplica. La pantalla completa la pide el código, y dentro de ella el navegador se queda la tecla ESC para salir. En el host, ESC es «volver a la pantalla anterior». Se probó tratar el origen como seguro (`chrome://flags`) y no funcionó. Un navegador kiosco sí funciona.

## Cost of not building it
Depender de un navegador kiosco de terceros, que hay que configurar en cada terminal, o de montar HTTPS antes de poder usar ESC con normalidad.

## The cheapest alternative
Un navegador kiosco existente (ya probado, funciona). Se descarta como solución definitiva porque añade una herramienta de terceros por terminal. La app propia es una sola Activity sin dependencias.

## Goals
- Usar TRF Web a pantalla completa por `http` en la LAN, en terminales Zebra y en cualquier Android.
- Que ESC (tecla física) y Atrás (botón o gesto) lleguen al host como ESC.

## Non-goals / out of scope
- Cámara para escanear (con `http` el WebView no la permite; se usa el escáner físico).
- Modo kiosco o bloqueo del terminal.
- Publicación en Google Play.
- Cambios en el frontend o el backend de TRF Web.

## Users & context
Operarios de almacén con terminales Android (sobre todo Zebra) con teclado físico y escáner. El servidor TRF Web está en la LAN y se accede por `http://IP:8000`.

## What the user can do
- Abrir la app «Terminal RF» y trabajar en TRF Web a pantalla completa, sin barras del sistema ni del navegador.
- Pulsar ESC o Atrás para volver a la pantalla anterior del host.
- Escanear con el escáner físico (modo teclado o DataWedge) en los campos.
- Indicar la dirección del servidor la primera vez y cambiarla manteniendo Atrás pulsado ~1 s.
- Reintentar o cambiar la dirección si no hay conexión.

## What result they get
La misma interfaz TRF Web (`/`, `/modern` o `/modern2`, según la URL guardada), con ESC y Atrás enviados al host como `{"type":"key","name":"ESC"}`, la pantalla siempre encendida y la sesión Telnet conservada mientras la app está abierta.

## What it must respect
- Android 7.0 (API 24) o superior. Sin dependencias de fabricante: debe funcionar fuera de Zebra.
- No tocar `frontend/velocity_table_pares.js` ni el protocolo del WebSocket.
- `http` permitido (la dirección solo se conoce en tiempo de ejecución).
- Ningún secreto en el repo: la clave de firma va en secretos de GitHub y es opcional.
- `sessionStorage`/`localStorage` activos: el id de sesión Telnet y los ajustes dependen de ellos.

## How it proves it
- `tests/android_esc.js`: extrae `ESC_JS` de `MainActivity.kt`, lo ejecuta en `/`, `/modern` y `/modern2` contra el host simulado y comprueba que cada vista envía ESC al host.
- Workflow **Android APK** en GitHub Actions: compila el APK sin errores y lo publica como artefacto.
- Validación del usuario en un terminal Zebra real: ESC y Atrás vuelven atrás en el host, el escáner escribe en los campos y la app arranca a pantalla completa.

## Behaviour
- Primer arranque sin URL: diálogo obligatorio «Dirección del servidor». Sin `http://` delante, se añade.
- Atrás o ESC físico, pulsación corta → al soltar, inyecta un `keydown` de Escape en la página. Mantenido ≥ 800 ms → diálogo para cambiar la URL, sin enviar ESC.
- Error de carga de la página principal → diálogo «Reintentar / Cambiar dirección».
- Modo inmersivo: las barras del sistema se ocultan y reaparecen un momento con un deslizamiento. Si la barra de navegación vuelve a quedar visible (diálogo, teclado cerrado, pérdida del modo inmersivo), se oculta de nuevo a los ~1,5 s; mientras el teclado en pantalla está abierto Android la muestra y no se fuerza.

## Acceptance criteria
1. `tests/android_esc.js` termina con OK en las tres vistas.
2. El workflow genera `TerminalRF-apk` sin errores.
3. En un terminal real: pulsación corta de Atrás o de ESC físico = ESC al host, una sola vez, al soltar; mantener Atrás o ESC ≥ 800 ms abre el cambio de URL y no envía ESC; el escáner escribe y envía; no se ven barras.
4. Barra inferior, en un terminal real (Android 11+ y, si hay, uno anterior): tras cerrar el diálogo de URL, tras cerrar el teclado en pantalla, tras deslizar desde el borde y al volver desde Inicio, la barra desaparece en ≤ 2 s; con el teclado abierto no se fuerza.

## Points to clarify
Ninguno. Decidido por el usuario (2026-12-18): terminales Zebra pero vale para cualquiera; Atrás envía ESC; solo escáner físico.

## Clarifications
- 2026-12-18 — Atrás debe enviar ESC (usuario).
- 2026-12-18 — Escaneo solo con escáner físico; la cámara queda fuera (usuario).
- 2026-12-18 — Principalmente Zebra, pero debe valer para cualquier terminal (usuario).

## Revisions
- 2026-12-18 — Creada.
- 2026-12-18 — Aprobada por el usuario («Apruebo la spec»).
- 2026-12-18 — El usuario pide que no se vea la barra inferior de Android (Atrás/Inicio/Apps): se vuelve a ocultar cada vez que reaparece. Bloqueo total solo vía MDM (fuera de alcance).
- 2026-12-18 — Criterio 4 validado por el usuario en un Zebra («Barra oculta»), APK de 5cef558.
- 2026-12-18 — El usuario pide que mantener ESC (además de Atrás) abra el cambio de URL. ESC físico se intercepta como Atrás y se envía al soltar.

## Related

- [TRF-Web — Constitution](../constitution.md) — reglas del proyecto
- [Harness decisions](../../harness/decisions.md) — por qué WebView y no flags de Chrome o PWA
- [Instalador para servidor Linux](../../ftd/linux-installer.md) — el servidor que abren los terminales
