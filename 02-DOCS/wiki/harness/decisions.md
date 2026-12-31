# Harness decisions

Related: [decisiones SDD](../sdd/decisions.md) · [progreso quality pass](../sdd/progress/frontend-quality-pass.md) · [spec polish 2](../sdd/specs/frontend-polish-2.md) · [valor prellenado](../ftd/modern-prefilled-field.md) · [layout de /modern](../ftd/modern-row-layout.md) · [app Android](../sdd/specs/android-webview-app.md) · [/modern2](../ftd/modern2-mejoras.md)

- Accepted plan `19e92c683bbb1584b5afda8cbb3c766f5f7522f8b52686fbfe0f984f2c7e00b8`.
- Project kind: software.
- SDD: selected.
- 2026-12-02 — Analyze gate `frontend-quality-pass`: user decided `/modern` is in scope and approved fixing F2–F5; gate flipped BLOCKED → PASS. Detail: `02-DOCS/wiki/sdd/decisions.md` (entry 2026-12-02) and worklog `02-DOCS/raw/worklog/2026-12-02-frontend-quality-pass.md`.
- 2026-12-02 — New SDD pass `frontend-polish-2` opened: scope approved by the user ("Mis 3 (recomendado)") = text scale + connection-status dot + copy screen (all frontend-only, additive; no backend/wire/frozen-file change). Spec written + `clarified`; plan + implementation deferred (day closed, session saved). Detail: `02-DOCS/wiki/sdd/decisions.md` (entry 2026-12-02, frontend-polish-2) + worklog `02-DOCS/raw/worklog/2026-12-02-frontend-polish-2.md`.
- 2026-12-02 — Implementation `frontend-quality-pass`: T001–T005 complete + committed (Spanish copy, WCAG contrast/tokens, ≥44px touch + safe-area, connection state machine + send gate on `/` + `/modern`); T006/T007 static verification + verify commands committed. Live pass (AC3/AC4/AC7/AC9 + persistence) is the operator's warehouse-floor step — run NOT closed until it is green. Detail: `02-DOCS/wiki/sdd/decisions.md` (entry 2026-12-02, implementation), progress `02-DOCS/wiki/sdd/progress/frontend-quality-pass.md`, worklog `02-DOCS/raw/worklog/2026-12-02-frontend-quality-pass.md`.

## 2026-12-18/24 — Despliegue, Android y layout de /modern

- **Valor prellenado: enviar solo lo añadido.** Opciones: (a) reenviar el valor completo; (b) borrar primero y reenviar; (c) ENTER si no cambió, si no solo el sufijo añadido. Elegida: **c**. Por qué: el host concatena (log 2026-12-17); (b) requiere teclas de edición del host aún no verificadas. Límite: un valor editado/reemplazado se envía entero (`shortcut:` en `submitMessage`).
- **Caché: `Cache-Control: no-cache` global** en vez de fingerprint de assets. Por qué: no hay build; revalidar por ETag cuesta un 304.
- **ESC en pantalla completa: app Android WebView** en vez de flags de Chrome (no funcionó) o PWA (requiere HTTPS). Spec aprobada `sdd/specs/android-webview-app.md`; Atrás/ESC corto = ESC, mantener = cambiar URL.
- **Layout /modern: una fila de plantilla = una línea**, etiqueta a la izquierda y campo a la derecha, ancho por columnas del host. **Reemplaza** la decisión 2026-12-04 "stacked label-over-field". Validado en host real 2026-12-24.
- **Reparto de vistas:** esta línea de trabajo (Claude) solo toca `/modern`; `/modern2` es de otra sesión (qwen4).

- **2026-12-25 — Reparto de vistas (cambia la entrada anterior):** el usuario indica que Claude pasa a trabajar en `/modern2`. Antes de editar, `git pull` de `main`: qwen4 también ha subido cambios ahí.
