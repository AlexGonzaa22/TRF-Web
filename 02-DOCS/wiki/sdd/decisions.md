# Decisions log (append-only)

Related: [reglas](constitution.md) · [spec quality pass](specs/frontend-quality-pass.md) · [plan](plans/frontend-quality-pass.md) · [analyze](analysis/frontend-quality-pass.md) · [spec polish 2](specs/frontend-polish-2.md) · [/modern v2](../ftd/modern-v2-warehouse-ui.md) · [harness 5](specs/rsc-harness-5.md) · [decisiones del harness](../harness/decisions.md)

Every significant decision: date, options considered, the why. Newest first.

## 2026-12-02 — Spec `frontend-polish-2` clarified (phase `clarify`)

- **Scope (user "Mis 3 (recomendado)").** Options: the full proposed list
  (text scale + connection dot + copy + tema-auto + F1–F8 help overlay) vs a focused
  subset. Chosen: **text scale + connection-status dot + copy screen**; tema-auto and
  the F-help overlay are Non-goals (revisable later). Why: keeps the pass small and
  low-risk — all three are frontend-only, additive, and touch neither the backend, the
  wire protocol nor the frozen Velocity file.
- **Indicator re-framed "stale" → connection-state.** A connected-but-frameless screen
  is NOT an error: the backend re-sends a `screen` only on host change (RF_SETTLE_MS
  idle), so a static, waiting screen legitimately produces no frames — flagging "no
  recent frame" would false-positive on every normal idle screen. The dot therefore
  reflects socket state (green pulse on frame, amber reconnecting, red error), not frame
  recency. Recorded as `suposición tomada` in the spec.
- **Text scale = font-sizes only** (`--rf-scale` custom property + `calc()`), not a page
  `zoom`. `zoom` would scale layout/widths too (overflow a narrow phone at large scales,
  misplace the fixed menu) and break the pass-1 44px touch floors. Font-size scaling
  keeps the touch floors + column alignment intact.
- **Copy = `navigator.clipboard` + `execCommand('copy')` fallback** (a plain-HTTP trusted-LAN
  `http` deployment may lack the clipboard API).
- **Outcome:** spec `02-DOCS/wiki/sdd/specs/frontend-polish-2.md` written, `status`
  `draft` → `clarified`. **No feature code written** (ASDD gate: spec + plan before
  code); plan/implementation deferred — day closed, session saved.

## 2026-12-02 — Implementation `frontend-quality-pass`: task-level design decisions (phase `implement`)

- **T003 — light-theme accent stays the mandated Velocity blue `#3C88C8`.** Options:
  (a) darken the blue to reach 4.5:1; (b) keep `#3C88C8` and choose a dark foreground
  `--accent-fg` `#05121e` on it. Chosen: **b** — `#05121e` on `#3C88C8` = 4.99:1 passes
  while honoring the AGENTS.md design intent (Velocity blue) rather than moving off the
  brand hue. Dark theme uses white on `#1a73e8` = 4.51:1.
