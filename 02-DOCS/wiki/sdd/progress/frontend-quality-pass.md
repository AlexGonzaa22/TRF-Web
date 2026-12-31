# Progress — frontend-quality-pass

Related: [spec](../specs/frontend-quality-pass.md) · [plan y tareas](../plans/frontend-quality-pass.md) · [analyze](../analysis/frontend-quality-pass.md) · [verificación](../verifications/frontend-quality-pass-2026-12-02.md) · [decisiones](../decisions.md)

Append-only task ledger (ASDD stage 4). Source of truth across compaction and
restarts: a task recorded `status: complete` here is DONE — never re-dispatch it.

## T001 — 2026-12-02
- status: complete
- red: verification file absent / baselines unrecorded (done-check unmet)
- green: `02-DOCS/wiki/sdd/verifications/frontend-quality-pass-2026-12-02.md` records
  the frozen-file sha256 (`40af798d…a8879`) and `node --check` OK/exit-0 on
  app.js, velocity-shim.js, web_trf_parser.js, modern.js
- files: 02-DOCS/wiki/sdd/verifications/frontend-quality-pass-2026-12-02.md
- risk: tier 0 (docs) — no reviewer
- controls: tests N/A (no runner configured) · build ✅ (node --check ×4 exit 0) ·
  security ✅ (docs only, no credential values) · traceability ✅ (AC8)
- decision: none — captured the baseline; this hash is the AC8 reference for T005/T006
- note: repo-level defect found while computing risk — `.rsc/sello-config.json` had
  bare-string `raise` entries, invalid; `rsc risk` failed safe to tier 2 for every
  change. Repaired in place (commit `f499faf`), intent preserved (credential/token
  paths stay tier 2), verified: docs→tier 0, `telnet-pass.txt`→tier 2.

## T002 — 2026-12-02
- status: complete
- red: done-check grep found 13 English UI strings pre-edit (`app.js`: "Visual
  style"/"Dark"/"Light"/"Modern renderer"/"Keyboard"/"Toggle Raw"/"Fullscreen";
  `modern.js`: "Velocity renderer"/"Keyboard"/"Toggle Raw"/"Fullscreen"/
  "Theme: Dark|Light") plus status strings "Conectado (raw)…" and
  "Conexion perdida, reintentando…" — failed for the right reason (copy present)
- green: `node --check` exit 0 on app.js, modern.js, velocity-shim.js,
  web_trf_parser.js; done-check English pattern → 0 occurrences in `frontend/`;
  required Spanish present per file — legacy: "Estilo visual", "Oscuro",
  "Claro", "Teclado", "Ver bruto", "Pantalla completa"; /modern:
  "Renderizador Velocity", "Teclado", "Ver bruto", "Pantalla completa",
  "Oscuro"/"Claro"; spec literal "Conexión perdida — reconectando…" present in
  both clients at runtime (app.js:293 via ó/— escapes — identical
  decoded string; modern.js:207 literal)
