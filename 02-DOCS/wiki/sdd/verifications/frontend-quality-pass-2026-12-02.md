# Verification — frontend-quality-pass

> Source of truth for the spec's acceptance evidence. T001 writes the baselines
> (below); T006 fills the per-AC table (later). Append-only: never rewrite rows,
> add new dated entries when a check is re-run.

## Baselines (T001 — 2026-12-02, commit `cf77941`)

### Frozen file (AC8)

```text
40af798d367fac61a681e20fa02cf0d306fd84f9504b6da18bd8a3f5816a8879  frontend/velocity_table_pares.js
```

Re-check command: `sha256sum frontend/velocity_table_pares.javascript` — must equal
the value above after every code task (T005, T006).

### Syntax gate (config.yaml `testing.commands.apply` — Node v20.12.2)

| File | `node --check` | Exit |
| --- | --- | --- |
| `frontend/app.js` | OK | 0 |
| `frontend/velocity-shim.js` | OK | 0 |
| `frontend/web_trf_parser.js` | OK | 0 |
| `frontend/modern.js` | OK | 0 |

Baseline: all four scripts parse clean before this pass touches them.

## Per-AC results (T006 — static evidence 2026-12-02; live pass pending operator)

| AC | Criterion (short) | Page | Result | Evidence |
| --- | --- | --- | --- | --- |
| AC1 | Spanish UI, no English text | `/` + `/modern` | PASS | English UI patterns → 0 in app.js/modern.js (T002); Spanish labels present per file; tab titles "Terminal RF" / "Terminal RF · Moderno" |
| AC2 | Touch targets ≥44×44 px | `/` + `/modern` | PASS (device confirm pending) | 7 `min-height:44px`/`clamp(44px,…)` floors (style.css:145/161/190, modern.css:23/40/62/84) + 2 inline 44×44 menu toggles; width 100%/flex:1 for single items; height-only fallback for the multi-action footer (spec #5) |
| AC3 | Session survives <60 s drop | both | PENDING LIVE | code path correct — `rf_session_id` reused on retry, backoff `setTimeout(connect,…)` unchanged; confirm on the live host that a <60 s drop reattaches without re-login |
| AC4 | No queued/sent input while down | both | CODE-VERIFIED (WS-monitor pending) | every send path funnels through `gateActive && readyState===OPEN` (legacy `RF.send`; modern `send()`); `setState` closes the gate and disables `#screen` controls on `reconnecting` — nothing sent, nothing queued |
| AC5 | No re-render per keystroke | both | PASS | render only on a `screen` snapshot (`renderScreen`/`render`); T005 `setState`/`toggleHostControls` fire only on `onopen`/`onclose`, never per key |
| AC6 | Raw view #000/#33ff33 both themes | both | PASS | `.rf-raw` = `#000`/`#33ff33` (style.css:93-94), kept out of the token system, unchanged in both themes |
| AC7 | F1–F8/Escape/arrows/Tab/Enter/Backspace | both | PENDING LIVE | backend `KEYMAP` + client key handlers unchanged; confirm on the live host |
| AC8 | Velocity file byte-identical | legacy | PASS | sha256 `40af798d…a8879` == T001 baseline, re-checked in T005 |
| AC9 | Safe-area offsets | both | CODE-VERIFIED (notch-emulation pending) | `body` inset `env(safe-area-inset-top/bottom)` + fixed-menu own offset + `viewport-fit=cover` in both shells (index.html:5, modern.html:5) |
| AC10 | Contrast, focus ring, read-only | both | PASS | 15/15 contrast pairs; `--focus-ring` `#1a4fbf` ≥3:1 vs field bg; read-only bg/text differ from editable — both themes (T003) |

**Live pass (operator, warehouse floor):** AC3 (drop + reattach, no re-login), AC4
(WS monitor: zero `text`/`key`/`raw` frames during the drop), AC7 (F1–F8/Escape/
arrows/Tab/Enter/Backspace on the host), AC9 (notch emulation, `env()` non-zero),
plus theme-persistence-across-reload and `rf_session_id` surviving `/`↔`/modern`
navigation.

## Re-checks (append as tasks close)

| Date | Task | Check | Result |
| --- | --- | --- | --- |
| 2026-12-02 | T001 | baselines recorded (above) | PASS |
| 2026-12-02 | T005 | frozen-file sha256 re-checked == T001 baseline | PASS |
| 2026-12-02 | T007 | `node --check` ×4 exit 0 · `py_compile` exit 0 · `main.py --help` exit 0 | PASS |

## Related

- [Spec — Frontend quality pass](../specs/frontend-quality-pass.md) — criterios de aceptación que se comprueban
- [Plan — Frontend quality pass](../plans/frontend-quality-pass.md) — plan
- [Progress — frontend-quality-pass](../progress/frontend-quality-pass.md) — registro de tareas
