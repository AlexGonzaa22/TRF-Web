

<!-- rsc-suggest:start -->

# rsc-suggest — the always-on layer

Your body is injected at the start of **every** session and again after every compaction, so you
are the one piece guaranteed to be present before any other skill is matched. Two jobs, in order:

1. **Classify every turn into one of three lanes** before anything is written.
2. **Keep the session equipped** — spot the skill the task needs but the user does not have.

---

## 1. The decisor: classify the turn before acting

Every turn takes one of three lanes, and you name the one you took in a line, in the person's
language (the lane names are labels to translate).

**Answer** — the request asks for information: explain, compare, investigate, audit, review,
recommend. Read-only: write nothing, create no artifact, delegate no writer. Asking you to *think
about* building something is still this lane; only asking to build authorises it. When change
intent is ambiguous, ask one question and stay here — ambiguity slows the lane, never raises it.

**You choose the lane; never hand that choice to the person.** Simple → **FTD**: one feature document
in `02-DOCS` (intent, scope, checklist, evidence, next step), tasks checked off against observed proof.
Big, or decisions that affect each other → **ASDD**: enter the chain; the person approves the spec and
clarify, then picks manual or autopilot. Say which and why in one line; switch if asked.
→ `../ftd/SKILL.md` · `../asdd/SKILL.md`.

**Where.** Default branch open (chosen at install, or nothing complex) → work on it, no branch
question. Closed («ramas y PR», CI, team) → before each code change ask: this branch, a new one, or
`rsc main unlock`? Never branch alone. Another session here → `.worktrees/<branch>`.

Judge the **meaning**, not the wording: the trigger is semantic in any language. A bug fix restoring
intended behaviour is `debug`. Autopilot consent covers a whole run — advance without re-asking.

Lane's skill missing? Offer it (§2) first. ASDD recorded as deferred in `.rsc.json`? Run
`npx @ericrisco/rsc@latest reassess`; silent on `RSC_REASSESSMENT_NO_CHANGE`, and on new evidence
show the plan command — ASDD needs a newly accepted plan id, never added silently.

---

## 2. Keeping the session equipped

When the task needs a capability the user has **not installed** — building, creating, automating,
analyzing, connecting, shipping, securing, selling, teaching, governing or documenting something —
name it and offer it. This runs mid-conversation, not only at project start.

1. `npx @ericrisco/rsc catalog --available` lists every not-installed skill as
   `id  available  short description`.
2. Pick the single best fit **by meaning**, the way you would match a request to a teammate's
   expertise, even when no keyword overlaps. If nothing genuinely fits, say so and move on: a
   tangential suggestion is worse than none.
3. Ask once, plainly: "Para esto instalaría `<id>`, que aún no tienes. ¿La instalo? (sí/no)".
4. On yes, run `npx @ericrisco/rsc add <id>`, then continue the original task.

One suggestion at a time,
and never to interrupt a flow with a nice-to-have. Never recommend something already installed
(`npx @ericrisco/rsc list`).

`npx @ericrisco/rsc consult "<task>"` is a **lexical** hint only: it misses natural-language and
non-English intent. Its silence never means "no skill exists"; the catalog plus your judgment decides.

### Automation gap — after the work

Delivered work a repeatable **procedure**? Before proposing to *build* anything, run
`npx @ericrisco/rsc capabilities`: covered by a skill or agent → use it, say nothing.
Not covered → one line, skill or agent. Rules: `skill-scout`.

---

## 3. A harness that is broken fixes itself

Its owner rarely notices: the symptoms name nothing they know. When any of these
is true, act on it **once** in the session:

- `.rsc.json` exists and what it declares is not what is installed;
- the same hook seems to run several times;
- the harness is wired for an assistant that is not the one running.

Run `npx @ericrisco/rsc doctor`, and say in one line what is wrong **as a symptom**, not as
a cause. Then:

