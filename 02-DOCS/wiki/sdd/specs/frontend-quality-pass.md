---
type: spec
title: Spec — Frontend quality pass (visual + mobile UX + stability)
description: WHAT and WHY for the first quality pass over the TRF-Web frontend — Spanish copy, touch-first UI, visible reconnection, consistent theming.
tags: [sdd, spec]
timestamp: 2026-12-02T00:00:00Z
topic: sdd
slug: frontend-quality-pass
status: clarified
---

# Spec — Frontend quality pass

> Slug: `frontend-quality-pass` · Status: clarified · Created: 2026-12-02
> Inherits: [constitution v1.0.0](../constitution.md)

## Problem & why

The web bridge is supposed to be the browser way of operating the warehouse RF
application. Today it reads as an emergency tool next to Ivanti Velocity on
Android: the menu mixes English and Spanish, several controls are smaller than
comfortable for a gloved finger, a Wi-Fi drop is invisible until it hurts, the
raw view ignores the active theme, and screen content is dictated by the host
and the untouchable Velocity script. The cost is not a bug — it is adoption:
operators keep using Velocity, and the bridge's purpose (AGENTS.md goal) stays
unrealized.

## Cost of not building it

Operators continue on Velocity for daily work and the web bridge remains a
fallback. Every backend improvement becomes less visible to the people it
serves, and the gap between the web experience and the Android one keeps
widening until the project loses its reason to exist in the warehouse.

## The cheapest alternative

A CSS-only pass: fix contrast and make touch targets 44px. It removes part of
the readability/touch pain and nothing else — the bilingual copy, the invisible
reconnection, the raw-mode theme mismatch and the jank remain. Not enough for
the "first quality pass" the user asked for.

## Goals

- The web UI is coherent, legible and touch-first: one language, comfortable
  targets, visible focus, no notch collisions.
- All interface copy (menu, states, notices) is in Spanish.
- A lost connection is always visible, input is never sent blind, and the
  operator's Telnet session survives a brief Wi-Fi drop.
- Screen rendering stays snapshot-driven and smooth; nothing re-renders per
  keystroke.

## Non-goals / out of scope

- Redesigning the content or layout of the host's screens — that belongs to
  the warehouse host and the Velocity script, which stay byte-identical.
- New features: no PWA/installability, no new menu items beyond what exists
  today (Visual style, Keyboard, Toggle Raw, Fullscreen), no i18n beyond
  Spanish.
- No always-visible connected-state indicator: only problem states
  (reconnecting, error) are surfaced; connected is implied by the rendered
  host screen (decided in clarify, 2026-12-02).
- No new assets or page chrome (favicon, PWA manifest, icons) beyond what the
  page already loads.
- Any change to the wire protocol, the key mapping, the 40×25 terminal
  assumptions, or the Telnet/session semantics in the backend.
- Performance metrics panels or visible latency instrumentation.
- Any backend change for this spec: the existing reconnect grace covers the
  stability workstream.

## Users & context

Warehouse operators on Android phones inside the building, with intermittent
Wi-Fi, sometimes with gloves, doing RF transactions one at a time. Occasional
use from a desktop browser. They know the Velocity screen layout from Android;
the web frame around it is what this spec improves.

## What the user can do

Any operator with access to the bridge can — **on either renderer**, the
legacy Velocity-based page (`/`) and the native `/modern` page; both are part
of the web UI this spec covers (scope decision, clarify 2026-12-02):

- See problem states the moment they happen (reconnecting, error); the
  connected state is implied by the host screen rendering (no permanent
  indicator).
- Read the whole interface in Spanish, in both Dark and Light themes.
- Operate every control with one finger, including the floating menu, theme
  submenu, and screen buttons.
- Keep working through a brief Wi-Fi drop: the session is reattached, the
  latest host screen is shown, input re-enables.
