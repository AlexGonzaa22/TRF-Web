---
type: plan
title: Plan — Frontend quality pass (visual + mobile UX + stability)
description: Structure-level implementation plan for the TRF-Web frontend quality pass — components, contracts, flows, per-AC proof, risks.
tags: [sdd, plan]
timestamp: 2026-12-02T00:00:00Z
topic: sdd
slug: frontend-quality-pass
status: draft
---

# Plan — Frontend quality pass

> Spec: [../specs/frontend-quality-pass.md](../specs/frontend-quality-pass.md) · Constitution: [../constitution.md](../constitution.md) · Status: draft
> Last updated: 2026-12-02

## 0. Global Constraints

Every task in this plan carries these verbatim — an isolated implementer sees nothing else:

- **Frozen file:** `frontend/velocity_table_pares.javascript` is never edited; its sha256 must be byte-identical to the pre-change baseline (constitution 4, spec AC8).
- **Script order:** `frontend/index.html` keeps `velocity-shim.js` → `velocity_table_pares.javascript` → `app.js` (constitution 5).
- **Wire protocol:** server emits `screen`; browser sends `text`, `key`, `raw`. `KEYMAP` stays coordinated with `backend/main.py` (constitution 6).
- **Backend:** no backend change for this spec (spec Non-goal). 40×25 and VT/ANSI assumptions untouched (constitution 7). One Telnet connection per retained session; a WebSocket drop never re-establishes Telnet; shutdown cleanup immediate (constitution 8).
- **Copy:** every UI string the operator sees (menu, states, notices) is in Spanish — no English UI text (spec AC1).
- **Contrast:** body text ≥4.5:1 (large text ≥3:1) in both themes; focused editable field ring ≥2px wide with ≥3:1 contrast against the field background; read-only values use a different background-color and text color than editable fields (spec AC10).
- **Touch:** every interactive element ≥44×44 CSS px; text input font size prevents mobile zoom on focus (spec AC2; current field font is 16px — keep it).
- **Raw view:** black background `#000`, green text `#33ff33`, in both themes (spec AC6).
- **Connection states:** only problem states are surfaced (reconnecting, error); connected is implicit — no permanent indicator (spec Non-goals, clarify 2026-12-02). Host-sending controls are truly non-sending during a drop (gate + DOM disabled, not styled); local menu actions stay usable (spec points: suposiciones 2026-12-02).
- **Gesture chains:** the mobile keyboard proxy focus/blur stays synchronous inside its menu button's click handler; `requestFullscreen()` is still called directly from the Fullscreen click handler (AGENTS.md).
- **Syntax gate:** `node --check` on every edited browser script; `python -m py_compile backend/main.py` and `--help` as sanity (constitution 2).
- **Evidence:** live-host validation per constitution 3 lands in `02-DOCS/wiki/sdd/verifications/frontend-quality-pass-<date>.md`.
- **No new assets:** no favicon, PWA manifest, icons, framework, build step or package manager (spec Non-goals, constitution 1).
- **Authorship:** no AI `Co-Authored-By`, no "generated with" footer (constitution 10).

## 1. Context & constraints

- Acceptance criteria that shape the design: spec §Acceptance #1–#10 — all ten. #4 and #6 (result) pin the connection-state design; #2/#9/#10 pin the visual contract; #3/#7 pin what must NOT change.
- Non-functional bars: no render budget, but no regression in the snapshot-driven model (constitution 15); Android soft-keyboard flow is part of the contract (constitution 14).
- Constitution rules in play: 2 (syntax gate), 3 (live-host evidence), 4–8 (frozen file, order, wire, geometry, sessions), 14 (touch+keyboard), 15 (render model).
- Out of scope (from the spec) the design must NOT creep into: host-screen layout, PWA/installability, new menu items, i18n beyond Spanish, wire/KEYMAP changes, metrics, **any backend change**, new assets.

## 2. Architecture

```text
[ app.js — app client ] (INTERNAL, changed)
  socket lifecycle · connection state machine · menu (copy/actions)
  render pipeline (renderScreen) · keyboard capture
      | setState(state) + DOM enable/disable
      v
[ velocity-shim.js — shim ] (INTERNAL, changed)
  WebScreen / Field / Table / Button / Footer DOM components
  RF.* send path = the single send gate
      | RF API — surface unchanged
      v
[ velocity_table_pares.javascript ] (EXTERNAL, FROZEN)
  renders on ParseScreen via the shim; never sees the state machine
      | wire: text / key / raw
      v
[ backend/main.py ] (EXTERNAL, UNCHANGED)
```