- **T004 — height-only floor on the multi-action modern footer (`.modern-action`).**
  Options: (a) force `min-width: 44px` on every action; (b) `min-height: 44px` only.
  Chosen: **b** — the host-driven action count is variable and a forced width would push
  the footer past a narrow phone's viewport (horizontal overflow). The spec's pre-authorized
  height-only fallback (Points to clarify #5). Single-item targets are already 100%-width /
  `flex:1` and clear 44px.
- **T005 — local app menu never disabled; `error` shares the `reconnecting` banner.**
  Options: (a) disable the whole hamburger menu in any non-connected state; (b) disable
  only host controls (`#screen` inputs/buttons) and keep local gestures (theme/raw/
  fullscreen/keyboard) enabled. Chosen: **b** — those local gestures send nothing to the
  host, so disabling them would strand the operator mid-drop. `error` maps to the same
  banner as `reconnecting` because the client cannot distinguish a lost session from a
  transient drop — both reconnect and the host re-presents the login screen.
- **Outcome:** T001–T005 complete + committed (`4d70fee`…`1324f33`); T006/T007 static
  evidence + verify commands committed (`25ff161`). Live pass pending the operator
  (see worklog).

## 2026-12-02 — Analyze gate `frontend-quality-pass`: `/modern` in scope + F2–F5 fixed (phases `clarify`/`tasks`)

- **Scope decision (F1, HIGH — user "Incluirlo").** Options: (a) include the `/modern` renderer in this pass; (b) write it as an explicit Non-goal and bound AC1 to the legacy page. Chosen: **a — include**. Why: spec AC1 ("no English UI text visible, in any state") cannot pass on `/modern` otherwise, and the operator uses both pages. Cost stays low: `modern.css` already consumes the shared tokens (focus ring, read-only distinction) and `modern.js` already drops sends while the socket is closed; the extension is Spanish copy (T002), two sub-44px `clamp()` floors (T004) and the state/gate contract on its own socket (T005). Forecast moves ~250–400 → ~300–500 lines, still under the 400-line review budget. Baked into the spec ("What the user can do" + Clarifications) and the plan (§2/§3/§5/§6/§7 + tasks).
- **F2 — T002 done-check repaired (mandatory).** The case-insensitive `Keyboard` pattern matched `mobile-keyboard-proxy` (app.js:38/346), making the "0 hits" check unreachable. Now: case-sensitive, quoted strings, checked on both files.
- **F3 — T004 bar aligned to AC2.** ≥44×44 CSS px (width AND height) on both pages; the height-only fallback triggers only if padding demonstrably breaks host alignment, with the spec assumption re-recorded (Points #5).
- **F4 — persistence proven.** T006 now checks the theme survives reload and `rf_session_id` survives `/` ↔ `/modern` navigation.
- **F5 — gate carrier made explicit.** The legacy gate rides on the shim's existing global surface (`RF.*`); there is no `shim` global. `/modern` applies the contract locally in `modern.js`. Recorded in the T005 Interfaces block.
- **Outcome:** all five findings resolved in place; gate re-evaluates **BLOCKED → PASS**. Next phase: `implement` on `main` (user: "main directo, plan aprobado").

## 2026-12-02 — Plan `frontend-quality-pass` drafted (phase `plan`)

- **State ownership:** the connection state machine lives in `app.js` (sole socket owner, per constitution 8) and the shim enforces one send gate that all browser→host paths funnel through. Options: (a) gate only in the shim — rejected, `app.js` sends directly (keyboard) and would bypass it; (b) logic in the frozen Velocity script — rejected, constitution 4. Chosen: **state in app + gate in shim** (double insurance; AC4 "truly non-sending").
- **Sequencing:** cosmetic tasks first (copy, theming, touch/safe-area), state machine last among code tasks, live-host verification last overall — each step independently verifiable with the syntax gate + dev tools.
- **Proof model:** no test runner exists, so per-AC proof = static gate + devtools measurement + live-host e2e (AC3/AC4/AC7), per constitution 2–3.
- **Risk ranked first:** disabling/readonly of fields may break the frozen script's post-reconnect expectations — retired by a grep spike before implementation + live-host re-enablement check.

## 2026-12-02 — Spec `frontend-quality-pass` clarified (phase `clarify`)

- **Q1 — connection-state visibility.** Options: (a) always-visible connected indicator; (b) problem states only. Chosen: **b** — reconnecting/error banners are shown, connected is implied by the host screen rendering. Why: AGENTS.md already hides the connected banner; no permanent chrome added. Baked into the spec ("What the user can do", Non-goals).
- **Three suposiciones validated (held):** visual direction A, reconnection without input queuing, 44px via web-frame padding. User: "las 3 siguen en pie".
- **Two new suposiciones tomadas:** local menu actions usable during a drop; dropped taps/keys are silent (no per-tap notice). Recorded in the spec with basis and risk.
- **Left as is:** metrics (decisión diferida); "same screen" detection (área no formulable, not graduated).
- **Non-goal added:** no new assets/page chrome (favicon, manifest, icons).
- **Outcome:** spec `status` moved `draft` → `clarified`; `rsc spec gate` re-run green. Stage 2 closes; next is `plan`.

## 2026-12-02 — Spec `frontend-quality-pass` created (phase `specify`)

- **Scope:** one spec with three workstreams — visual, mobile UX, stability — because they share the same frontend surface; `plan` will decompose into tasks.
- **Visual direction: "refinement in place" (approach A).** Options: A refinement; B component re-skin (fragile vs Velocity inline styles); C dual layout (divergence risk). Chosen: **A**. Why: first quality pass, minimum risk against the host/Velocity layout contract (constitution 4–7, 14).
- **Reconnection: visible state + input disabled, no blind queuing (approach A).** Options: A block+visible; B queue+replay (wrong-action risk in the warehouse); C partial queue (over-engineered). Chosen: **A**. Why: after a drop the host screen may have changed; replaying buffered keystrokes is unsafe. Recorded as `suposición tomada` in the spec's Points to clarify.
- **UI language: Spanish** for all menu items, states and notices (mixed English/Spanish today).
- **Stability scope:** reconnection indicator + input gating + smooth snapshot render; metrics deferred (user choice); backend unchanged (grace period already covers it).
- **Execution:** gated flow (user chose "con gates" over autopilot).
- **Approval:** the user approved the final spec (post fresh-eyes fixes) on 2026-12-02 — "Aprobada, a clarify". Stage 2 continues to `clarify`; spec status moves `draft` → `clarified` when clarify closes.

## 2026-12-02 — Constitution v1.0.0 interview (phase `constitution`)

- **Quality bar: "estatus actual".** Options: (a) current state — `node --check`, `py_compile`, `--help`, live-host validation; (b) + minimal backend tests; (c) tests + linters. Chosen: **a**. Why: matches AGENTS.md and the project's operational reality (no build step, validated against the changing live host); (b)/(c) remain a future decision.
- **UX floor: touch + keyboard.** Options: (a) touch-first; (b) touch + keyboard; (c) WCAG AA. Chosen: **b**. Why: warehouse operators run Android with one finger, but F1–F8/Escape/arrow navigation in a desktop browser is part of the existing contract.
- **Performance: no explicit budget.** Options: (a) keep current render model, no budget; (b) <100 ms 40×25 snapshot budget; (c) budget + frame-drop metrics. Chosen: **a**. Why: the render model (idle snapshot + live toggle) is the bar; budgets would add instrumentation the project has no place to put yet.
- **Security floor: AGENTS.md rules.** Options: (a) no secrets in code/logs + TLS & `RF_ACCESS_TOKEN` outside trusted LAN; (b) token always required. Chosen: **a**. Why: (a) is what AGENTS.md/README already enforce; (b) adds friction for the trusted-LAN primary use case.
- **Ratification: YES (2026-12-02).** The user ratified the draft; `status` is now `ratified` and v1.0.0 is in force.
- **Sello:** `.rsc/sello-config.json` written with `risk.raise` patterns for the always-human paths (credentials, token/auth); sello currently disabled (`rsc sello status` → `enabled: false`), so enforcement activates when it is enabled.

## 2026-12-04 — /modern v2 (FTD `modern-v2-warehouse-ui`)

- **Lane: FTD**, no ASDD. Why: one surface (`/modern`) + additive backend endpoint; wire protocol, `KEYMAP`, Velocity files and `/` untouched.
- **Layout: stacked label-over-field instead of the 40-column grid.** Options: keep grid (faithful, unreadable on phones); stacked (readable, loses exact column positions). Chosen: stacked; input columns/max length still come from the host row.
- **Prefix-less screens get heuristics** (`pointer`, `prompt`, `terminal`). Why: the real host shows a shell login and a `->` branch menu before the RF app; v1 rendered them as a flat form. Prefix screens keep their v1 behaviour (MU tap sends the first char, lists never select locally).
- **Camera scan with native `BarcodeDetector` only**, no ZXing. Why: no new dependency/CDN; warehouses may be offline. Limit: needs HTTPS or localhost and a Chromium browser.
- **Supersedes** the frontend-quality-pass non-goal "no favicon/manifest/icons": icon + manifest added for home-screen install.
- **Windows launcher in PowerShell/WinForms**, not Python (pystray) nor an .exe. Why: zero extra dependencies, ships with Windows 10/11. Password stored with DPAPI and passed by env var (constitution 12). Not part of the web stack (constitution 1 unaffected).
- **Routes unchanged**: `/` stays Velocity, `/modern` is v2; the launcher opens `/modern`. Switching the default route is left to the user.
- **Tests added** (`tests/`): simulated host + Playwright smoke + parser self-test. They complement, not replace, live-host validation (constitution 3).

## 2026-12-29 — rsc-harness-5 (spec)
- **Spec creada** `specs/rsc-harness-5.md` para actualizar el harness de 4.2.2 a 5.1.6. Motivo: el control de subida del harness 5 trata la rama como nivel 2 y exige spec enlazada.
- **Objeción registrada y superada por el usuario:** salto de versión mayor que cambia el día a día (harness local por máquina, control de subida, compartido automático de documentación). El usuario pidió actualizar igualmente («actualiza rsc harness», 2026-12-29).
- **Alcance:** solo el harness. Conectar el cerebro `trf-web` queda fuera: corre en otra máquina (alexia).
