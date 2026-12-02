# Verification — frontend-quality-pass

> Source of truth for the spec's acceptance evidence. T001 writes the baselines
> (below); T006 fills the per-AC table (later). Append-only: never rewrite rows,
> add new dated entries when a check is re-run.

## Baselines (T001 — 2026-12-02, commit `cf77941`)

### Frozen file (AC8)

```text
40af798d367fac61a681e20fa02cf0d306fd84f9504b6da18bd8a3f5816a8879  frontend/velocity_table_pares.javascript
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

## Per-AC results (T006 — to be filled)

| AC | Criterion (short) | Page | Result | Evidence |
| --- | --- | --- | --- | --- |
| AC1 | Spanish UI, no English text | `/` + `/modern` | — | — |
| AC2 | Touch targets ≥44×44 px | `/` + `/modern` | — | — |
| AC3 | Session survives <60 s drop | both | — | — |
| AC4 | No queued/sent input while down | both | — | — |
| AC5 | No re-render per keystroke | both | — | — |
| AC6 | Raw view #000/#33ff33 both themes | both | — | — |
| AC7 | F1–F8/Escape/arrows/Tab/Enter/Backspace | both | — | — |
| AC8 | Velocity file byte-identical | legacy | — | — |
| AC9 | Safe-area offsets | both | — | — |
| AC10 | Contrast, focus ring, read-only | both | — | — |

## Re-checks (append as tasks close)

| Date | Task | Check | Result |
| --- | --- | --- | --- |
| 2026-12-02 | T001 | baselines recorded (above) | PASS |
