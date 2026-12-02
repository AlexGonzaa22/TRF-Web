---
author: AlejandroGonzalez
branch: main
status: in-progress
---

# Listas L2/L3: flechas y toque

## Intent
En las listas L2/L3 las flechas no movían la selección del host. Al pulsar Enter o tocar una fila, se enviaba el texto de la fila como si se hubiera tecleado.

Causa: en `/`, Velocity pinta cada fila como un campo `{focus}` editable. El navegador movía el foco local con ↑/↓ y el Enter del campo enviaba `{type:"text", text:<fila>, submit:true}`.

## Scope
- `frontend/app.js`: modo lista (prefijo `L2#`/`L3#`). ↑/↓/Enter van al host como `key`. Las filas pasan a solo lectura. Se resalta la fila del cursor del host. Tocar una fila envía N flechas; tocar la fila resaltada envía ENTER.
- `frontend/style.css`: estilo `.rf-list-row` / `.is-selected`.
- `frontend/web_trf_parser.js`, `frontend/modern.css`: mismo toque en `/modern`.
- No se toca `velocity_table_pares.javascript` ni el backend.

## Checklist
- [x] ↑/↓ en `/` mueven el resaltado vía host. Prueba: CDP + host falso.
- [x] Enter/toque en `/` envía `\r`, nunca el texto de la fila. Prueba: bytes del host.
- [x] Lo mismo en `/modern`.
- [ ] Validado contra el host real del almacén (en el móvil).

## Evidence
2026-12-02, `tmp/arrows/cdp_lists.py` contra `tmp/arrows/fakehost.py` (backend en :8077, Chrome sin interfaz). Secuencia: ↓ ↓ ↑, tocar fila 4, tocar fila 4 otra vez.
- `/` y `/modern`: resaltado 1 → 3 → 2 → 4. Después aparece la pantalla «ELEGIDO 4 UBIC A-01-04».
- Bytes recibidos por el host en las dos páginas: `ESC O B | ESC O B | ESC O A | ESC O B | ESC O B | \r`. No llega ningún texto de fila.
- `node --check` en verde para `app.js`, `modern.js`, `web_trf_parser.js`, `velocity-shim.js`.

## Next
Probar en el host real: una lista L2/L3 con flechas, toque y Enter.
