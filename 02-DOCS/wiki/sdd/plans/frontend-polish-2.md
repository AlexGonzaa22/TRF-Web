---
type: plan
title: Plan — Frontend polish 2 (text scale · connection-status dot · copy screen)
description: Structure-level plan for the second frontend pass — one task per feature plus a verify/close task, on both renderers.
tags: [sdd, plan]
timestamp: 2026-12-02T00:00:00Z
topic: sdd
slug: frontend-polish-2
status: approved
---

# Plan — Frontend polish 2

> Spec: [../specs/frontend-polish-2.md](../specs/frontend-polish-2.md) · Constitution: [../constitution.md](../constitution.md) · Status: approved (user "continua", 2026-12-02)

## 0. Global Constraints

- **Frozen file:** `frontend/velocity_table_pares.javascript` byte-identical, sha256 `40af798d…a8879` (constitution 4, AC6).
- **Script order** of `index.html` unchanged; `/modern` loads no Velocity file (constitution 5).
- **No backend / wire / KEYMAP / 40×25 change** (constitution 6–8).
- **Additive only:** the T005 send gate and 4-state machine are untouched; the dot only reads `connState`, frame arrival and server `error` messages — no `connect()` call, no timers of its own beyond the CSS animation.
- **Single paths:** `--rf-scale` is the only text-scale mechanism; `copyScreen()` is the only clipboard path per page.
- **Touch floors:** every `min-height: 44px` / 44px box stays as is; only `font-size` values are scaled.
- **Raw view palette** `#000` / `#33ff33` unchanged.
- **Copy (UI strings)** in Spanish.

## 1. Architecture

```text
style.css   :root --rf-scale (default 1) · html font-size = 16px × scale
            every explicit font-size → calc(<base> × var(--rf-scale, 1))
            .rf-conn-dot (+ is-live pulse / is-reconnecting / is-error) · .rf-toast
modern.css  clamp() font-sizes wrapped in calc(… × var(--rf-scale, 1))
velocity-shim.js  fontSize(n) → calc(n px × scale)   (API surface unchanged)
app.js / modern.js (each, self-contained, no new global):
  applyTextScale(step)  ← localStorage rf_text_scale, steps 0.8/1/1.25/1.5
  connDot + setConnDot() ← called from setState() and on server "error"
  pulseConnDot()        ← called on each "screen" frame
  copyScreen()          ← navigator.clipboard (secure ctx) → execCommand fallback
  showToast(text)       ← brief role=status notice ("Copiado ✓" …)
```

## 2. Decisions

- **Red ("error") source:** the client never enters `error` today; the only error signal is the server's `{"type":"error"}` (Telnet unreachable), followed by a close. A display-only `hostError` flag is set by that message and cleared by the next `screen` frame; while set the dot is red (otherwise amber during `reconnecting`). `connState` itself is not touched.
- **Copy text:** rows are newline-joined with trailing spaces trimmed per row (40-col padding is noise in a support paste).
- **Text −/+ keep the menu open** so the operator can step several times; "Copiar pantalla" closes it.
- **Hamburger glyph** (24px in a fixed 44px box) is not scaled — it is an icon, and scaling would break its box.

## 3. Tasks

| ID | Task | AC | Risk | Done-check | Deps |
|----|------|----|------|-----------|------|
| T001 | Text scale: CSS `--rf-scale` + calc() in `style.css`/`modern.css`/shim `fontSize`; menu items Texto −/+/normal + persistence in `app.js`/`modern.js` | 1, 2, 7 | 1 | `node --check` ok; CDP shot at 1.0 vs 1.25 shows larger text; 44px floors intact | — |
| T002 | Connection dot: `.rf-conn-dot` CSS + `setConnDot`/`pulseConnDot` in both clients | 3, 4 | 1 | grep: dot code calls no `connect(`/`setTimeout`; CDP shot amber with server down | — |
| T003 | Copy screen: menu item + `copyScreen` + `showToast` in both clients | 5 | 1 | CDP: toast "Copiado ✓"; clipboard text equals rows | — |
| T004 | Verify + close: syntax gate, frozen sha256, verification note, decisions/index/worklog, commit on `main` | 6, 7 | 0 | all checks green and recorded | T001–T003 |
