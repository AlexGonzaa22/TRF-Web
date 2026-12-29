---
type: verification
title: Verificación — rsc-harness-5
description: Evidencia de los criterios de aceptación de la actualización del harness rsc a 5.1.6.
tags: [sdd, verification, harness]
timestamp: 2026-12-29T00:00:00Z
topic: sdd
slug: rsc-harness-5
---

# Verificación — rsc-harness-5

Spec: [rsc-harness-5](../specs/rsc-harness-5.md). Commit verificado: `2316c05`.
Ejecutado el 2026-12-29 en el contenedor de la sesión (Linux).

| # | Criterio | Resultado | Evidencia |
|---|---|---|---|
| 1 | El chequeo de salud responde sano en 5.1.6 | ✅ | `rsc@5.1.6 doctor` → `Harness health: healthy` · `Onboarding readiness: ready` · `Scope project : … (5.1.6)` |
| 2 | Ningún archivo de backend, frontend ni tests cambia | ✅ | `git show --name-only 2316c05` filtrado por `backend/`, `frontend/`, `tests/` → 0 archivos |
| 3 | Secciones de proyecto de `AGENTS.md` idénticas | ✅ | `git diff 2316c05^ 2316c05 -- AGENTS.md` → vacío (el commit no toca el archivo) |
| 4 | Clon limpio + sincronización → sano y sin archivos modificados | ✅ | `git clone` del commit, `rsc@5.1.6 sync --target claude`, `doctor` → `healthy` (5.1.6); `git status -s` → 0 líneas |
| 5 | Subir una rama de riesgo alto (secretos/autenticación) sin spec se rechaza | ✅ | `git push` de esta rama antes de existir la spec → rechazado: «Branch "claude/trusting-einstein-a5rpy3" is risk tier 2 (harness, secrets, auth) … No spec in 02-DOCS/wiki/sdd/specs/ is linked to …». `rsc risk --base origin/main` → `tier 2`, `classes: auth, default, docs, harness, secrets` |

## Qué cambió en el repositorio
- `.rsc.json`: `catalogVersion` 4.2.2 → 5.1.6.
- `.gitignore`: `.rsc/`, `.worktrees/` y los enlaces de skills, agentes y comandos pasan a ser locales de máquina.
- 1227 archivos dejan de versionarse (suposición validada al aprobar la spec): el contenido de `.rsc/` (604 eran copias de seguridad) y los enlaces de `.claude/`.
- `.claude/settings.json` y `.claude/rsc-bootstrap.mjs` actualizados; `CLAUDE.md` nuevo (apunta a `AGENTS.md`).

## Corrección tras la revisión (2026-12-29)
La primera versión del criterio 5 decía «una rama que toca el harness». El
revisor de tests lo refutó: en un clon de prueba, un commit que solo toca
`CLAUDE.md`, sin spec, pasa el control (`.rsc/asdd-gate.mjs`: una rama cuyas
clases de riesgo son solo `harness` devuelve «permitido»). Criterio y
evidencia corregidos arriba.

## Hallazgos de la revisión de tres agentes
| Lente | Hallazgo | Qué se hizo |
|---|---|---|
| tests | Criterio 5 falso (bloqueante) | Corregido en spec y aquí |
| corrección | Filas de lista con «F1-…», «F2 …» o «ESC» se tomaban por teclas y desaparecían | Corregido: las filas 1–10 nunca se descartan; desde la 11 solo es pie lo que empieza como tal. Test en `modern2_list.py` |
| corrección | Un mensaje `@` en las filas 1–10 de una lista desaparecía | Corregido por la misma regla; mismo test |
| corrección (nota) | Un clon existente que traiga el cambio pierde `.rsc/` hasta sincronizar; con archivos de `.rsc` modificados en local el `pull` aborta | Sin resolver: riesgo aceptado en la spec; el aborto queda anotado abajo |
| seguridad | El compartido automático publicaba la documentación en un repo público | Apagado (`rsc knowledge-sync off`); la rama ya subida sigue ahí |
| seguridad (nota) | La auto-aprobación de `git push` cubre PowerShell y no pide confirmación para `--delete`/`--mirror` | Sin tocar: es configuración generada por el harness |
| seguridad (nota) | El auto-actualizador de rsc puede instalar la última versión de la misma serie, así que el 5.1.6 no queda fijo | Sin tocar; anotado |
| tests | La medición de contraste no veía campos, placeholders ni opacidad | Corregido; control negativo comprobado |
| tests | El host simulado rompía el pie de lista de `/modern` | Corregido: pie de vuelta en la fila 11 |
| tests (nota) | El lint de tokens no veía `font:` abreviado ni `calc()` sin escala | Corregido |

## Sin comprobar
- Un `git pull` real sobre un clon existente (alexia, LAPTOP-SIS01): puede abortar si hay archivos de `.rsc/` modificados en local.
- Sincronización en Windows (alexia, LAPTOP-SIS01): la prueba del clon limpio se hizo en Linux. En Windows los enlaces de skills dependen de cómo los cree rsc allí.
- Convivencia con la otra sesión que hace commits en `/modern2`.

## Pendiente fuera de este ciclo
- Tres comandos de sesión (guardar, reanudar, aprender) sin skill detrás (decisión diferida en la spec).