- **app.js** (internal) — owns the socket, the connection state machine, the menu, rendering and keyboard; the only place a connection attempt is started.
- **velocity-shim.js** (internal) — owns the DOM components and the send path; enforces the send gate; keeps the `RF.*` API surface identical.
- **style.css** (internal) — owns theming: CSS tokens for both themes, contrast, focus ring, read-only distinction, touch sizing, safe-area offsets; the raw palette stays fixed.
- **index.html** (internal) — page shell: initial status text in Spanish, script order unchanged.
- **velocity_table_pares.javascript** (external, frozen) — consumer of the shim API; byte-identical.
- **backend/main.py** (external, unchanged) — Telnet/WS server.

**Top architectural decision:** the connection state machine lives in `app.js` — the only component that owns the socket — and the shim enforces one **send gate** that every browser→host path funnels through. `app.js` toggles the state and the DOM (enable/disable); the gate is the behavioural backstop so "disabled" means *non-sending*, not merely styled (spec AC4: "truly non-sending, not merely styled disabled").

Why here and not elsewhere: constitution 8 already assigns socket ownership to the app client, and constitution 4 forbids touching the Velocity script — so the gate cannot live in the script and must sit on the path the script calls. Alternatives considered: (a) gate only in the shim — rejected, `app.js` also sends directly (keyboard capture) and would bypass it; (b) enable/disable logic inside the Velocity script — rejected, violates constitution 4.

State model: `connecting | connected | reconnecting | error`. `connected` is the only sending state. Local menu actions (theme, raw, fullscreen, keyboard) do not consult the state — they send nothing.

## 3. Interfaces & contracts

```text
app.setState(state: connecting|connected|reconnecting|error) -> DOM updated
  - transitions: connecting->connected (socket open + first snapshot)
                 connected->reconnecting (socket close)
                 reconnecting->connected (reopen + fresh snapshot)
                 reconnecting->error (session lost; host's own re-entry shows)
                 error->connecting (retry via the existing connect path)
  - invariant: exactly one connection-attempt chain at a time; no new timers
    beyond the existing backoff (constitution 8)
  - invariant: idempotent — setting the same state twice is a no-op
```

```text
shim.sendGate(active: bool) -> void        # set by app.js on state change
shim.RF.send(msg)            -> sent | dropped-silently
  - precondition: gate active AND socket open
  - postcondition(dropped): nothing on the wire, nothing queued, no notice
  - invariant: ALL browser->host paths funnel through the gate —
    RF.send, RF.sendCommand, and the Field Enter-submit
  - invariant: RF.* API surface unchanged; frozen file byte-identical (AC8)
```

```text
app.toggleHostControls(enabled: bool) -> screen fields + buttons enabled/disabled
  - enabled:   fields editable (readOnly cleared as today), buttons live
  - disabled:  DOM disabled/readOnly set — behavioural, not styled (AC4)
  - invariant: local menu items are never disabled by this call
  - invariant: the proxy focus/blur chain and the fullscreen request stay
    synchronous inside their click handlers (AGENTS.md gesture chains)
```

```text
style.css theme tokens (per theme: dark | light)
  - tokens: background, surface, text, accent, field-bg, field-ro-bg,
    field-ro-text, focus-ring
  - contract: text/bg >= 4.5:1 (body), >= 3:1 (large), both themes
  - contract: focus ring >= 2px, >= 3:1 against field background
  - contract: field-ro-* differ from field-* (bg and text)
  - contract: .rf-raw stays #000 background / #33ff33 text in BOTH themes
  - contract: interactive targets >= 44x44 CSS px via padding/min-size,
    without changing the host grid tracks, field widths or the frozen file
  - contract: menu and banners offset by env(safe-area-inset-*) where present
```

## 4. Data model & flow

**Entities**

- **ConnectionState** — enum above; owned by `app.js`; not persisted; per tab.
- **Snapshot** (existing, unchanged) — `rows[25][40]` + `cursor`; the only render input (constitution 15).
- **Persisted settings** (existing, unchanged) — `rf_session_id` in `sessionStorage`, `rf_visual_theme` in `localStorage`; this plan adds no new keys.

