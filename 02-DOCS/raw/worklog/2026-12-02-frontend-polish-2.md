# Worklog — 2026-12-02 · frontend-polish-2

## What happened today

- Opened a second, small visual/UX pass on TRF-Web, scoped by the user
  ("Mis 3 (recomendado)"). The three approved features, all frontend-only and additive:
  1. **Tamaño de texto** — A−/A+/normal, persisted per browser (`rf_text_scale`), on both
     renderers (`/` and `/modern`).
  2. **Punto de estado de conexión** — glanceable: green pulse on a live `screen` frame,
     amber while reconnecting, red on error; quiet when idle (no permanent chrome).
  3. **Copiar pantalla** — one-tap copy of the current screen text to the clipboard
     (`navigator.clipboard` + `execCommand('copy')` fallback for plain-HTTP LAN).
- Grounded against the live app (`http://127.0.0.1:8000`) via the CDP screenshot method
  (`tmp/cdp_shot.py`): both `/` and `/modern` render correctly. The Telnet target is an
  **Ubuntu login (LAPTOP-SIS01), not the WMS**, so WMS-specific screens (L2/L3 lists,
  F-key flows) can't be validated today — but the three features are UI-level and are
  verifiable on the stable login screen + code.
- Wrote the spec `02-DOCS/wiki/sdd/specs/frontend-polish-2.md` (4 questions + out-of-scope
  + 7 ACs) and closed the clarify step:
  - Indicator re-framed from "stale" to **socket-state**: a static, waiting screen
    legitimately produces no frames (the backend re-sends `screen` only on host change),
    so flagging "no recent frame" as an error would false-positive on every idle screen.
  - Text scale = **font-sizes only** (`--rf-scale` + `calc()`), not page `zoom` — `zoom`
    would scale layout/widths too (overflow a narrow phone, misplace the fixed menu) and
    break the pass-1 44px touch floors.
  - Copy = `navigator.clipboard` + `execCommand('copy')` fallback.
- Saved the session (`npx @ericrisco/rsc memory save`) and closed the day.

## State at close

- Spec `frontend-polish-2`: **clarified** (on disk, untracked).
- **No feature code written yet** — ASDD new-feature gate: spec + plan must exist and be
  approved before any feature code.
- Decisions recorded in `02-DOCS/wiki/sdd/decisions.md` +
  `02-DOCS/wiki/harness/decisions.md`; spec added to `02-DOCS/wiki/index.md`.
- Session metadata saved to `.rsc/memory/sessions/claude--a5271e0c-….json` (git + SDD
  ledger metadata only; no conversation/file content).

## Next (fresh session)

1. **Plan** — `02-DOCS/wiki/sdd/plans/frontend-polish-2.md`: task table with one task per
   feature + a verify/close task. Constraints: additive only; the dot reads state (never
   triggers a connection); text scale is the single `--rf-scale` consumer; the copy
   helper is the single clipboard path.
2. **Implement** inline (no subagents — session constraint) on `/` and `/modern`:
   - **F1 text scale:** `style.css` + `modern.css` convert explicit `px`/`clamp()`
     font-sizes to `calc(<base> * var(--rf-scale, 1))`; add `html { font-size:
     calc(16px * var(--rf-scale, 1)) }` so the app.js inline `font: inherit` menu items
     scale too. Add "Texto −/+/normal" menu items in `app.js` + `modern.js`; steps
     0.8 / 1.0 / 1.25 / 1.5; persist `rf_text_scale` in `localStorage`.
   - **F2 connection dot:** `style.css` `.rf-conn-dot` + `@keyframes rf-conn-pulse`
     (green pulse on frame via class retrigger + reflow; amber `.is-reconnecting`; red
     `.is-error`; hidden base). In `app.js` + `modern.js`, create the dot (`aria-hidden`),
     `setConnDot()` from `setState`, `pulseConnDot()` on each `screen` frame. No
     connection logic, no retry timers.
   - **F3 copy:** "Copiar pantalla" menu item in both; read `latestScreen.rows` (app.js) /
     `latestSnapshot.rows` (modern.js), join with `\n`; `navigator.clipboard` →
     `execCommand` fallback; brief "Copiado ✓" / "Sin pantalla aún" / "Error al copiar".
3. **Verify:** `node --check frontend/app.js frontend/modern.js`; frozen Velocity file
   sha256 = `40af798d…a8879`; CDP screenshots (scale 1.0 vs 1.25, dot amber + green pulse,
   copy confirmation) → `02-DOCS/wiki/sdd/verifications/frontend-polish-2-2026-12-02.md`.
4. **Close:** progress ledger + decisions + index + commit on `main` (OPEN, no branch).

## Cleanup (optional, when convenient)

- Throwaway `tmp/` artifacts: `cdp_shot.py`, `ws_probe.py`, `legacy-dark.png`,
  `modern-dark.png`, `prof/`, `prof2/`.
- Untracked harness files left intentionally: `.claude/settings.json` (token-efficiency
  hook), `.claude/hooks/`, `.claude/skills/token-efficiency/`, `.rsc/*`.
