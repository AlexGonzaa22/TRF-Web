---
type: verification
title: Verification — frontend-polish-2 — 2026-12-02
description: Evidence-backed verdict for frontend-polish-2 (text scale, connection dot, copy screen) measured on the staged commit snapshot.
tags: [sdd, verification]
timestamp: 2026-12-02T18:00:00Z
topic: sdd
slug: frontend-polish-2
source_state: b5e5aac + staged polish-2 snapshot (dirty; list-arrows fix excluded from the index)
---

# Verification — frontend-polish-2 — 2026-12-02

Mode: pre-commit, on the exact staged content (`git checkout-index` → `tmp/snap1/`), served by the snapshot's own backend on :8078 against the real local host.

## Stack gate (config.yaml `testing.commands.verify`)
- `node --check` app.js, modern.js, web_trf_parser.js, velocity-shim.js → PASS
- `py_compile backend/main.py` → PASS; `main.py --help` → PASS
- `velocity_table_pares.javascript` unchanged vs HEAD → PASS (sha256 `40af798d…8879`)

## Task done-checks
- [x] T001 text scale — CDP on `/` and `/modern`: default `--rf-scale` 1 (16px) → "Texto +" 1.25 (20px); clamps 1.5 / 0.8; persists after reload; invalid stored value → 1; smallest menu item 44px (`/`) / 54px (`/modern`).
- [x] T002 connection dot — `is-live` after a frame; `aria-hidden=true`; `is-reconnecting` right after socket close; `is-live` again after reconnect.
- [x] T003 copy screen — with document focus: toast "Copiado ✓" on both pages, clipboard holds the live screen ("Selecciona el branch: … V3_2_DEVELOP …").
- [x] T004 syntax gate + frozen file + this record.

## Capas no ejecutadas
- **NO-APLICA** — unit tests, lint, types: the project has no runner (config `testing.runners: []`).
- **SUSTITUIDA** — copy on a real phone over plain HTTP LAN: headless Chrome with focus emulation ran instead. Cannot detect a mobile browser rejecting both the Clipboard API and the `execCommand` fallback.

## Hallazgos descartados
- "Copy fails: toast says «Error al copiar»" (first CDP run) — dismissed: `writeText` rejected with `NotAllowedError: Document is not focused` (headless page has no focus). With `Emulation.setFocusEmulationEnabled` the same build shows "Copiado ✓" and the clipboard round-trips (`tmp/split/copy_probe.py`).

## Rollback plan
- `git revert <polish-2 commit sha>`; frontend-only, no backend/wire/data change.

## Verdict: PASS — ready to commit; live phone check of copy remains with the operator.

## Related

- [Spec — Frontend polish 2](../specs/frontend-polish-2.md) — criterios de aceptación que se comprueban
- [Plan — Frontend polish 2](../plans/frontend-polish-2.md) — plan