**Primary flow** (spec §Behaviour edge: Wi-Fi drop under 60s)

1. Socket closes → `app.js`: `setState(reconnecting)` → banner "Conexión perdida — reconectando…" → `toggleHostControls(false)`.
2. The **existing** `connect()` retry chain proceeds with the existing backoff — no new timer, no second connection path.
3. Reopen (retained session still holds the Telnet connection, grace 60s) → server pushes the current `screen` snapshot.
4. `app.js` renders the snapshot (single `renderScreen` path), `setState(connected)` → `toggleHostControls(true)` → banner hidden.
5. Meanwhile, every tap/keystroke hits the send gate → dropped silently; the banner is the feedback (spec suposición 2026-12-02).

- Consistency boundaries: state transitions are atomic in single-threaded JS; the gate is consulted at send time; enable/disable is applied as one batch per state change.
- Migration impact: none — no backend, no wire change, no schema, no new persisted keys.

## 5. Testing strategy

No test runner exists (`config.yaml`: `strict_tdd: false`, `runners: []`) — the constitution's bar is **static gate + devtools measurement + live-host validation** (principles 2–3). The "levels" here are: static (syntax/hash), measured (dev tools), e2e (live host).

| Acceptance criterion | Level | Asserts | Fakes / mocks |
| --- | --- | --- | --- |
| spec AC1 (Spanish) | static + measured | no English UI literals remain in `app.js`/`index.html` strings the operator sees; menu/state text verified in DOM | live host for runtime state strings |
| spec AC2 (44px) | measured | computed box of every interactive element ≥44×44 CSS px | device emulation in dev tools |
| spec AC3 (session survives) | e2e | Wi-Fi cut <60s and restored: host screen returns, no re-login, input re-enabled | a real Wi-Fi drop (host is real) |
| spec AC4 (nothing sent) | e2e + static | no `text`/`key`/`raw` frames on the WS monitor while dropped; all send paths hit the gate (code trace) | Wi-Fi drop; WS frame monitor in dev tools |
| spec AC5 (no re-render) | static | `renderScreen` stays the single render entry; no per-keystroke render path introduced (code review) | none |
| spec AC6 (raw palette) | measured | computed colors = `#000`/`#33ff33` in both themes | none |
| spec AC7 (keyboard) | e2e | F1–F8, Escape, arrows, Tab, Enter, Backspace behave as before | live host |
| spec AC8 (byte-identical) | static | sha256 of the frozen file == pre-change baseline hash | none |
| spec AC9 (safe area) | measured | computed offsets on menu/banners include `env(safe-area-inset-*)` under notch emulation | device emulation (notch) |
| spec AC10 (contrast) | measured | computed text/bg pairs ≥4.5:1 (≥3:1 large); ring ≥2px ≥3:1; read-only vs editable differ | none |

- **Where the e2e line is:** the live warehouse host. It is the only way AC3, AC4 and AC7 are proven — a static simulation is explicitly forbidden (constitution 3). Evidence per state lands in `02-DOCS/wiki/sdd/verifications/frontend-quality-pass-<date>.md`.
- **What MUST be real:** the Telnet host (AC3/AC4/AC7), and for AC9 a notched phone or faithful notch emulation — computed values, not eyeballing.

## 6. Sequencing & dependencies

1. **Baseline capture** — record sha256 of the frozen file + `node --check` results of all four browser scripts into the verification file — depends on: none — [serial, first]
2. **Spanish copy** — menu labels, status/state strings, initial banner (`app.js`, `index.html`) — depends on: #1 — [parallelizable with #3]
3. **Theming & legibility** — CSS tokens for both themes, contrast, focus ring, read-only vs editable distinction; keep raw palette fixed (`style.css`, `velocity-shim.js` field styling) — depends on: #1 — [parallelizable with #2]
4. **Touch targets & safe area** — ≥44px via padding/min-size, safe-area offsets on menu and banners (`style.css`, `app.js` menu layout) — depends on: #3 (same tokens, same files) — [serial after #3]
5. **Connection state machine + send gate + control toggling** — `app.js` state owner, `velocity-shim.js` gate and enable/disable; Spanish state strings from #2 — depends on: #2, #3 — [serial]
6. **Live-host verification pass** — AC1/AC3/AC4/AC7 against the host; AC2/AC5/AC6/AC9/AC10 in dev tools; re-check AC8 hash; write the verification file — depends on: #2–#5 — [serial, last]

