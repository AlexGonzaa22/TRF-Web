---
author: AlejandroGonzalez
branch: main
status: done
---

# Renderizadores: robustez, fidelidad y limpieza

## Intent
Mejorar `velocity-shim.js` y `web_trf_parser.js`. El usuario eligió robustez, fidelidad del parser y limpieza (2026-12-03).
`velocity_table_pares.js` no se toca: solo cambia cómo lo ejecuta el shim.

## Hallazgos
1. **ESC del pie en `/` envía NUL + ESC.** Velocity crea el botón con `{hex:001B}`. En Velocity, `{hex:XXXX}` es un carácter de 4 dígitos. El shim lo mandaba como bytes (`00 1B`) y el host recibía `\x00\x1b`.
2. **Pantalla en blanco si el script falla.** `WebScreen` vacía `#screen` y luego `WLEvent.emit` llama al script. Una excepción deja la pantalla vacía o a medias. Lo mismo pasa en `/modern` si `WebTRFParser.render` lanza un error.
3. **Foco pendiente heredado.** `pendingFocus` es global. Si un pintado falla, el siguiente puede enfocar un campo viejo.
4. **Botones falsos en `/modern`.** En menús `MU#` y listas `L2#`/`L3#`, el pie va directo al parser de teclas. Un aviso como `@Ubicacion 3 no existe` crea un botón `3-no existe` que envía F3. Velocity trata `@`/`#` como mensaje.
5. **Limpieza.** `render()` modifica el objeto `options` de quien lo llama. Las filas mágicas 0/1-10/11 están repetidas. Estilo mezclado (clases y prototipos). `RF.sendCommand` depende de `this`.

No es un fallo: filas 0 = cabecera, 1-10 = cuerpo, 11 = pie es el formato del host. Velocity usa lo mismo.

## Scope
- `frontend/velocity-shim.js`: hex de 4 dígitos, `emit` con try/catch por handler, reinicio de `pendingFocus`, limpieza.
- `frontend/app.js`: si el script Velocity falla, pinta la pantalla en bruto y muestra un aviso.
- `frontend/web_trf_parser.js`: un único pie (`@`/`#` = mensaje) en todas las pantallas, respaldo en bruto si falla, constantes de filas, sin modificar `options`.
- Fuera de alcance: mover el último campo al pie (comportamiento Velocity), toque en listas con N flechas, `row/col` ignorados por el backend.

## Checklist
- [x] ESC del pie en `/` envía solo `\x1b` al host. Prueba: bytes del host falso.
- [x] `{F3}` y texto siguen igual. Prueba: bytes del host falso.
- [x] Error en un handler de `ParseScreen` → vista en bruto + aviso, sin pantalla en blanco. Prueba: CDP.
- [x] Error en `WebTRFParser.render` → vista en bruto. Prueba: CDP.
- [x] `/modern`: pie `@...3...` en `MU#` y `L2#` es mensaje, sin botón. Prueba: CDP.
- [x] Listas L2/L3 siguen funcionando (↑/↓/toque). Prueba: `cdp_lists.py`.
- [x] `node --check` en verde. `velocity_table_pares.js` sin cambios.
- [x] `index.html` carga `velocity_table_pares.js`. El renombrado ya estaba en staging y `/` daba 404 en el script.

## Evidence
2026-12-03. Host falso `tmp/renderers/fakehost.py` (:2325) + backend (:8079) + Chrome sin interfaz `tmp/renderers/cdp_probe.py`. Resultado en `tmp/renderers/probe_final.json`.
- `/` y `/modern`: botón ESC + botón F3 → host recibe `\x1b | \x1bOR`.
- `/`: handler que lanza error → `pre.rf-raw` + aviso «Error al pintar la pantalla: vista en bruto». Sin el handler → 1 campo, aviso oculto.
- `/modern`: `MU#` con pie `@Ubicacion 3 no existe` → 2 opciones, 0 botones, mensaje. `L2#` con `@Error 5 en lectura` → 0 botones, mensaje.
- `/modern`: `createElement` forzado a fallar → `render()` devuelve false y pinta `PR#X\nhola` en bruto.
- **Control negativo** (mismos 3 archivos en HEAD): ESC → `\x00\x1b`; sin respaldo en bruto; 1 botón falso en menú y lista; el parser propaga la excepción.
- Regresión `tmp/arrows/cdp_lists.py`: `/` y `/modern` resaltado 1 → 3 → 2 → 4, «ELEGIDO 4», bytes `ESC[B | ESC[B | ESC[A | ESC[B | ESC[B | \r`.
- `node --check` en verde (4 scripts), `py_compile` en verde. sha256 de `velocity_table_pares.js` = HEAD `.javascript` (`40af798d…8879`).
- Revisor independiente (lente de corrección): 0 defectos. Un detalle menor corregido: el aviso de error del host ya no se oculta tras un fallo de pintado.
- `rsc risk` no respondió (timeout 120 s); nivel estimado a mano: 1.
- Docs vivas actualizadas al nombre `.js`: AGENTS.md, README.md, REVIEW.md, constitution.md.

Verify por tarea, 2026-12-03, antes del commit:
- tests: PASS — sonda CDP + control negativo + regresión de listas (la regresión se pasó antes del último ajuste del aviso, que solo toca la rama de respaldo).
- build: PASS — `node --check` x4, `py_compile`, `--help`.
- seguridad: SUSTITUIDA — revisión manual del diff, sin sinks nuevos (`innerHTML`/`eval`); no hay herramienta de auditoría. No detecta fallos fuera de esos patrones.
- trazabilidad: PASS — cada comportamiento está en el checklist.

## Next
Commit hecho (2026-12-03). Pendiente: probar ESC en `/` contra el host real.

## Related

- [Listas L2/L3: flechas y toque](list-arrows.md) — prueba de listas usada como regresión
- [Operario: conservar lo tecleado y aviso de error](operator-input-and-alerts.md) — siguiente cambio sobre los mismos archivos
- [TRF-Web — Constitution](../sdd/constitution.md) — reglas sobre el script Velocity congelado