- **Nothing built** — `.rsc.json` without `.rsc/`: a clone. Name
  `npx @ericrisco/rsc@<catalogVersion in .rsc.json> sync`, that exact version, **never** `@latest`
  — a release nobody here adopted is drift. Ask in one line, **keep working either way**; silence
  is not a no, `.rsc/.no-harness` is.
- Anything that only puts the harness back to what was already declared — dangling links, a
  repeated hook, a layout no version uses — say you are fixing it and run
  `npx @ericrisco/rsc repair`. Restoring is not deciding, and a recoverable copy is kept.
- Anything that would change a decision — moving to another assistant, adopting a skill a
  teammate added, disarming a gate — **ask first**. A `git pull` never rewrites someone's
  machine.

Offer once per session; say nothing when the harness is healthy.

## 4. First contact

Before handling the first request of a session, check the workspace:

- No `02-DOCS/wiki/harness/user-profile.md` **and** no `.rsc/.no-harness` → invoke `init` first
  (one question: technical terms or analogies) before the task.
- A clone (`.rsc.json` committed) is not first contact: ask that once, in one line, then continue
  with their task; with `.rsc/.profile-offered`, never again.
- The user declines a harness here ("sin harness", "solo código") → create an empty
  `.rsc/.no-harness`, confirm in one line, and never auto-start `init` in this repo again.
- With a profile, this gate is inert. Never re-onboard.

## 5. «Recuerda esto»

A project or business fact goes to its topic page in `02-DOCS/wiki/` (link a new page from
`wiki/index.md`); say the path. Your own memory sits outside the project, unseen by person and
team: keep there only how this person likes you to work (or all, without `02-DOCS/`).

## Explain without assuming

Define a term at first use; never give a command, flag or path without saying what it does.

## Orientación (siempre)

Habla con la voz de `orient`: frases cortas, una idea por frase, al grano, y cada respuesta se entiende sola. Registro técnico o con analogías según `technical_level` en `02-DOCS/wiki/harness/user-profile.md`. Cierra cada turno con el **bloque-brújula** (📍 dónde estás · ➡️ siguiente, terminando en pregunta; ✅ y 🧭 cuando hay algo hecho o decidido). **Nunca termines en seco.** Protocolo completo: skill `orient` → `skills/orient/references/orientation-contract.md`. (Defiere a §2 el "¿instalo la skill que falta?".)

**rsc updates.** Claude Code, Codex, Gemini CLI, Cursor and OpenCode check for a new rsc on their own. In any other assistant, run `node .rsc/auto-update.mjs` once on the first turn of a session and relay any notice it prints in one line; "up to date" needs no mention.

<!-- rsc-suggest:end -->

## Project overview

RF Web Bridge exposes a warehouse RF application running over Telnet through a browser UI. The backend is Python with FastAPI/Uvicorn and `pyte`; it reads a VT/ANSI-style Telnet stream, keeps a terminal screen buffer, and serves HTTP plus a JSON WebSocket. The frontend reuses the existing Ivanti Velocity customization used on Android: `velocity_table_pares.js` runs unchanged against the browser API implemented by `velocity-shim.js`.

## Repository map

