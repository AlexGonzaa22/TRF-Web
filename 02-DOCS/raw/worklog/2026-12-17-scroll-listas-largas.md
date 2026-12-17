# Bitácora — scroll en listas largas (/modern)

## 2026-12-17 — Permitir scroll en cualquier pantalla

**Petición:** permitir scroll en cualquier pantalla; si hay muchos componentes
(p. ej. una lista larga), poder hacer scroll en vez de obligar a usar las
flechas de dirección del host.

### Cambios

- `frontend/modern/modern.js` — flechas ▲/▼: si el contenido de `#screen`
  desborda (`scrollHeight > clientHeight`), la flecha hace scroll (80 px,
  smooth) en vez de enviarse al host. Sin desborde, el comportamiento
  anterior se mantiene (flechas al host para mover la selección).
- `frontend/modern/web_trf_parser.js` — `renderSelectionList()` ya no se
  limita a las filas 1–10 (`BODY_LAST`): renderiza todas las filas con
  contenido hasta el final de la pantalla (nuevo helper `bodyLast()`).
  Antes una lista de 20+ elementos se truncaba a 10 y nunca desbordaba.
- `tests/fakehost.py` — la lista L2# ahora tiene 24 elementos para probar
  el desborde en pruebas.

### Verificación (Playwright, 412×860 táctil)

- Lista larga (24 filas): desborda ✓, flecha ▼ hace scroll ✓, rueda/dedo hace
  scroll ✓ (`.m-screen` ya tenía `overflow-y:auto`).
- Pantalla sin desborde (menú): las flechas siguen yendo al host ✓.
- `node tests/parser_selftest.js` OK; `tests/ui_smoke.py` completo OK.

### Notas

- El scroll táctil (dedo/rueda) ya funcionaba en todas las pantallas; lo que
  bloqueaba era que las flechas del teclado físico/proxy siempre se enviaban
  al host en modo lista.
- La selección la sigue poseyendo el host: el scroll no la cambia.