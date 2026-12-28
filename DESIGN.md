---
name: Muxpay
description: Deep space, violet. Many deposit addresses falling into one vault
colors:
  night: "#0b0620"
  plate: "#170f38"
  plate-sunk: "#110a2c"
  plate-raised: "#20164a"
  rule: "#2e2260"
  rule-strong: "#4a3a8c"
  ink: "#f4efff"
  ink-soft: "#c9bdee"
  ink-faint: "#a193cf"
  action-violet: "#8b5cf6"
  action-magenta: "#e14bd0"
  link: "#c3adff"
  sky: "#5fd4ff"
  mint: "#2fd392"
  coral: "#ff5d7a"
  amber: "#ffc04d"
  refunded-violet: "#b79cff"
typography:
  display:
    fontFamily: "Unbounded Variable, system-ui, sans-serif"
    fontWeight: 700
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "tnum"
  address:
    fontFamily: "Atkinson Hyperlegible Mono Variable, ui-monospace, monospace"
    fontSize: "0.9em"
rounded:
  plate: "4px"
  control: "10px"
  panel: "18px"
  pill: "999px"
---

# Design System: Muxpay

## Overview

One night ground lit by three nebulae (violet top left, magenta top right, sky at the bottom)
and a sparse field of stars, fixed behind every page. Panels are plates of dark glass with a
lit violet rim. The owner asked for this look by name ("espacio violeta"): dark, violet, with
vivid gradients and glow. There is a single dark theme.

The picture of the product is the fan on the landing page: four invoices, each with its own
address whose tail is tinted, wired into one glowing vault. It is the only decorative motion
in the interface and it stops under `prefers-reduced-motion`.

Three surfaces share the world: the landing (`/`), the merchant panel (`/app`) and the
payer's checkout (`/pay/<vault>/<id>`).

## Colors

- **Night** (#0b0620): the ground. **Plate** (#170f38), **Plate Sunk** (#110a2c) and
  **Plate Raised** (#20164a): panels, the wells inside them, and controls.
- **Action**: violet (#8b5cf6) into magenta (#e14bd0), as a gradient on primary buttons and
  the wordmark roundel, with a violet glow. It marks things you can press.
- **Sky** (#5fd4ff): "live", the current step, the testnet plate, focus rings.
- **Mint** (#2fd392): money that arrived. **Amber** (#ffc04d): arrived short, warnings.
  **Coral** (#ff5d7a): money still owed and errors, nothing else.
- **Ink** (#f4efff), **Ink Soft** (#c9bdee), **Ink Faint** (#a193cf): text in three steps,
  all tinted violet so nothing on the ground reads grey.

Every color is a token at the top of `frontend/src/styles.css`.

## Typography

- **Unbounded** for the wordmark, `h1` and `h2`. Weight and size carry emphasis; there is no
  gradient text.
- **Atkinson Hyperlegible Next** for everything else. It keeps 0/O and 1/l/I apart, which is
  the job when the content is Stellar addresses.
- **Atkinson Hyperlegible Mono** only for addresses, hashes and code.
- No eyebrow labels above headings.

## Components

- **Buttons**: pills. Primary is the action gradient with glow, one per region. Secondary is a
  raised plate with a strong rule. Quiet is text only.
- **Status plates**: rectangular, fixed width, with the word always present: mint (paid),
  amber (partial), violet (overpaid), coral (expired), outlined (pending, refunded). A plate
  flips when an invoice changes state.
- **Steps**: stations on one line, used for setup, the getting-started guide and the
  checkout's "how to pay".
- **Panels**: 18px radius, a full rim (never a bar down one side), never nested.
- **Checkout QR code**: dark on white, so it scans.
- No modals: forms open inline.

## Layout

The landing is a 72rem column: hero (text left, fan right, stacked below 900px), the
wallet-versus-Muxpay comparison, three numbered steps (a real sequence), the custody rules,
and a closing call to action. The panel is a 78rem column; setup pages are 44rem; the
checkout ticket is 32rem. Tables scroll sideways inside their panel on narrow screens.

## Don't

- Don't use coral for anything that is not owed or an error.
- Don't add a second decorative animation.
- Don't use monospace outside addresses, hashes and code.
- Don't put text on the nebulae without a plate under it when it is longer than a heading.