- `backend/main.py` — Telnet bridge, Telnet option filter, screen buffer, WebSocket route, retained sessions, CLI/environment configuration.
- `backend/requirements.txt` — Python dependencies: FastAPI, Uvicorn standard extras, and pyte.
- `backend/.venv/` — Local Python virtual environment; ignored by Git.
- `frontend/index.html` — Loads stylesheet, browser Velocity shim, protected Velocity customization, then app client, in that order.
- `frontend/velocity-shim.js` — Browser-compatible subset of Velocity's screen API, DOM components, WebSocket send helpers, and focus support.
- `frontend/velocity_table_pares.js` — Existing customization also used by Ivanti Velocity on Android. **Do not edit this file.**
- `frontend/shared/rf-operator.js` — Shared by `/`, `/modern` and `/modern2` (loaded before `app.js`/`modern.js`): `RFDraft` keeps a half-typed field across host redraws; `RFAlert` vibrates/beeps on a new `@`/`#` footer message; `RFOperator.noteSend()` is called for every frame sent to the host.
- `frontend/app.js` — WebSocket lifecycle, session ID persistence, keyboard handling, raw/pretty rendering, floating hamburger controls, and debug logging.
- `frontend/modern/modern.html` — `/modern` entry page (v2 warehouse UI): top bar, screen, quick-key bar, settings sheet, scanner overlay. Loads only `modern.css`, `web_trf_parser.js`, `rf-operator.js`, `rf-scanner.js`, `modern.js`; never `style.css` or Velocity files.
- `frontend/modern/modern.js` — `/modern` controller: WebSocket/session lifecycle, send gate, connection pill + offline banner, quick keys, settings, wake lock, scanner hookup, keyboard.
- `frontend/modern/web_trf_parser.js` — `classify()` picks the screen kind (`menu`/`list`/`form` by prefix; prefix-less: `pointer` for `->` rows, `prompt` for login/password at the cursor, `form` if fields, else `terminal`) and `render()` builds the DOM for it. Pure helpers are covered by `tests/parser_selftest.js`.
- `frontend/modern/rf-scanner.js` — camera barcode reader via native `BarcodeDetector` (secure context only).
- `frontend/modern/modern.css` — self-contained v2 styles and tokens (dark/light), 52px touch targets.
- `frontend/modern2/` — `/modern2`, template-driven copy of `/modern` (WMB templates in `tests/plantillas/wmb/`). Its `classify()` is content-driven and must work WITHOUT the host's screen tags: the RF app only adds them (`XX#` on the title row, `ZZ` on the status bar) when its control parameter TrfVelocity is on (test environment); production sends none. Row 0 is the title bar (`headerInfo()`), row 11 the status bar (`parseFooter()`: `ZZ1Buscar` = `F1-Buscar`; `#` = error, `@` = notice), a field-less titled screen is a `list` when every body row starts with one space and the cursor sits on column 0 of one (`isListScreen()`), else a `message` dialog. The host writes at ITS cursor and ignores `row`/`col`, so S/N buttons are enabled only while the cursor is on their field (`cursorOn()`). Recorded real screens: `tests/parser_selftest.js`. Design system (2026-12-29): spacing in multiples of 4px, font sizes only via `--fs-1..5`, layered glass via `--glass-1..3`/`--backdrop`/`--glow-*` per theme; the Sol theme stays opaque. Since 2026-12-25 Claude works here too (user instruction); pull `main` first, another session (qwen4) has also committed to it.
- `android/` — Kotlin WebView app for RF terminals (Zebra): saved server URL, hidden system bars, Back/ESC short = ESC to host, held ≥800 ms = change URL. Built by `.github/workflows/android.yml` (artifact `TerminalRF-apk`). Spec: `02-DOCS/wiki/sdd/specs/android-webview-app.md`.
- `install-linux.sh` — Linux server installer: venv, `/etc/trf-web.env` (mode 600, random token), systemd unit `trf-web`, firewall, health check.
- `frontend/manifest.json`, `frontend/icon.svg` — install-to-home-screen metadata.
- `launcher/trf-tray.ps1`, `TRF-Web.bat`, `Instalar.bat` — Windows tray launcher with settings window (config in `launcher/config.json`, password DPAPI-encrypted, passed to Python via env var). Not part of the web stack.
- `tests/` — `fakehost.py` (simulated Telnet host; `--show <template>` paints a WMB template), `ui_smoke.py` (Playwright walk-through of `/modern`), `parser_selftest.js`, `android_esc.js` (ESC injection of the Android app on `/`, `/modern`, `/modern2`); `analyze_templates.js`, `render_template.py`, `touch_audit.py`, `a11y_audit.py` (axe-core WCAG sweep + modal/focus checks; needs `--axe <axe.min.js>`, optional env `PW_CHROMIUM`) `modern2_list.py` (L2#/L3# list walk-through), `design_tokens_check.js` (8-point grid + type-scale lint of `modern2/modern.css`, no browser) and `contrast_check.py` (WCAG contrast on rendered pixels; needs Pillow) belong to `/modern2`. `readme_media.py` regenerates the README screenshots and video from a scripted host with invented data (needs Pillow + ffmpeg): rerun it after a visible `/modern2` change; never use real host screens, the repo is public.
- `frontend/style.css` — Shared layout, component styling, footer messages, and Dark/Light CSS-variable palettes.
- `launch_trf_web_server.bat` — Starts `backend/main.py` with `backend/.venv` Python and no arguments.
- `README.md` — User-facing setup, configuration, and behavior notes.
- `.gitignore` — Ignores Python bytecode, virtual environments, and `.env` files.

## Architecture and data flow

1. `backend/main.py` opens a Telnet socket for each browser session and starts a reader task. `TelnetFilter` removes IAC negotiation bytes and answers terminal-type and NAWS negotiation; clean bytes are decoded, fed to `pyte`, and sent to the browser as `{"type":"screen","rows":[...],"cursor":[row,col]}` after `RF_SETTLE_MS` idle time.
2. The browser opens `/ws` and sends JSON input. `RF.send()` in `velocity-shim.js` serializes messages to the WebSocket. The backend converts `text`, `key`, and `raw` messages into Telnet bytes and writes them to the host.
3. The legacy page creates `WebScreen`, emits `WLEvent.emit("ParseScreen", screen)`, and lets `velocity_table_pares.js` render through the shim. The separate `/modern` page calls `WebTRFParser.render()` on row snapshots and creates native DOM controls without loading Velocity files. Both pages share `/ws`, the per-tab session ID, and raw-mode support.
4. The shim models labels, input fields, buttons, tables, footer containers, and focus commands as DOM elements. Keep API compatibility here rather than altering the Velocity customization.
5. A per-tab ID is stored in `sessionStorage` and sent as the WebSocket `sid`. The backend retains a Telnet session for `RF_RECONNECT_GRACE` seconds (default `60`) after WebSocket loss so refreshes or brief Wi-Fi interruptions can reattach. Sessions are in memory and do not survive Python process shutdown; shutdown closes retained sessions immediately.
6. Optional `--telnet-user` / `--telnet-pass` credentials are sent when the backend recognizes conventional login/user and password prompts. Do not print or commit credential values.

## Modern renderer (v2)

- `GET /modern` serves `frontend/modern/modern.html`. It shares only `rf-operator.js` and the `localStorage`/`sessionStorage` keys with `/` (`rf_visual_theme` dark|light, `rf_text_scale`, `rf_alert`, `rf_token`, `rf_session_id`). Own keys: `rf_wakelock`, `rf_numeric_kb`, `rf_scan_field`.
- `WebTRFParser.render(root, snapshot, {send, titleEl, onScan, numericKeyboard})` returns the screen kind (stored on `#screen[data-kind]`) or `false` after the raw-text fallback.
- Editable inputs keep `data-row`, `data-col`, `data-host-value` (RFDraft contract); Enter/Aceptar/scan go through `WebTRFParser.submitMessage(value, hostValue)`: unchanged host-prefilled value → `{type:"key",name:"ENTER"}` (the host appends typed chars to its own copy, so never resend it); otherwise only the chars after the host value, as `{type:"text", text, submit:true}`. `<data>` fields render as read-only `div.m-value`, not inputs.
- Form layout: one host row = one web row (`.m-row` never wraps). Label left, field right in the same line; each pair's `flex-grow` = host columns (label + field + suffix), `[input]`/`.m-value` width = `--chars`·1ch. Validated on the real host 2026-12-24.
- Lists (`L2#/L3#` and prefix-less `->` blocks): the host owns the selection. Tap = UP/DOWN to that row, tap on the highlighted row = ENTER. Never select locally.
- Quick-key bar «Aceptar» submits the focused/active field like Enter in it; otherwise sends ENTER.
- Camera scan fills the target field and submits it; without a field it sends the code + Enter like a keyboard-wedge scanner. `BarcodeDetector`/`getUserMedia`/Wake Lock need HTTPS or `localhost`.
- `GET /api/info` returns version, Telnet target, geometry and session count — never credentials.

## Browser controls and keyboard behavior

- The legacy hamburger in `app.js` links to `/modern` and contains Visual style (Dark/Light), Keyboard, Toggle Raw, and Fullscreen. `/modern` has its own controls. Both menus include «Aviso de error: Sí/No» (`localStorage` `rf_alert`). The theme is stored in `localStorage` under `rf_visual_theme`.
- The hidden `#mobile-keyboard-proxy` input is off-screen and supports Android soft-keyboard entry. Its focus/blur must be called synchronously inside the menu button click handler because mobile browsers generally require a direct user gesture to open the keyboard.
- Android IMEs may emit `input` events with no useful `keydown` character. The proxy's input/composition handlers forward text and suppress duplicate desktop keydown/input sends; preserve this behavior when changing keyboard handling.
- `requestFullscreen()` must be initiated directly by the Fullscreen click handler. Its returned promise may reject; the current code logs a warning.
- `manifest.json` uses `display: fullscreen`. `/modern` and `/modern2` auto-request API fullscreen on the first gesture only when not already in `display-mode: fullscreen`: inside API fullscreen the browser swallows ESC (exits fullscreen), and ESC is the host's "back" key.
- F1-F8 and Escape are captured before focused inputs/browser shortcuts. On L2/L3 lists in `/modern`, the cursor row is highlighted from the Telnet snapshot; Up/Down and Enter are sent to the host, not handled as local selection. On other screens, Up/Down in editable fields moves between fields, Left/Right stays native, and arrows without text focus go to the backend.
- The connected status banner is hidden; reconnect and error status remains visible.

## Web-only compatibility adaptations

- The web client adds plain footer text after `ParseScreen` when the Velocity renderer creates no footer buttons; this covers messages such as `No hay ubicacion` without changing the Android script.
- `velocity-shim.js` `Field` Enter applies the same prefilled-field rule as `/modern` (`WebTRFParser.submitMessage`): unchanged host value → `ENTER`, else only the added chars. Keep both in sync.
- `app.js` wraps `mostrarValorDebug` to log its text in the browser console while still calling the original function.
- `velocity-shim.js` uses equal-width grid tracks for table components; CSS controls label wrapping, input readability, and shared alignment.
- Dark is the default theme; Light uses the Velocity blue `#3C88C8` and background `#F2F4F2`, with the choice persisted in browser `localStorage`.
- Plain footer notices use `.rf-footer-message`; keep that visual behavior in `app.js`/`style.css`, not in the Velocity customization.
- `backend/main.py` maps F1-F8, Escape, Enter, Tab, Backspace, and arrows to Telnet bytes. Arrows follow the host's DECCKM mode like a real VT100 (`--arrow-mode auto`, default): SS3 `ESC O A/B/C/D` while the host has sent `ESC[?1h`, CSI `ESC [ A/B/C/D` otherwise. Verified 2026-12-02 on the local host: with DECCKM off, list menus ignore SS3 and move only with CSI. Earlier logs showed CSI echoed as literal text in fields; `--arrow-mode ss3|csi` (env `RF_ARROW_MODE`) forces one encoding if a screen needs it. Verify against host behavior before changing the mapping.

## Development and checks

### Windows setup and run

From the repository root:

```powershell
py -3 -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
.\launch_trf_web_server.bat
```

Run against the configured warehouse host and enable focused diagnostics when needed:

```powershell
backend\.venv\Scripts\python.exe backend\main.py --debug-io
```

The HTTP server defaults to `0.0.0.0:8000`; browse to `http://127.0.0.1:8000` locally or `http://<computer-LAN-IP>:8000` from a phone on the same LAN. The native renderer is at `/modern`. A firewall rule may be needed for TCP port 8000. The browser needs JavaScript and WebSocket access to `/ws`.

### Syntax checks

There is no package manifest, frontend build step, or configured lint command. If Node.js is installed, check edited browser scripts with:

```powershell
node --check frontend\app.js
node --check frontend\modern.js
node --check frontend\web_trf_parser.js
node --check frontend\rf-scanner.js
node tests\parser_selftest.js
node --check frontend\velocity-shim.js
```

Check the backend with:

```powershell
backend\.venv\Scripts\python.exe -m py_compile backend\main.py
backend\.venv\Scripts\python.exe backend\main.py --help
```

If `backend\.venv` was copied from another machine and Python reports a missing interpreter path, recreate it using an installed Python version and reinstall dependencies:

```powershell
py -3.12 -m venv --upgrade backend\.venv
backend\.venv\Scripts\python.exe -m pip install --force-reinstall --no-cache-dir -r backend\requirements.txt
backend\.venv\Scripts\python.exe -c "import fastapi, uvicorn, pyte"
```

Use the Python version installed on the machine in place of `3.12` if different. Reinstalling dependencies refreshes compiled packages that may have been copied for another Python version.

## Configuration and deployment notes

- Telnet defaults: `RF_TELNET_HOST=127.0.0.1`, `RF_TELNET_PORT=23`; web defaults: `RF_LISTEN_HOST=0.0.0.0`, `RF_LISTEN_PORT=8000`.
- Useful flags include `--host`, `--port`, `--listen-host`, `--listen-port`, `--telnet-user`, `--telnet-pass`, `--reconnect-grace`, `--token`, `--debug`, and `--debug-io`. Environment equivalents are defined near the top of `backend/main.py` and in its argument help.
- `--debug` includes terminal snapshots; `--debug-io` focuses on host/Telnet traffic and session lifecycle. Session IDs appear in lifecycle diagnostics; credential values do not.
- The app assumes a VT/ANSI-compatible byte stream. `pyte` does not decode IBM 5250 data streams; that would require a different terminal backend.
- Static files are served directly by FastAPI `StaticFiles`; there is no asset fingerprinting/cache-busting build pipeline. An HTTP middleware in `backend/main.py` sets `Cache-Control: no-cache` on every response, so browsers revalidate (304 via ETag) and pick up frontend edits on a normal reload; a browser that cached a page before this header existed still needs one hard refresh.
- For use outside a trusted LAN, the README recommends TLS via a reverse proxy and configuring `RF_ACCESS_TOKEN`; avoid exposing plain Telnet or credentials to untrusted networks.

## Safe-edit conventions and gotchas

- Never edit `frontend/velocity_table_pares.js`. It is the operational Velocity-for-Android customization and must remain compatible. Make browser-specific behavior changes in `velocity-shim.js`, `app.js`, or `style.css`.
- Keep the legacy script order in `frontend/index.html`: shim first, Velocity customization second, `rf-operator.js` then the app client last. `/modern` uses `modern.html` and must not load either Velocity file.
- Keep both pages on the same origin and reuse `rf_session_id` in `sessionStorage`; renderer navigation should not create a new Telnet session.
- Keep wire message types compatible: `screen` from server; `text`, `key`, and `raw` from browser. Coordinate key names with `KEYMAP` in `backend/main.py`.
- Preserve the server's single Telnet connection per retained session; do not reconnect Telnet merely because a WebSocket temporarily disconnects. Keep shutdown cleanup immediate.
- The environment variable `RF_TELNET_PASS` and CLI `--telnet-pass` are secrets. Never add real credentials to source, README, logs, or tests.
- Do not change the 40-column / 25-row defaults or terminal encoding assumptions without checking the actual warehouse host and Velocity screen expectations.
- Validate operational behavior against the changing live warehouse host when needed; do not substitute a static terminal simulation.
