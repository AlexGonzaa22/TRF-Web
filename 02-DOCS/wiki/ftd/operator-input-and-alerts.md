---
author: AlejandroGonzalez
branch: main
status: done
---

# Operario: conservar lo tecleado y aviso de error

## Intent
El usuario pidió mejoras a criterio del agente (2026-12-03). Se eligen dos:
1. **Conservar lo tecleado.** Cada pantalla del host rehace el DOM. Si el host repinta mientras el operario escribe (reloj, aviso), se pierden el texto y el foco.
2. **Aviso de error.** Las terminales RF pitan ante un error del host. En la web, un mensaje nuevo `@`/`#` en el pie (fila 11) pasa desapercibido.

## Scope
- `frontend/velocity-shim.js`, `frontend/web_trf_parser.js`: cada campo guarda el valor que mandó el host (`data-host-value`).
- `frontend/app.js`, `frontend/modern.js`: antes de pintar, guardan el campo enfocado si el operario lo cambió. Después, si la cabecera es la misma, hay un campo editable en la misma fila/columna y el host no ha cambiado su valor, restauran texto, cursor y foco.
- `frontend/rf-operator.js` (nuevo, en `/` y `/modern`): detecta un mensaje `@`/`#` nuevo en la fila 11 y lanza vibración + pitido corto. Opción de menú «Aviso: Sí/No», guardada en `localStorage` `rf_alert`. Activo por defecto.
- No se toca `velocity_table_pares.js` ni el protocolo WebSocket.

## Checklist
- [x] Texto a medio escribir sobrevive a un repintado igual del host, con foco. Prueba: CDP en `/` y `/modern`.
- [x] Si el host cambia el valor del campo, gana el host. Prueba: CDP.
- [x] Un mensaje `@` nuevo vibra una vez; el mismo mensaje repintado no repite. Prueba: CDP con `navigator.vibrate` instrumentado.
- [x] Error repetido tras una entrada nueva vuelve a avisar. Prueba: CDP.
- [x] Una tecla enviada al host (F5/ESC/Enter) descarta lo tecleado. Prueba: CDP.
- [x] «Aviso: No» no vibra y se recuerda al recargar. Prueba: CDP.
- [x] Regresiones: sonda de renderizadores y listas L2/L3 en verde.
- [x] `node --check` en verde; `velocity_table_pares.js` sin cambios.

## Evidence
2026-12-03. Host falso `tmp/renderers/fakehost2.py` (:2326; F5 repinta igual, F6 cambia el valor del campo, F7 pone `@Ubicacion 3 no existe`, F8 lo quita) + backend (:8080) + `tmp/renderers/cdp_probe2.py`. Resultado: `tmp/renderers/probe2_final.json`. Repintado espontáneo del host = envío directo al socket (no pasa por `noteSend`); tecla del operario = `Input.dispatchKeyEvent`.
- `/` y `/modern` (idénticos): escribir `AB12` → repintado igual → `AB12`, foco, cursor 4. Host cambia el campo → `HOSTVAL`.
- Vibraciones: mensaje nuevo 1; mismo mensaje repintado 1; quitar y volver 2; mismo mensaje tras tecla del operario 3; con «Aviso de error: No» sigue en 3; la etiqueta persiste al recargar.
- Escribir `ZZ` y pulsar F5 de verdad → campo vacío (gana el host).
- **Controles negativos:** con el commit anterior (4bfde46) el texto se pierde (`""`) y no hay vibración ni opción de menú. Con `noteSend` vacío: el error repetido se queda en 2 y `ZZ` resucita.
- Regresiones: `cdp_probe.py` (ESC `\x1b`, respaldo en bruto, pies `@`) y `cdp_lists.py` (1 → 3 → 2 → 4, `ESC[B|ESC[B|ESC[A|ESC[B|ESC[B|\r`) en verde en las dos páginas.
- `node --check` en verde (5 scripts). sha256 de `velocity_table_pares.js` sin cambios (`40af798d…`).
- Revisor independiente: 2 fallos «should-fix» (error repetido sin aviso; texto que resucitaba tras ESC/F) → corregidos con `RFOperator.noteSend()`. Detalle iOS `interrupted` corregido.
- Limitaciones conocidas (no corregidas): una reconexión desenfoca el campo y se pierde lo tecleado; solo se conserva el campo enfocado.

## Next
Probar en el host real (pitido y vibración en un móvil) y hacer commit cuando el usuario lo decida.

## Related

- [Renderizadores: robustez, fidelidad y limpieza](renderers-hardening.md) — trabajo del mismo día sobre los mismos renderizadores
- [/modern v2: interfaz de almacén + lanzador de bandeja](modern-v2-warehouse-ui.md) — reutiliza rf-operator.js
- [Modern2 — Mejoras mobile-first (backlog vivo)](modern2-mejoras.md) — mejoras posteriores en /modern2
