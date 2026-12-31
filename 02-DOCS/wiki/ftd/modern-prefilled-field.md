---
author: AlejandroGonzalez
branch: main
status: done
---

# /modern y Velocity: el campo rellenado por el host se reenviaba ("Pedido no existe")

## Intent
En «Seleccionar Pedido» se elige el pedido con F1 y el host rellena `Numero [000050]`. En la vista de terminal basta con pulsar Enter. En `/modern` el pedido no se reconocía.

Causa, sacada del log `--debug-io` del host real (2026-12-17): `/modern` enviaba el valor del input completo (`000050\r`). El host añade lo tecleado a su propia copia del campo y lee `000050000050`; lo borra con 12 espacios y responde `Pedido no existe`.

## Scope
- `frontend/modern/web_trf_parser.js`: nueva función pura `submitMessage(value, hostValue)`. Si el valor no cambia, envía solo ENTER. Si se ha añadido texto, envía solo lo añadido más submit.
- `frontend/modern/modern.js`: «Aceptar» de la barra y el escáner usan esa misma función.
- `tests/parser_selftest.js`: casos nuevos.
- `AGENTS.md`: contrato actualizado.
- `frontend/velocity-shim.js` (2026-12-18): el Enter de `Field` en la vista Velocity (`/`) aplica la misma regla. No se toca `velocity_table_pares.js`.
- `modern2/` ya traía el arreglo.

## Checklist
- [x] Valor rellenado sin cambios → solo ENTER. Prueba: selftest + Playwright con la pantalla real.
- [x] «Aceptar» de la barra, igual. Prueba: Playwright.
- [x] Campo vacío tecleado → `65464` + submit, como antes. Prueba: Playwright.
- [x] La prueba falla con el código anterior. Prueba: `git stash` → envía `"000050"`.
- [x] Velocity (`/`): Enter sobre el valor rellenado → solo ENTER; añadir «12» → `12`; campo vacío → `65464`. Prueba: Playwright con la pantalla real (2026-12-18).
- [x] Velocity: la prueba falla con el código anterior. Prueba: `git stash` → envía `"000050"`.
- [x] Velocity validado contra el host real. Prueba: confirmación del usuario («probado en host real y funcionando», 2026-12-18).
- [x] Validado contra el host real. Prueba: confirmación del usuario («Ya funciona», 2026-12-17).

## Evidence
2026-12-17. Se inyectó la pantalla del log en `/modern` (`rfSocket.onmessage`), con el backend y el host falso detrás:
- Enter en el campo rellenado → `{"type":"key","name":"ENTER"}`. «Aceptar» → igual.
- Añadir «12» → `{"type":"text","text":"12","submit":true}`. Campo vacío «65464» → `{"type":"text","text":"65464","submit":true}`.
- Con el código anterior: `{"type":"text","text":"000050",...}`, igual que en el log real.
- `node tests/parser_selftest.js` OK. `node --check` OK.

## Next
- Validado con el host real.
- Pendiente: un valor rellenado que se **edita o sustituye** (no solo ampliado) aún se envía entero. Antes hay que comprobar si el host acepta borrar con BACKSPACE (`\x7f`).

## Related

- [/modern2: parser sin prefijos, pantalla a plantilla](modern2-template-parser.md) — /modern2 ya traía el mismo arreglo (etapa 1)
- [Harness decisions](../harness/decisions.md) — por qué se envía solo lo añadido
- [Host RF de pruebas y lecciones de diciembre de 2026](../host-rf-de-pruebas.md) — cómo entrar en el host real