- Parallel candidates (disjoint scope, no shared state): **#2 and #3** — different files and concerns; fan-out via the `parallel` phase is possible.
- Hard ordering: #5 after #2/#3 (it edits both files they just touched, in their final shape, and needs the Spanish state strings); #6 last (it is the evidence, not a fix).

## 7. Risks & open decisions

**Risks** (ranked, most likely/impactful first)

| Risk | Trigger | Impact | Mitigation / spike to retire it |
| --- | --- | --- | --- |
| Disabling/readonly of screen fields breaks the frozen script's expectations (it may re-apply attributes or rely on focus), leaving fields dead after reconnect | `toggleHostControls(false/true)` around a drop | Critical — operator cannot work the screen | Disable via DOM state only (disabled/readOnly), never via the `RF.*` API; spike: grep the frozen file for `disabled\|readOnly\|readonly` and `focus` usages before #5; live-host check after reconnect that fields are editable and Enter submits (AC3/AC7) |
| State machine races: double `connect()` chains or enable/disable flapping on rapid drop/reconnect | Flaky Wi-Fi | Medium — UI stuck disabled or two attempt chains | Single existing `connect()` path (no new one); idempotent `setState`; no new timers; code-trace in #6 |
| 44px via padding shifts the host layout's alignment on narrow 3–4ch fields | CSS min-size/padding on fields | Medium — visual regression vs frozen layout | Use min-height/touch padding, never grid tracks or field widths; the spec already narrows AC2 to "≥44px height" if alignment breaks — re-record the assumption if that happens |
| Contrast retune bleeds into the raw palette | Theme tokens applied to `.rf-raw` | Medium — raw view loses its terminal look (AC6) | Raw rule stays out of the token system; measured check in #6 |
| Spanish copy work restructures the menu click handlers and breaks the synchronous proxy focus chain or the direct fullscreen request | Editing `app.js` menu in #2 | High on Android — soft keyboard / fullscreen silently die | Label-only edits inside the existing handlers; AC7 pass on a real phone in #6; review lens = §0 gesture-chain constraint |
| Shared-file drift: the gate edit in `velocity-shim.js` changes the `RF.*` surface the frozen script depends on | Any #3/#5 change in the shim | Critical — legacy page breaks | API-surface check in review: exported names/signatures unchanged; AC8 hash of the frozen file; `node --check` gate on every task |

**Open decisions** (still genuinely undecided)

- Exact palette hex values per theme — closes at #3, inside the §3 token contract (any values that meet the contrast bar are compliant).
- AC2 fallback (narrow to "≥44px height") — closes at #6 if the alignment risk above triggers; the spec already pre-authorizes the narrowing.

## Tasks
<!-- generated by tasks on 2026-12-02; IDs are stable, do not renumber -->
<!-- Risk tiers from `npx --no-install @ericrisco/rsc risk <paths>` on 2026-12-02 (policy: origin/main): docs tier 0, all frontend paths default tier 1 -->

