# REVIEW.md — how this repo is judged

Ratified with the constitution (`02-DOCS/wiki/sdd/constitution.md` v1.0.0). Reviewers read this first.

## Summary format

Start every review summary with a count, before anything else: `N findings: X blockers, Y nits`.

Nit cap: **3** nits per review; the rest are dropped.

## What failure looks like here

The defect classes that actually hurt this project:

1. **Editing `frontend/velocity_table_pares.javascript`** — the Android Ivanti Velocity customization must stay byte-identical (constitution 4). Any diff touching it is a blocker, no exceptions.
2. **Wire drift** — a new `text`/`key`/`raw` variant or `KEYMAP` key added on one side only (constitution 6). Browser and backend disagreeing about key names breaks input silently.
3. **Credential leakage** — a password, token or user value in source, a log line, a test fixture or a README example (constitution 12). Blocker.
4. **Telnet re-establishment on WebSocket loss** — reconnecting Telnet when only the WS dropped, or deferring shutdown cleanup (constitution 8). Loses the operator's session.
5. **Broken gesture chain** — the `#mobile-keyboard-proxy` focus/blur no longer called synchronously inside the click handler, or `requestFullscreen()` no longer called directly from the Fullscreen click (AGENTS.md). The Android keyboard / fullscreen stop working.
6. **Script-order or global breakage** — `index.html` reordered, or a global removed that `velocity_table_pares.javascript` reads (constitution 5).
7. **Re-render per keystroke** — a snapshot or input event triggering a full re-render (constitution 15).
8. **Terminal geometry change** — 40×25 defaults or VT/ANSI assumptions altered without a recorded live-host check (constitution 7).

## Paths to skip

- `frontend/velocity_table_pares.javascript` — read-only operational file; never review it for changes (flag if it *was* changed), never suggest edits.
- `backend/.venv/` — virtual environment, ignored.
- `02-DOCS/` — documentation and SDD artifacts; review only for contradiction with `constitution.md`.

## Always-human paths

Credential handling, `RF_ACCESS_TOKEN` / auth, Telnet negotiation (`TelnetFilter`, IAC handling), and anything in `backend/main.py` that reads or writes secrets. Listing them here informs reviewers; enforcement lives in `.rsc/sello-config.json` under `risk.raise` (read by `rsc risk`) — note the sello is currently **disabled** (`rsc sello status`), so these entries take effect when it is enabled.
