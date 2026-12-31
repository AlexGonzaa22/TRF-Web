---
author: AlejandroGonzalez
branch: main
status: done
---

# Listas L2/L3: flechas y toque

## Intent
En las listas L2/L3 las flechas no movían la selección del host. Al pulsar Enter o tocar una fila, se enviaba el texto de la fila como si se hubiera tecleado.

Causa: en `/`, Velocity pinta cada fila como un campo `{focus}` editable. El navegador movía el foco local con ↑/↓ y el Enter del campo enviaba `{type:"text", text:<fila>, submit:true}`.

## Scope
- `frontend/app.js`: modo lista (prefijo `L2#`/`L3#`). ↑/↓/Enter van al host como `key`. Las filas pasan a solo lectura. Se resalta la fila del cursor del host. Tocar una fila envía N flechas; tocar la fila resaltada envía ENTER.
- `frontend/style.css`: estilo `.rf-list-row` / `.is-selected`.
- `frontend/web_trf_parser.js`, `frontend/modern.css`: mismo toque en `/modern`.
- `backend/main.py`: las flechas siguen el modo DECCKM del host, como un VT100 (`--arrow-mode auto|ss3|csi`, variable `RF_ARROW_MODE`). Con DECCKM activo envía SS3 `ESC O x`; sin él, CSI `ESC [ x`.
- No se toca `velocity_table_pares.javascript`.

### Causa 2 (host real)
Antes el backend enviaba siempre SS3 (`ESC O B`). El host no activa DECCKM, así que en sus listas solo reconoce CSI (`ESC [ B`). Con SS3 la lista no se movía.

## Checklist
- [x] ↑/↓ en `/` mueven el resaltado vía host. Prueba: CDP + host falso.
- [x] Enter/toque en `/` envía `\r`, nunca el texto de la fila. Prueba: bytes del host.
- [x] Lo mismo en `/modern`.
- [x] El host real mueve la lista con ↑/↓ desde el navegador. Prueba: CDP + backend + host en :23.
- [x] Validado en una lista L2/L3 de la app RF. Prueba: confirmación del usuario, 2026-12-02.
- [x] Validado por el usuario con el backend reiniciado ('funciona correctamente', 2026-12-02).

## Evidence
2026-12-02, `tmp/arrows/cdp_lists.py` contra `tmp/arrows/fakehost.py` (backend en :8077, Chrome sin interfaz). Secuencia: ↓ ↓ ↑, tocar fila 4, tocar fila 4 otra vez.
- `/` y `/modern`: resaltado 1 → 3 → 2 → 4. Después aparece la pantalla «ELEGIDO 4 UBIC A-01-04».
- Bytes recibidos por el host en las dos páginas: `ESC O B | ESC O B | ESC O A | ESC O B | ESC O B | \r`. No llega ningún texto de fila.
- `node --check` en verde para `app.js`, `modern.js`, `web_trf_parser.js`, `velocity-shim.js`.

2026-12-02, host real en 127.0.0.1:23, menú «Selecciona el branch» (DECCKM apagado):
- Sonda Telnet directa: `ESC O B` no mueve la flecha. `ESC [ B` la baja a V4_0_DEVELOP.
- `tmp/arrows/cdp_real.py` (Chrome → `/modern` → backend → host): ↓ baja a V4_0_DEVELOP y ↑ vuelve a V3_2_DEVELOP. Registro: `host <- b'\x1b[B'`, `host <- b'\x1b[A'`.
- `arrow_sequence`: auto sin DECCKM → `ESC [ B`; auto con DECCKM → `ESC O B`; `ss3` y `csi` fuerzan el formato. `py_compile` y `--help` en verde.

2026-12-02, verificación antes del commit (código final, después del cambio del backend):
- Sintaxis en verde: `node --check` en los 4 scripts, `py_compile` y `--help`. `velocity_table_pares.javascript` no ha cambiado.
- `cdp_lists.py` contra el host falso (ahora acepta CSI y SS3): en `/` y `/modern` el resaltado pasa 1 → 3 → 2 → 4 y luego aparece «ELEGIDO 4». Bytes: `ESC[B | ESC[B | ESC[A | ESC[B | ESC[B | \r`.
- Control negativo: con el host falso solo en SS3, la misma prueba falla (el resaltado se queda en la fila 1 y no llega Enter). La prueba detecta un host que no entiende las flechas.

## Next
Commit pendiente de decisión del usuario.

## Related

- [Renderizadores: robustez, fidelidad y limpieza](renderers-hardening.md) — su regresión reutiliza la prueba de listas de esta página
- [/modern v2: interfaz de almacén + lanzador de bandeja](modern-v2-warehouse-ui.md) — conserva el contrato: toque = flechas al host
- [Modern2 — Listas y pantallas del host real](modern2-listas-host-real.md) — L1 y H4: las listas en /modern2
- [Host RF de pruebas y lecciones de diciembre de 2026](../host-rf-de-pruebas.md) — cómo entrar en el host real