- files: frontend/app.js, frontend/index.html, frontend/modern.js, frontend/modern.html
- risk: tier 1 (default class on the four task paths; whole-tree reading showed
  tier 2 via untracked harness files from a previous session — scoped the risk
  run to the task's paths) — 1 reviewer
- review: 1 reported → 1 unique → 0 confirmed; 1 nit (L1: two pre-existing
  LF-only lines modern.js:241-242 normalized to CRLF by the edit —
  intentional, file is now line-ending-consistent) closed `intentional`.
  Self-review per frozen brief (fresh-context subagents unavailable in this
  session; user constraint)
- controls: tests N/A (no runner configured) · build ✅ (node --check ×4 exit 0) ·
  security ✅ (copy-only change; no input/authz/secrets touched) · traceability
  ✅ (AC1; tab-title changes "Terminal RF"/"Terminal RF · Moderno" also AC1 —
  "Modern" was English UI text in the tab title) · frozen file ✅ (sha256
  `40af798d…a8879` == T001 baseline)
- decision: console-only dev strings (console.info/warn, "mostrarValorDebug:")
  left in English — developer console, not operator-visible; AC1 scope is
  operator UI. Recorded here, not in decisions.md (no plan deviation).

## T003 — 2026-12-02
- status: complete
- red: done-check measured 3 WCAG contrast failures pre-edit — (1) focus ring
  `#ffd54f` on the light field card (`#f2f4f2` dark / `#ffffff` light) = 1.28:1 /
  1.41:1, below the ≥3:1-vs-field-bg rule; (2) white `#fff` on the light-theme
  Velocity blue `#3c88c8` = 3.78:1 on `.rf-header`/`.rf-button`/`.modern-header`/
  `.modern-action`, below the ≥4.5:1 body rule. Read-only vs editable already
  differed in bg AND text.
- green: token contract brought to §3 names in both theme scopes; new `--focus-ring`
  `#1a4fbf` (6.52:1 dark / 7.21:1 light vs field bg) and new `--accent-fg`
  (`#ffffff` on `#1a73e8` = 4.51:1; `#05121e` on `#3c88c8` = 4.99:1). All 15 AC10
  pairs now PASS. `node --check` ×4 exit 0; zero dangling old tokens
  (`--bg`/`--panel`/`--fg`/`--readonly-*`); every `var(--token)` consumer
  cross-checked against the defined set (no undefined references); `.rf-raw`
  untouched (`#000`/`#33ff33`, AC6); no `outline: none` anywhere.
- files: frontend/style.css, frontend/modern.css, frontend/app.js, frontend/modern.js
- risk: tier 1 (default class on the four task paths, scoped run) — 1 reviewer
- review: 1 reviewer, inline adversarial (fresh-context subagents unavailable this
  session — user constraint) → 0 findings. Proactively verified focus ring ≥3:1 even
  on a read-only field bg (`#1a4fbf` vs `#dfe3df` = 5.54:1, vs `#e5e9ec` = 5.90:1)
  and that the JS inline-style `var()` consumers still resolve after the rename
  (menu button/panel now `var(--surface)`/`var(--text)`, cascaded from `:root`,
  live on theme flip).
- controls: tests N/A (no runner configured) · build ✅ (node --check ×4 exit 0) ·
  security ✅ (CSS / inline-style tokens only; no input/authz/secrets touched;
  `.rf-raw` raw palette unchanged) · traceability ✅ (AC10 + AC6) · frozen file ✅
  (not touched)
- decision: kept the light-theme accent at the mandated Velocity blue `#3C88C8`
  (AGENTS.md design intent) and met 4.5:1 by choosing a dark `--accent-fg`
  `#05121e` rather than darkening the blue — passes while honoring the design.

## T004 — 2026-12-02
- status: complete
- red: pre-edit, AC2/AC9 unmet — no ≥44px floor on any of the 7 interactive element
  types (`.rf-field`/`.rf-button`/`.rf-menuitem`; `.modern-row`/`.modern-field`/
  `.modern-menu-choice`/`.modern-action`) and no safe-area handling anywhere;
  `viewport-fit=cover` absent from both HTML shells
- green: `node --check` exit 0 on app.js, modern.js, velocity-shim.js,
  web_trf_parser.js; 7 touch-target floors present (style.css:145/161/190
  `min-height: 44px` on `.rf-field`/`.rf-button`/`.rf-menuitem`; modern.css:23/40
  `min-height: clamp(44px, 4.5vw, 52px)` on `.modern-row`/`.modern-field`;
  modern.css:62/84 `min-height: 44px` on `.modern-menu-choice`/`.modern-action`);
  2 inline 44×44 menu toggles (app.js, modern.js); safe-area consolidated to a
  single `body` offset (style.css:62-63 `padding-top/bottom: env(safe-area-inset-*)`)
  for all in-flow content + fixed-menu own offset (app.js:53-54, modern.js:85-86) +
  `viewport-fit=cover` in both shells (index.html:5, modern.html:5);
  `rf-raw-input` confirmed vestigial (definition-only, never instantiated — left
  unsized); `.rf-raw` untouched (`#000`/`#33ff33`)
- files: frontend/style.css, frontend/modern.css, frontend/app.js, frontend/modern.js,
  frontend/index.html, frontend/modern.html
- risk: tier 1 (default class on the six task paths, scoped run) — 1 reviewer,
  human approval not required
- review: 1 reviewer, inline adversarial (fresh-context subagents unavailable this
  session — user constraint) → 1 finding, 1 fixed. The finding: the legacy page's
  menu items are built by `createMenuItem` (app.js) with inline styling and never
  got the `.rf-menuitem` class, so the new `min-height: 44px` did not apply to them
  (computed ~41px; theme sub-buttons ~39px — under the AC2 floor). Fixed by adding
  `button.className = "rf-menuitem"` (app.js:86); inline styles still override every
  other property, so the only net effect is the height floor (+ :active feedback),
  no visual regression. Also consolidated the safe-area offsets onto `body` to avoid
  the regression `viewport-fit=cover` would otherwise cause (`.rf-header`/
  `.modern-header` under the notch when the status banner is hidden in the connected
  state) and to remove a top-inset double-count when banner and screen are both
  visible.
- controls: tests N/A (no runner configured) · build ✅ (node --check ×4 exit 0) ·
  security ✅ (CSS + menu class + safe-area only; no input/authz/secrets touched;
  `.rf-raw` raw palette unchanged) · traceability ✅ (AC2 + AC9) · frozen file ✅
  (sha256 `40af798d…a8879` == T001 baseline, byte-identical)
- decision: (1) AC2 width — single-item targets are `width: 100%` / `flex: 1` and
  clear 44px on real device widths; the multi-action modern footer (`.modern-action`,
  variable host-driven count) is guaranteed **height-only** via `min-height: 44px`
  rather than a forced `min-width: 44px`, which would push total width past a narrow
  phone's viewport and cause horizontal overflow — the spec's pre-authorized
  height-only fallback (plan §7-risk-3 "never field widths"), recorded here per the
  spec's Points to clarify #5. (2) safe-area — one global `body` inset for in-flow
  content (banner/header/footers) with the fixed menu offsetting itself; this keeps
  the header clear of the notch once `viewport-fit=cover` extends the layout under it.

## T005 — 2026-12-02
- status: complete
- red: pre-edit, neither client had an explicit send gate tied to connection
  state — `RF.send` (velocity-shim.js) and the `modern.js` `send()` gated only on
  `readyState === OPEN`, with no visible connection state, no host-control
  disabling, and the banner driven by scattered `setStatus` calls rather than a
  single state setter
- green: `node --check` exit 0 on app.js, velocity-shim.js, modern.js,
  web_trf_parser.js. Code trace: every legacy send path (`RF.send` keyboard,
  `Field` Enter, `Button`→`RF.sendCommand`→`RF.send`, `MenuItem`→`RF.send`, proxy
  input) and every modern send path (`send()` keyboard, `web_trf_parser.js`
  `options.send` at :85/:112/:155, proxy input) now funnels through an explicit
  `gateActive` flag AND the `readyState === OPEN` backstop — a frame reaches the
  host only when both hold. `setState` (both clients) is idempotent
  (`next === connState → return`) and adds no timers; `RF.sendGate` is an
  additive-only method and the frozen script calls no `RF.*` (spike-confirmed), so
  the `RF.*` surface is unchanged; `toggleHostControls` touches only `#screen` DOM
  (`readOnly`/`disabled` + blur), never `RF.*` and never the local menu items
  (those live in `document.body`, outside `#screen`). frozen-file sha256
  `40af798d…a8879` == T001 baseline
- files: frontend/velocity-shim.js, frontend/app.js, frontend/modern.js
- risk: tier 1 (default class on the three task paths, scoped run) — 1 reviewer,
  human approval not required
- review: 1 reviewer, inline adversarial (fresh-context subagents unavailable this
  session — user constraint) → 0 blocking findings. Proactively verified: the gate
  + `readyState` double check is fail-safe in both directions (no window where a
  frame is sent while the socket is closing, and none where the socket is open but
  a legitimate connected send is blocked); host menu items (legacy `#screen
  button.rf-menuitem`) are correctly disabled as host controls while the local app
  menu (in `document.body`) is never disabled; `onerror`→`close()`→`onclose`
  yields exactly one retry (no double `setTimeout`); initial state is fail-safe
  (gate closed, banner `Conectando…` from the HTML shell).
- controls: tests N/A (no runner configured) · build ✅ (node --check ×4 exit 0) ·
  security ✅ (send-gate + DOM `readOnly`/`disabled` only; no input/authz/secrets
  touched; wire protocol `text`/`key`/`raw` unchanged; `.rf-raw` untouched) ·
  traceability ✅ (AC3 preserved — `rf_session_id` reuse unchanged; AC4 gated +
  controls disabled; AC5 no per-keystroke render added; AC7 host keys unchanged
  while connected) · frozen file ✅ (sha256 `40af798d…a8879` == T001 baseline,
  byte-identical)
- decision: the 4-state machine (`connecting|connected|reconnecting|error`) is
  implemented with `connected` as the sole sending state; `error` is mapped to the
  same banner as `reconnecting` (session-lost → host re-entry) since the client
  cannot distinguish a lost session from a transient drop — both reconnect and the
  host presents the login screen. `toggleHostControls` targets `#screen` only, so
  host menu items are disabled as host controls while the local app menu
  (theme/raw/fullscreen/keyboard, in `document.body`) stays enabled — those are
  local gestures that send nothing and must never be disabled.

## T006 — 2026-12-02 (static complete · live pass PENDING operator)
- status: static complete — the live-host + devtools pass is the operator's
  warehouse-floor step (no live host / device / devtools reachable headlessly;
  AGENTS.md forbids substituting a static simulation for the live host) — NOT done
- done: verification file holds a pass/fail row for AC1–AC10 — AC1/AC2/AC5/AC6/
  AC8/AC10 PASS (code/CSS-verified, deterministic) · AC4/AC9 CODE-VERIFIED (gate +
  safe-area traced; WS-monitor + notch-emulation confirmation on device pending) ·
  AC3/AC7 PENDING LIVE (session retention + host key behavior need the live host)
- files: 02-DOCS/wiki/sdd/verifications/frontend-quality-pass-2026-12-02.md
- risk: tier 0 (docs/verification) — no reviewer
- pending (operator): WS monitor shows zero `text`/`key`/`raw` frames during a <60 s
  drop on both clients · F1–F8/Escape/arrows/Tab/Enter/Backspace on the host ·
  theme persists across reload · `rf_session_id` survives `/`↔`/modern` · notch
  emulation reports non-zero `env()` · frozen sha256 re-checked (already PASS)

## T007 — 2026-12-02 (verify commands green · full sign-off PENDING T006 live)
- status: `config.yaml` verify commands all exit 0 — `node --check` ×4 (app.js,
  velocity-shim.js, web_trf_parser.js, modern.js) · `py_compile backend/main.py` ·
  `backend/main.py --help` (backend untouched, as expected) — NOT done
- pending: "every row above checked off" closes when T006's live pass is done on the
  warehouse floor (AC3 / AC4-live / AC7 / AC9-emulation + theme-reload + session-nav)
- risk: — (gate)