| ID | [P] | Task | Done-check | Depends-on | Trace | Risk |
| --- | --- | --- | --- | --- | --- | --- |
| T001 |  | Capture baseline: frozen-file sha256 + syntax-gate results into the verification file | `sha256sum frontend/velocity_table_pares.javascript` value recorded in `02-DOCS/wiki/sdd/verifications/frontend-quality-pass-2026-12-02.md` AND `node --check` exits 0 on `app.js`, `velocity-shim.js`, `web_trf_parser.js`, `modern.js` with results recorded | — | AC8 | 0 |
| T002 | [P] | Translate menu, state and banner copy to Spanish in `app.js` / `index.html` | `node --check frontend/app.js` green AND the current English labels are gone: `grep -icE 'Visual style\|Toggle Raw\|Fullscreen\|Keyboard\|"Dark"\|"Light"' frontend/app.js` → 0 AND Spanish present: "Estilo visual", "Oscuro", "Claro", "Teclado", "Ver bruto", "Pantalla completa" | T001 | AC1 | 1 |
| T003 | [P] | Apply theme tokens, contrast, focus ring and read-only distinction; keep raw palette fixed (`style.css`, `velocity-shim.js`) | `node --check frontend/velocity-shim.js` green AND `style.css` still sets `.rf-raw` to `#000`/`#33ff33` AND devtools: body text ≥4.5:1 in both themes, focus ring ≥2px with ≥3:1 against field bg, read-only bg and text differ from editable | T001 | AC10 (+AC6) | 1 |
| T004 |  | Size all interactive targets ≥44px and offset menu/banners by safe areas (`style.css`, `app.js`) | devtools: computed height ≥44px on menu items, theme buttons, screen buttons and fields AND menu/banner offsets include `env(safe-area-inset-*)` under notch emulation AND `node --check` green on edited scripts | T002, T003 | AC2, AC9 | 1 |
| T005 |  | Implement the connection state machine, the send gate and control toggling (`app.js`, `velocity-shim.js`) | `node --check` green on both files AND code trace: `RF.send`, `RF.sendCommand` and the Field Enter-submit all funnel through the gate AND `setState` idempotent with no new timers AND the `RF.*` exported surface unchanged AND frozen-file sha256 == T001 baseline | T004 | AC3, AC4, AC5, AC7 | 1 |
| T006 |  | Run the live-host + devtools verification pass and fill the verification file | verification file holds a pass/fail row for AC1–AC10 AND the WS monitor shows no `text`/`key`/`raw` frames during the drop AND F1–F8, Escape, arrows, Tab, Enter, Backspace verified on the host AND frozen-file sha256 re-checked == T001 baseline | T002, T003, T004, T005 | AC1–AC10 | 0 |
| T007 |  | All done-checks pass + the config verify commands green | every row above checked off; `config.yaml` verify commands (`node --check` ×4, `py_compile`, `--help`) all exit 0 | T001–T006 | all ACs | — |

### Per-task Interfaces

**T002 — Interfaces**
- Produces (consumed by T005): the final Spanish state strings as literals in `app.js` — connecting: `Conectando…`; reconnecting: `Conexión perdida — reconectando…` (spec "What result they get" #1). T005 reuses these literals; it adds no new English strings.
- Invariant: menu click handlers keep the synchronous proxy focus/blur and the direct `requestFullscreen()` call — label-only edits inside the existing handlers (plan §7 risk 5).

**T003 — Interfaces**
- Produces (consumed by T004): the CSS token set per plan §3 — `background, surface, text, accent, field-bg, field-ro-bg, field-ro-text, focus-ring` — in both theme scopes.
- Invariant: the `.rf-raw` rule stays `#000`/`#33ff33` and is kept OUT of the token system (plan §7 risk 4).

**T004 — Interfaces**
- Consumes: T003 tokens; the T002 menu markup (label text only, structure unchanged).
- Produces: ≥44px touch targets via `min-height`/padding only — never grid tracks, field widths or the frozen file; menu/banner offsets via `env(safe-area-inset-*)`.

**T005 — Interfaces**
- Consumes: T002 state strings; the unchanged `RF.*` surface; T003/T004 final field styling.
- Produces (contract verbatim in plan §3): `app.setState(state: connecting|connected|reconnecting|error)` idempotent, exactly one attempt chain, no new timers; `shim.sendGate(active: bool)` — every browser→host path (`RF.send`, `RF.sendCommand`, Field Enter) funnels through it; `app.toggleHostControls(enabled: bool)` — DOM `disabled`/`readOnly` only, never via the `RF.*` API; local menu items are never disabled by it.
- Spike before starting (plan §7 risk 1): `grep -nE 'disabled|readOnly|readonly|focus' frontend/velocity_table_pares.javascript` to confirm the frozen script's expectations around field state.

## Review Workload Forecast

| Dimension | Forecast | Why |
| --- | --- | --- |
| Estimated changed lines | ~250–400 | copy ~30 · tokens/contrast ~100 · touch/safe-area ~50 · state machine + gate ~150 · verification file |
| Files / areas | 5 | `app.js`, `index.html`, `style.css`, `velocity-shim.js`, verification file; backend untouched |
| Risk | max tier 1; 0 tier-2 tasks | `rsc risk` → default tier on every touched path; the plan's top design risk (disabling fields vs frozen script) is retired by the T005 spike + the AC8 hash check |
| Suggested delivery | `single-pr` | under `review_budget` (400 lines / 12 files); one fresh-context reviewer per task (tier 1) + a closing review of the whole branch; if the diff exceeds 400 lines, split T005 into its own commit |
