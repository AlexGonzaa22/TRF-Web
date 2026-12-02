---
type: spec
title: Spec — Frontend polish 2 (text scale · connection-status dot · copy screen)
description: WHAT and WHY for a small second visual/UX pass — operator text sizing, a glanceable connection-status indicator, and one-tap copy of the current screen, on both renderers.
tags: [sdd, spec]
timestamp: 2026-12-02T00:00:00Z
topic: sdd
slug: frontend-polish-2
status: clarified
---

# Spec — Frontend polish 2

> Slug: `frontend-polish-2` · Status: clarified · Created: 2026-12-02
> Inherits: [constitution v1.0.0](../constitution.md) · Extends: [frontend-quality-pass](frontend-quality-pass.md)

## Problem & why

The first quality pass (T001–T007) fixed language, contrast, touch, safe-area and
reconnection visibility. Three everyday operator pains remain, all frontend-only
and low-risk:

1. **Text is one fixed size.** An operator in gloves, at a distance, or with tired
   eyes has no way to make the host screen bigger without pinch-zooming the whole
   browser (which rescales the page and the fixed menu and is a second thing to learn).
2. **Connection state is only a text banner to read.** There is no glanceable signal
   at the corner of the eye that the bridge is alive — or that it has dropped.
3. **No way to capture the screen.** When the operator hits a message they cannot act
   on, there is no one-tap way to copy what is on screen for support.

None of these needs a backend change or the frozen Velocity script.

## Cost of not building it

Operators keep fighting small text with browser pinch-zoom (and losing the app's
controls in the process); they discover a Wi-Fi drop only when a transaction already
failed; and support requests arrive as vague "the screen said something" with nothing
concrete to show. All three are small, cheap, frontend-only fixes.

## The cheapest alternative

Do nothing and tell operators to pinch-zoom the browser for size. That fights the app
(pinch-zoom rescales the whole page and the fixed menu, and is a second interaction to
learn), and leaves the connection-glance and copy gaps untouched. Not enough.

## Goals

- The operator can set the text size of the whole UI (host screen, menu, banners) to a
  comfortable scale, persisted per browser, on both renderers.
- The operator can tell at a glance whether the bridge is connected, and see clearly
  when it is reconnecting or has errored.
- The operator can copy the current screen text with one tap, for support or their own
  reference.

## Non-goals / out of scope

- No backend change, no wire-protocol change, no KEYMAP change (constitution 6–7).
- No change to the frozen Velocity script or the 40×25 terminal assumptions
  (constitution 4, 7).
- No PWA/manifest, no new page chrome beyond the small status dot (pass-1 non-goals
  still hold).
- No per-tap "not sent" toasts, no input queuing, no metrics panels (pass-1 non-goals,
  still held).
- No i18n beyond Spanish.
- The connection dot does **not** interpret "no recent frame" as an error: the backend
  re-sends a `screen` only when the host screen changes, so a static, waiting screen
  legitimately produces no frames; the dot reflects socket/connection state, not frame
  recency (Points to clarify).
- Out of this cycle by the user's 2026-12-02 scope choice: theme "auto (system)", the
  F1–F8 help overlay, haptics, and any "data-stale" heartbeat (that last needs a
  backend change).

## Users & context

Same as pass 1: warehouse operators on Android phones inside the building, intermittent
Wi-Fi, sometimes with gloves, doing RF transactions one at a time; occasional use from a
desktop browser. This pass is about comfort (text size), trust (am I connected?) and
capture (copy).

## What the user can do

On either renderer (`/` and `/modern`):

- Choose the text size — smaller / larger / normal — from the menu; the choice persists
  in the browser and applies immediately to the host screen, the menu and the banners.
- See a small status dot near the menu: a brief green pulse when a screen frame arrives
  (the bridge is live), a steady amber while reconnecting, a steady red on error. When
  stably connected and idle the dot is quiet (no permanent chrome).
- Tap "Copiar pantalla" in the menu to copy the current screen text to the clipboard.

## What result they get

Reference — a checklist, not a screenshot the agent judges "alike":

