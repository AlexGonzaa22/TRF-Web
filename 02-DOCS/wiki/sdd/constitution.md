---
type: constitution
title: TRF-Web — Constitution
description: Non-negotiables of the RF Telnet web bridge; ratified via the constitution phase.
tags: [sdd, constitution]
timestamp: 2026-12-02T07:50:47Z
topic: sdd
status: ratified
version: v1.0.0
---

# TRF-Web — Constitution

> **v1.0.0 — ratificada el 2026-12-02.** Creada a partir del borrador de `rsc onboard`,
> completada con la entrevista de la fase `constitution` y activada con el sí explícito del usuario.

## Known facts (from onboarding)

- Goal: Browser bridge exposing a warehouse RF Telnet terminal (Ivanti Velocity) to web operators, preserving the existing Android Velocity customization
- Project kind: software · software scope: growing
- How code changes land: straight on the default branch (`--workflow main`).
- Stack evidence: Python backend (requirements.txt) + vanilla JS frontend (no build step).

## 1. Stack canon

1. **Stack is fixed.** Backend: Python 3 with FastAPI, Uvicorn (standard) and `pyte`. Frontend: vanilla JS + CSS with no build step, no framework. Adding a framework, build pipeline or package manager requires a decision recorded in `decisions.md` first.

## 2. Quality bar

2. **Every change passes the syntax gate.** `node --check` on each edited browser script (`app.js`, `velocity-shim.js`), `python -m py_compile backend/main.py` and `python backend/main.py --help` must pass. (No linter, no test suite — ratified 2026-12-02 as the "estatus actual" bar.)
3. **Behaviour is validated against the live warehouse host.** A change to rendering, keyboard, Telnet mapping or session logic is verified against the changing live host — never substituted by a static terminal simulation. Evidence (what was checked, what the host showed) is recorded under `02-DOCS/wiki/sdd/verifications/`.

## 3. Conventions

4. **`frontend/velocity_table_pares.js` is never edited.** Browser-specific behaviour changes go into `velocity-shim.js`, `app.js` or `style.css`. Checkable: the file's hash is unchanged in every diff.
5. **Script order in `frontend/index.html` is preserved:** shim → Velocity customization → app client. `app.js` relies on the globals those two scripts define.
6. **Wire protocol stays compatible:** server emits `screen`; browser sends `text`, `key`, `raw`. Key names stay coordinated with `KEYMAP` in `backend/main.py`; changing one side requires changing the other in the same diff.
7. **Terminal assumptions are not changed unilaterally:** 40-column × 25-row defaults and the VT/ANSI byte-stream assumption hold until checked against the actual host (AGENTS.md).
8. **Session semantics are preserved:** one Telnet connection per retained session; a WebSocket disconnect never re-establishes Telnet; shutdown closes retained sessions immediately.

## 4. Branching & shipping

9. **Changes land straight on the default branch** (workflow "main" open, chosen at install). No branch is opened without an explicit request.
10. **Git authorship is the human's.** Commits and PRs are authored by the responsible person; no AI `Co-Authored-By`, no "generated with" footer. (Fixed principle.)
11. **Decisions are logged.** Every significant decision is appended to `02-DOCS/wiki/sdd/decisions.md` with date, options considered and the why. (Fixed principle.)

## 5. Security & privacy floor

12. **No secret ever enters source, README, logs or tests.** `RF_TELNET_PASS` / `--telnet-pass` values are not printed, committed or asserted; session-ID lifecycle diagnostics may exist, credential values never.
13. **Untrusted networks are never served plain.** Exposure outside a trusted LAN requires TLS via a reverse proxy and `RF_ACCESS_TOKEN`; plain Telnet and credentials are never exposed to untrusted networks (AGENTS.md / README).

## 6. UX / accessibility floor

14. **Touch + keyboard floor.** Every control is operable with one finger on Android (mobile browsers, including the soft-keyboard proxy flow), and the keyboard path (F1–F8, Escape, arrows, Tab/Enter/Backspace) works in a desktop browser. A control reachable only by mouse, or a key binding removed without a replacement, violates this principle.

## 7. Performance

15. **No new budget; no regression in the render model.** The current model renders on the `RF_SETTLE_MS` idle snapshot and keeps live toggling without reconnect. A change that introduces a full re-render per keystroke, or drops the retained-session model, is a violation. No explicit ms budget is defined (ratified 2026-12-02).

## 8. Knowledge & decisions

16. **SDD artifacts are indexed.** Specs, plans, verifications and decisions live under `02-DOCS/wiki/sdd/` and are indexed in `02-DOCS/wiki/index.md` (the Knowledge map). The root `CLAUDE.md` is never edited from SDD phases.

## Definition of Done (the merge bar `verify` runs against)

- [ ] `node --check` passes on every edited browser script.
- [ ] `python -m py_compile backend/main.py` and `--help` pass.
- [ ] `frontend/velocity_table_pares.js` is byte-identical to before (principle 4).
- [ ] Wire message types and `KEYMAP` stay in sync if either was touched (principle 6).
- [ ] No credential value in the diff, logs or tests (principle 12).
- [ ] Behavioural change validated against the live host, evidence in `verifications/` (principle 3) — or a `review-after` entry if not yet possible.
- [ ] Touch + keyboard floor intact on the touched paths (principle 14).
- [ ] No re-render-per-keystroke, no Telnet re-establishment on WS loss (principles 8, 15).
- [ ] Decision logged in `decisions.md` if the change was non-obvious (principle 11).
- [ ] Artifact indexed in `02-DOCS/wiki/index.md` (principle 16).

## Amendment log (append-only)

| Date | Version | Change | Why |
|------|---------|--------|-----|
| 2026-12-02 | draft | Draft generated by `rsc onboard`. | The SDD floor needs a constitution; ratification is the `constitution` phase's. |
| 2026-12-02 | v1.0.0 (draft) | Completed sections 1–8 + Definition of Done from the constitution interview (quality bar = "estatus actual"; UX floor = touch + keyboard; no perf budget; security = AGENTS.md rules). | Phase `constitution` ran the interview; user answered the four principle-changing questions. |
| 2026-12-02 | v1.0.0 (ratified) | User ratified; `status: draft` → `status: ratified`. Takes effect. | Ratification gate of the `constitution` phase. |

## Related

- [Decisions log (append-only)](decisions.md) — registro de decisiones, incluida la entrevista de esta constitución
