# Harness decisions

- Accepted plan `19e92c683bbb1584b5afda8cbb3c766f5f7522f8b52686fbfe0f984f2c7e00b8`.
- Project kind: software.
- SDD: selected.
- 2026-12-02 — Analyze gate `frontend-quality-pass`: user decided `/modern` is in scope and approved fixing F2–F5; gate flipped BLOCKED → PASS. Detail: `02-DOCS/wiki/sdd/decisions.md` (entry 2026-12-02) and worklog `02-DOCS/raw/worklog/2026-12-02-frontend-quality-pass.md`.
- 2026-12-02 — New SDD pass `frontend-polish-2` opened: scope approved by the user ("Mis 3 (recomendado)") = text scale + connection-status dot + copy screen (all frontend-only, additive; no backend/wire/frozen-file change). Spec written + `clarified`; plan + implementation deferred (day closed, session saved). Detail: `02-DOCS/wiki/sdd/decisions.md` (entry 2026-12-02, frontend-polish-2) + worklog `02-DOCS/raw/worklog/2026-12-02-frontend-polish-2.md`.
- 2026-12-02 — Implementation `frontend-quality-pass`: T001–T005 complete + committed (Spanish copy, WCAG contrast/tokens, ≥44px touch + safe-area, connection state machine + send gate on `/` + `/modern`); T006/T007 static verification + verify commands committed. Live pass (AC3/AC4/AC7/AC9 + persistence) is the operator's warehouse-floor step — run NOT closed until it is green. Detail: `02-DOCS/wiki/sdd/decisions.md` (entry 2026-12-02, implementation), progress `02-DOCS/wiki/sdd/progress/frontend-quality-pass.md`, worklog `02-DOCS/raw/worklog/2026-12-02-frontend-quality-pass.md`.