1. **Text scale:** the menu exposes "Texto −", "Texto +", "Texto normal"; each step
   moves a single scale factor through 0.8 / 1.0 / 1.25 / 1.5; the host rows, fields,
   buttons, menu and banners all scale with it; the choice persists in `localStorage`
   under `rf_text_scale` and is re-applied on load on both pages; the pass-1 44px touch
   floors are unchanged.
2. **Connection dot:** a small dot sits at top-right, just left of the hamburger; on
   each received `screen` frame it pulses green briefly and returns to quiet; while
   `reconnecting` it is steady amber; on `error` it is steady red; it is quiet (not
   persistently lit) during initial connecting and when stably connected; it carries
   `aria-hidden` (the text banner already announces state to assistive tech).
3. **Copy:** "Copiar pantalla" copies the current screen rows (newline-joined) to the
   clipboard and shows a brief "Copiado ✓"; if no screen is present yet it shows a
   brief "Sin pantalla aún"; over a secure context (127.0.0.1 / https) it uses
   `navigator.clipboard`, and over a plain-HTTP trusted-LAN `http` it falls back to
   `execCommand('copy')`; a rejection shows a brief "Error al copiar".

## What it must respect

- Constitution 4–5: the frozen file stays byte-identical; script load order unchanged.
- Constitution 6–8: wire / KEYMAP / 40×25 / session semantics unchanged; no backend
  change.
- Constitution 14: the touch + keyboard floor holds — the three new menu items are ≥44px
  (pass-1 AC2) and the soft-keyboard proxy / fullscreen gesture chains are untouched.
- Pass-1 invariants: the T005 send gate and the 4-state machine are preserved; the dot
  only **reads** `connState` and frame arrival — it never triggers a connection, so the
  "no new connection timers" invariant holds (the dot adds no retry logic).
- Pass-1 AC6: the raw view keeps its `#000`/`#33ff33` palette; the text scale scales the
  raw view's size too, without touching its colours.
- Pass-1 AC10 contrast: the new menu items inherit the pass-1 menu contrast; the dot is
  decorative (`aria-hidden`) but is visually distinct in both themes.

## How it proves it

- Syntax gate (constitution 2): `node --check` on the edited browser scripts
  (`app.js`, `modern.js`); `py_compile` + `--help` on the backend as sanity (untouched).
- Rendered proof: Chrome-DevTools-Protocol screenshots of both pages at scale 1.0 and
  1.25 (text visibly larger), the dot in its amber (reconnecting) and green-pulse
  (live) states, and the copy confirmation — captured via `tmp/cdp_shot.py` into
  `02-DOCS/wiki/sdd/verifications/frontend-polish-2-2026-12-02.md`.
- Code trace: the dot handler reads only `connState` + frame arrival (no `connect()`
  call); the copy helper is the single clipboard path; the scale is the single
  `--rf-scale` consumer; the frozen-file sha256 equals the `40af798d…a8879` baseline.
- No-runner bar (constitution 2–3): static + rendered + code-trace is the evidence; the
  live-host pass of pass 1 (AC3/AC7) is unaffected by this change.

## Behaviour

- **Main path:** operator opens the page → text is at their saved scale (or normal) →
  they tap "Texto −/+" any time and it persists → the dot pulses green as host screens
  arrive → on a Wi-Fi drop the dot goes amber and the banner shows → on return the dot
  pulses again and the controls re-enable → "Copiar pantalla" puts the screen text on
  the clipboard with a brief "Copiado ✓".
- **Edge cases:** scale clamps at 0.8 (min) and 1.5 (max); "Texto normal" returns to
  1.0; a corrupted or absent `rf_text_scale` falls back to 1.0; copy with no screen yet
  → "Sin pantalla aún"; copy on plain-HTTP LAN without `navigator.clipboard` → the
  `execCommand` fallback; the dot while stably connected and idle → quiet (hidden), not
  a permanent light.
- **Error paths:** a clipboard rejection → a brief "Error al copiar", no unhandled throw;
  the dot never blocks or re-triggers the connection — it is display-only.

## Acceptance criteria

1. Given the menu open, When the operator taps "Texto −", "Texto +" or "Texto normal",
   Then the text size of the host screen, fields, buttons, menu and banners moves to
   the previous / next / normal step (0.8 / 1.0 / 1.25 / 1.5) and is applied
   immediately.
