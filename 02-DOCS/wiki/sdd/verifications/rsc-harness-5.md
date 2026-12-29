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
| 5 | Subir una rama que toca el harness sin spec se rechaza | ✅ | Observado antes de existir la spec: «Branch … is risk tier 2 … No spec in 02-DOCS/wiki/sdd/specs/ is linked to …» |

## Qué cambió en el repositorio
- `.rsc.json`: `catalogVersion` 4.2.2 → 5.1.6.
- `.gitignore`: `.rsc/`, `.worktrees/` y los enlaces de skills, agentes y comandos pasan a ser locales de máquina.
- 1227 archivos dejan de versionarse (suposición validada al aprobar la spec): el contenido de `.rsc/` (604 eran copias de seguridad) y los enlaces de `.claude/`.
- `.claude/settings.json` y `.claude/rsc-bootstrap.mjs` actualizados; `CLAUDE.md` nuevo (apunta a `AGENTS.md`).

## Sin comprobar
- Sincronización en Windows (alexia, LAPTOP-SIS01): la prueba del clon limpio se hizo en Linux. En Windows los enlaces de skills dependen de cómo los cree rsc allí.
- Convivencia con la otra sesión que hace commits en `/modern2`.

## Pendiente fuera de este ciclo
- Tres comandos de sesión (guardar, reanudar, aprender) sin skill detrás (decisión diferida en la spec).