- Know when input is disabled during reconnection (nothing is sent silently).
- Use the existing keyboard path (F1–F8, Escape, arrows, Tab, Enter,
  Backspace) on a desktop browser, unchanged.

## What result they get

Reference: the **approved visual direction** below, ratified by the user on
2026-12-02 as the "yo propongo, tú apruebas" reference for this spec. The
result is measured against this checklist, not against a screenshot the agent
judges "alike":

1. **Language:** menu items, theme submenu, all connection states and notices
   in Spanish (e.g. "Estilo visual", "Oscuro", "Claro", "Teclado", "Ver bruto",
   "Pantalla completa", "Conectando…", "Conectado", "Conexión perdida —
   reconectando…"). The operator never sees English UI text.
2. **Touch:** every interactive element (menu items, theme buttons, screen
   buttons, fields) has a target of at least 44×44 CSS px; text inputs use a
   font size that prevents mobile browsers from zooming on focus.
3. **Legibility:** body text has a contrast ratio of at least 4.5:1 against
   its background (at least 3:1 for large text) in both themes; focused
   editable fields show a focus ring at least 2px wide with at least 3:1
   contrast against the field background; read-only values use a different
   background-color and text color than editable fields (verifiable in
   computed styles).
4. **Notch/safe-area:** the floating menu and status banners do not collide
   with device safe areas on notched phones.
5. **Raw view:** the raw terminal view stays a black-background/green-text
   terminal in both themes (intentional, not a theming bug).
6. **Reconnection:** on Wi-Fi loss the operator sees the "Conexión perdida —
   reconectando…" state, fields and buttons are disabled (not just greyed),
   nothing typed is sent; on reconnection the latest host screen renders and
   input re-enables.
7. **Continuity:** a Wi-Fi drop under 60 seconds does not cost the Telnet
   session — the operator lands back on the host's current screen without
   re-logging.

## What it must respect

- Constitution 4: the Android Velocity script stays byte-identical; all
  browser-specific behaviour changes live in the web-only files.
- Constitution 5: script load order in the page is unchanged.
- Constitution 6: wire message types (`screen` from server; `text`, `key`,
  `raw` from browser) and the key mapping stay compatible.
- Constitution 7: 40×25 defaults and VT/ANSI assumptions untouched.
- Constitution 8: one Telnet connection per retained session; a WebSocket
  drop never re-establishes Telnet; shutdown cleanup stays immediate.
- Constitution 14: touch + keyboard floor — F1–F8, Escape, arrows and the
  mobile soft-keyboard proxy flow keep working exactly as before.
- Constitution 15: rendering stays snapshot-driven; no re-render per
  keystroke; the retained-session model is preserved.
- AGENTS.md gesture chains: the mobile keyboard proxy focus/blur stays
  synchronous inside its menu button's click handler; fullscreen is still
  requested directly from its click handler.
- Decisions log: quality bar is the "estatus actual" (syntax checks + live
  host validation); no new tooling implied.

## How it proves it

- Syntax gate per constitution 2: `node --check` on the edited browser
  scripts, `py_compile` + `--help` on the backend (untouched, sanity only).
- Live-host validation per constitution 3: a state checklist run against the
  changing warehouse host — connected Dark, connected Light, raw view,
  keyboard path (F1–F8, Escape, arrows) on desktop, and one Wi-Fi drop under
  60s with reattachment. Screenshots/console excerpts per state remain in
  `02-DOCS/wiki/sdd/verifications/frontend-quality-pass-<date>.md`.
- Byte-identity of the Velocity script checked against the pre-change hash
  (constitution 4 / DoD).
- Target sizes and contrast verified in browser dev tools on the changed
  screens; the checklist results (pass/fail per criterion) stay in the
  verification file.

## Behaviour

- **Main path:** operator opens the page → sees the Spanish "Conectando…"
  state → host screen renders → works with fingers or keyboard → toggles
  theme/raw/fullscreen from the Spanish menu, all persisted where they are
  today (theme choice, session per tab).
- **Edge cases:** Wi-Fi drops and returns within the 60s grace → visible
  reconnecting state, host-sending input disabled throughout (local menu
  actions keep working), latest host screen on return; very long drop (beyond the host's session life) → the error state
  shows, the operator sees the host's own re-entry flow, no fake "reconnected"
  claim; raw mode toggled live → switches without reconnecting, in the
  terminal palette in both themes; narrow notched phone → menu and banners
  clear the safe area.
- **Error paths:** repeated reconnection failures keep the banner visible
  with the same message and the existing backoff rhythm (no new, faster
  hammering); nothing is revealed about credentials or the backend; disabled
  controls are truly non-sending, not merely styled disabled.

## Acceptance criteria

1. Given the web UI in any state (menu open or closed, any theme), When the
   operator reads the interface, Then every menu item, state and notice is in
   Spanish — no English UI text visible.
2. Given a rendered screen, When any interactive element (menu items, theme
   buttons, screen buttons, fields) is measured in dev tools, Then its touch
   target is ≥44×44 CSS px.
3. Given a connected session, When Wi-Fi is cut for under 60s and restored,
   Then the Telnet session survives (the host's current screen returns without
   re-login) and input re-enables.
4. Given a lost connection, When the operator types or presses buttons, Then
   nothing is sent to the host and the reconnecting state is visible; when
   reconnection completes, no buffered input is sent (no double-send, no
   stale input).
5. Given any screen snapshot, When it renders, Then rendering remains
   snapshot-driven — no per-keystroke re-render is introduced.
6. Given the Light theme, When the operator toggles raw mode, Then the raw
   view shows the black/green terminal palette and is legible.
7. Given a desktop browser, When F1–F8, Escape, arrows, Tab, Enter and
   Backspace are used, Then their behaviour is unchanged from today's
   mapping.
8. Given the finished change, When the Velocity script file is compared to its
   pre-change hash, Then it is byte-identical.
9. Given a notched phone, When the page loads, Then the floating menu and
   status banners do not overlap the device safe area.
10. Given the Light and Dark themes, When the operator reads labels, values
    and footers, Then body-text contrast is ≥4.5:1 (or ≥3:1 for large text)
    against its background in both themes, focused editable fields show a
    focus ring ≥2px wide with ≥3:1 contrast against the field background,
    and read-only values have a different background-color and text color
    than editable fields (measured in dev tools).

## Points to clarify

- **suposición tomada** — the visual direction is "refinement in place"
  (approach A): same structure, palette/contrast/44px/safe-area/copy fixes,
  no component re-skin, no dual layout. *Base:* the user approved it in the
  design presentation (2026-12-02); it is the reference of "What result they
  get". *Riesgo:* if the operator experience still feels "old" after the
  pass, the follow-up is approach B (re-skin), which changes acceptance
  criteria 1–3 and 9–10. *Validada:* the user confirmed it still holds in
  clarify (2026-12-02).
- **suposición tomada** — reconnection means visible state + input disabled,
  not blind queuing of input sent during the drop. *Base:* after a drop the
  host's screen may have changed; replaying buffered keystrokes could execute
  the wrong action in the warehouse (flagged in the design presentation,
  user approved A+A on 2026-12-02). *Riesgo:* operators perceive lost
  in-progress typing; if continuity is prioritized over safety, this becomes
  a queuing decision and acceptance criterion 4 changes. *Validada:* the
  user confirmed it still holds in clarify (2026-12-02).
- **decisión diferida** — latency/quality metrics in the menu (chosen
  "reconexión + render" without metrics on 2026-12-02); out of this cycle by
  explicit choice.
- **área no formulable** — "same screen" detection that a future partial
  input queue would need; suspected to exist, not yet sharp enough to phrase.
- **suposición tomada** — the ≥44px touch-target bar (acceptance criterion 2)
  is met for narrow host-dictated fields (3–4 chars) by web-frame padding or
  minimum touch area around the field, without changing the host grid, the
  field width or the Velocity script. *Base:* constitution 7 (40×25
  untouched) + non-goal "no host-layout redesign"; the 44px bar is a
  touch-target property of the frame, not of the host field. *Riesgo:* if
  the planner finds padding breaks the host layout's alignment, criterion 2
  narrows to "≥44px height" and this assumption is re-recorded. *Validada:*
  the user confirmed it still holds in clarify (2026-12-02).
- **suposición tomada** — local-only menu actions (theme, raw toggle,
  fullscreen, keyboard) remain usable during a dropped connection; only
  host-sending controls (screen fields and buttons) are disabled. *Base:*
  they send nothing to the host, so disabling them is pure friction; the
  reconnecting banner already signals the state. *Riesgo:* if the operator
  expects the whole UI to freeze while reconnection is pending, this narrows
  to "all menu items disabled" and the menu's behaviour section changes.
- **suposición tomada** — a tap or keystroke made during a dropped
  connection is dropped (consistent with the current transport, which sends
  nothing while the socket is closed); there is no per-tap "not sent"
  notice — the reconnecting banner is the feedback. *Base:* a per-tap toast
  is extra UI nobody asked for; the drop is already visible. *Riesgo:* if
  operators report lost taps, a dropped-input notice becomes a follow-up and
  acceptance criterion 4 gains a line.

## Clarifications

- 2026-12-02 — **Q1, connection-state visibility.** Q: must the "connected"
  state be visible at all times, or only the problem states? Decision:
  **only problem states are surfaced** — reconnecting and error banners show;
  connected is implied by the host screen rendering. Why: AGENTS.md already
  hides the connected banner, and a permanent indicator is chrome nobody
  asked for. Baked into "What the user can do" and Non-goals.
- 2026-12-02 — **Three suposiciones validated.** Visual direction A,
  reconnection without input queuing, 44px via web-frame padding: the user
  confirmed all three still hold ("las 3 siguen en pie"). Marked `*Validada*`
  in Points to clarify.
- 2026-12-02 — **Two new suposiciones tomadas.** Local menu actions stay
  usable during a drop; taps/keys during a drop are silently dropped (no
  per-tap notice, the reconnecting banner is the feedback). Recorded in
  Points to clarify with their basis and risk.
- 2026-12-02 — **One decisión diferida left.** Latency/quality metrics stay
  out of this cycle by explicit user choice; not reopened.
- 2026-12-02 — **One área no formulable noted, not graduated.** "Same
  screen" detection remains a prerequisite of a future input queue, not of
  this build.
- 2026-12-02 — **Non-goal added.** No new assets or page chrome (favicon,
  PWA manifest, icons) "just in case".
- 2026-12-02 — **Scope decision: `/modern` is in scope (from analyze F1).**
  Q: does this quality pass cover the `/modern` renderer, or is it an explicit
  Non-goal? Decision: **include it** — AC1 ("no English UI text visible, in
  any state") cannot pass on `/modern` otherwise, and the operator uses both
  pages. Why: the user chose "Incluirlo" at the analyze gate (2026-12-02);
  `modern.css` already consumes the shared tokens and `modern.js` already
  drops sends while the socket is closed, so the extension is low-cost.
  Baked into "What the user can do".

## Revisions

- 2026-12-02 — **User approval: YES.** The user read the final spec (post fresh-eyes
  fixes) and approved it; stage 2 continues to `clarify`, which validates the typed
  assumptions before `plan`.
- 2026-12-02 — Fresh-eyes review (fresh-context subagent, spec + constitution
  only) returned two findings, fixed inline: (1) legibility bar was not
  binary — replaced "comfortable contrast / unmistakable focus ring" with
  measurable WCAG-contrast thresholds in "What result they get" #3 and
  acceptance criterion 10; (2) added the typed assumption for narrow
  host-dictated fields reaching 44px via web-frame padding.