2. Given a chosen text scale, When the page is reloaded or the operator navigates
   `/` ↔ `/modern`, Then the same scale is applied (persisted in `rf_text_scale`); an
   invalid or absent value yields 1.0.
3. Given a connected session, When a `screen` frame arrives, Then the status dot pulses
   green briefly and returns to quiet; when stably connected and idle the dot is not
   persistently lit.
4. Given a Wi-Fi drop, When the client enters `reconnecting`, Then the dot is steady
   amber; when it enters `error`, Then the dot is steady red; the dot does not initiate
   or alter any connection attempt (it reads state only).
5. Given a rendered screen, When the operator taps "Copiar pantalla", Then the current
   screen rows (newline-joined) are on the clipboard and a brief "Copiado ✓" is shown;
   when no screen is present, a brief "Sin pantalla aún" is shown.
6. Given the finished change, When the frozen Velocity file is compared to its
   baseline, Then it is byte-identical (sha256 `40af798d…a8879`); when `node --check`
   runs on the edited scripts, Then it exits 0.
7. Given both themes and both renderers, When the three features are used, Then the raw
   view keeps its `#000`/`#33ff33` palette and the pass-1 44px touch floors still hold
   for the new menu items.

## Points to clarify

- **suposición tomada** — the "en vivo" indicator reflects **socket/connection state**,
  not frame recency. *Base:* the backend re-sends a `screen` only when the host screen
  changes (RF_SETTLE_MS idle), so a static, waiting screen legitimately produces no
  frames; flagging "no recent frame" as an error would false-positive on every normal
  idle screen — the live target today is an Ubuntu login that never changes yet is
  perfectly healthy. *Riesgo:* if the operator specifically wants a "data is stale"
  signal, that needs a server-side heartbeat (a backend change, out of scope); the dot
  stays a connection-state indicator for now. *Validada:* re-framed to the user
  2026-12-02 as a "connection-status dot".
- **suposición tomada** — a brief green **pulse** (not a permanent dot) signals "live",
  honouring pass-1's "no permanent connected indicator" decision while still giving the
  "en vivo" feedback the user asked for. *Base:* pass-1 clarify Q1 chose
  problem-states-only; the user's new request is met via a transient pulse on frame
  arrival rather than a permanent light. *Riesgo:* if the pulse feels noisy it can
  become a short steady-then-fade; low impact.
- **suposición tomada** — text scale is a single global factor applied to font-sizes
  only (a `--rf-scale` custom property + `calc()`), not a page `zoom`. *Base:* `zoom`
  would also scale layout/widths, overflow a narrow phone at large scales and misplace
  the fixed menu; scaling font-sizes keeps the pass-1 44px touch floors and column
  alignment intact. *Riesgo:* a host screen with very long labels may wrap more at 1.5
  — acceptable, and the operator's explicit choice.
- **suposición tomada** — the copy uses `navigator.clipboard` with an
  `execCommand('copy')` fallback for plain-HTTP LAN. *Base:* 127.0.0.1 / https are
  secure contexts (clipboard API available); a trusted-LAN `http` deployment is the
  documented use case and may lack the API. *Riesgo:* `execCommand` is deprecated but
  still functional in the target browsers; worst case it also fails and the operator
  sees "Error al copiar".

## Clarifications

- 2026-12-02 — **Scope (user "Mis 3 (recomendado)").** Q: which of the proposed
  features to build? Decision: **text scale + connection-status dot + copy screen**;
  tema-auto and the F1–F8 help overlay stay out of scope (revisable in a later pass).
  Baked into Non-goals.
- 2026-12-02 — **Indicator re-framed from "stale" to connection-state.** Q: should a
  connected-but-frameless screen be flagged? Decision: **no** — frame recency is not a
  health signal in this change-only `screen` model; the dot reflects socket state
  (green pulse on frame, amber reconnecting, red error). Recorded in Points to clarify.

## Revisions

- 2026-12-02 — **Scope approved by the user** ("Mis 3 (recomendado)"); spec status
  `draft` → `clarified` after the two clarifications above. Next: `plan`.
