---
name: Muxpay
description: An arrivals board for payments on a Stellar vault
colors:
  station-night: "#0f2547"
  station-night-deep: "#0a1a33"
  sign-ivory: "#f4f1e8"
  sign-haze: "#b4c1da"
  signal-yellow: "#f2b705"
  signal-ink: "#221a00"
  action-blue: "#1f56d6"
  action-blue-deep: "#1745b2"
  concourse: "#e6eaf1"
  panel: "#ffffff"
  panel-sunk: "#f3f5f9"
  rule: "#d4dbe6"
  rule-strong: "#a6b1c3"
  ink: "#0f1b2d"
  ink-soft: "#3d4a60"
  ink-faint: "#56647a"
  arrived-green: "#11764a"
  owed-red: "#c0322b"
  partial-amber: "#e39200"
  refunded-violet: "#6a4fb3"
  night-ground: "#0a0f19"
  night-panel: "#121a28"
  night-ink: "#e9eef6"
typography:
  title:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  amount:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "3rem"
    fontWeight: 800
    lineHeight: 1.1
    letterSpacing: "-0.03em"
  heading:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 750
    lineHeight: 1.3
  body:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "tnum"
  label:
    fontFamily: "Atkinson Hyperlegible Next Variable, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 700
    lineHeight: 1.4
  address:
    fontFamily: "Atkinson Hyperlegible Mono Variable, ui-monospace, monospace"
    fontSize: "0.9em"
    fontWeight: 400
rounded:
  plate: "4px"
  control: "6px"
  panel: "10px"
  ticket: "12px"
  pill: "999px"
spacing:
  xs: "0.5rem"
  sm: "0.875rem"
  md: "1.5rem"
  lg: "2.25rem"
components:
  button-primary:
    backgroundColor: "{colors.action-blue}"
    textColor: "{colors.panel}"
    rounded: "{rounded.control}"
    height: "2.375rem"
    padding: "0 0.95rem"
  button-primary-hover:
    backgroundColor: "{colors.action-blue-deep}"
  button-secondary:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "2.375rem"
    padding: "0 0.95rem"
  input:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "2.375rem"
    padding: "0 0.7rem"
  sign-band:
    backgroundColor: "{colors.station-night}"
    textColor: "{colors.sign-ivory}"
  network-plate:
    backgroundColor: "{colors.signal-yellow}"
    textColor: "{colors.signal-ink}"
    rounded: "{rounded.plate}"
  status-plate-paid:
    backgroundColor: "{colors.arrived-green}"
    textColor: "{colors.panel}"
    rounded: "{rounded.plate}"
    width: "5.5rem"
  status-plate-partial:
    backgroundColor: "{colors.partial-amber}"
    textColor: "{colors.signal-ink}"
    rounded: "{rounded.plate}"
    width: "5.5rem"
  status-plate-expired:
    backgroundColor: "{colors.owed-red}"
    textColor: "{colors.panel}"
    rounded: "{rounded.plate}"
    width: "5.5rem"
  panel:
    backgroundColor: "{colors.panel}"
    rounded: "{rounded.panel}"
    padding: "1.375rem 1.5rem 1.5rem"
---

# Design System: Muxpay

## Overview

**Creative North Star: "The Arrivals Board"**

Payments are arrivals. Every invoice is a scheduled arrival at the vault, and the panel reads
like a station board: a night-blue sign across the top, a lit marker that says the board is
live, and a plate per invoice that says at a glance whether the money arrived, arrived short,
or never came. The same sign heads the payer's checkout ticket, so both sides of a payment
share one world.

It is an Operate surface first. The world lends type, palette, density and two signature moves
(the transit line and the status plate); navigation, tables, forms and buttons stay the
standard ones. It refuses the plain white card dashboard of the category and its opposite, the
near-black console with glowing accents. Light and dark themes are equal: the light theme for
an office under daylight, the dark theme for developers in the evening. The theme follows the
system until the user picks one.

**Key Characteristics:**
- A night-blue sign band (top bar, panel header, ticket head) carries the brand in both themes.
- Signal yellow appears only for "live" and "you are here".
- Status is a reversed, rectangular plate with a fixed width, never a soft pill.
- Every multi-step flow is drawn as stations on one transit line.
- Panels sit on a cool concourse ground with full hairline borders and a soft, offset shadow.

## Colors

A committed shell (station night) over a cool, quiet concourse, with state colors that only
appear where they carry meaning.

### Primary
- **Station Night** (#0f2547): the sign band, in both themes: top bar, the panel's header band, the checkout ticket head. Text on it is Sign Ivory (#f4f1e8) or Sign Haze (#b4c1da) for secondary lines.
- **Action Blue** (#1f56d6, dark theme #3567e8): only things you can press (primary buttons, focus rings, links) and the travelled part of a transit line.

### Secondary
- **Signal Yellow** (#f2b705, dark theme #f5c21b) with Signal Ink (#221a00): the lit station, the network plate, the "you" marker on roles, the recommended tag, the waiting indicator and text selection.

### Tertiary (state)
- **Arrived Green** (#11764a): paid plates, success notices, the live sync marker.
- **Partial Amber** (#e39200): partial plates and warnings.
- **Owed Red** (#c0322b): expired plates, amounts still owed, errors. Nothing else.
- **Refunded Violet** (#6a4fb3): the outlined refunded plate.

### Neutral
- **Concourse** (#e6eaf1; dark #0a0f19): the page ground.
- **Panel** (#ffffff; dark #121a28) and **Panel Sunk** (#f3f5f9; dark #0e1521): panels, and the tinted wells inside them (table heads, inline forms, invoice detail, roles).
- **Rule** (#d4dbe6) and **Rule Strong** (#a6b1c3): hairlines and control borders.
- **Ink** (#0f1b2d; dark #e9eef6), **Ink Soft** (#3d4a60), **Ink Faint** (#56647a): text in three steps.

### Named Rules
**The Pressable Blue Rule.** Blue means "you can press this". It never decorates a heading, a badge or a background.

**The Signal Rule.** Yellow marks exactly one thing per region: the board is live, or this is where you are.

**The Owed Ink Rule.** Red is reserved for money still owed and for errors.

## Typography

**Body Font:** Atkinson Hyperlegible Next (with system-ui)
**Mono Font:** Atkinson Hyperlegible Mono (with ui-monospace), only for addresses, hashes and code

**Character:** One legible workhorse for every voice; it keeps 0/O and 1/l/I apart, which is the job when the content is Stellar addresses. Rank is carried by weight (400 to 800) and size, on a tight scale.

### Hierarchy
- **Title** (800, 1.875rem, 1.2, -0.02em): page titles on the sign band or setup page.
- **Amount** (800, 3rem, 1.1, -0.03em): the amount due on the checkout ticket.
- **Heading** (750, 1.125rem, 1.3): panel and step headings.
- **Body** (400, 0.9375rem, 1.5, tabular numerals): prose up to 65–70ch, table cells.
- **Label** (700, 0.8125rem): field labels, table heads, plates, hints at 400.

### Named Rules
**The No Eyebrow Rule.** Headings speak for themselves; tags sit beside a title, never above it.

## Layout

A 78rem container (75rem inside the sign band) with 1.5rem gutters, 1rem below 46rem. The
panel's header lives inside the sign band, and the first panel below rides 3rem up onto it.
Panels stack with 1.5rem between them. Setup pages are a 44rem column; the checkout ticket is
32rem. Tables scroll sideways inside their panel on narrow screens; the invoice detail stays
pinned to the visible width while the table scrolls. The invoice detail splits 3:2 above
60rem and stacks below. On phones the language switch shows EN and ES.

## Elevation & Depth

Hybrid: tonal layering for structure (concourse, panel, sunk well) plus one soft, offset shadow
that lifts panels off the ground. The sign band casts a short shadow onto the page.

### Shadow Vocabulary
- **Panel** (`box-shadow: 0 1px 2px rgb(15 27 45 / 0.06), 0 10px 28px -18px rgb(15 27 45 / 0.35)`): every panel, choice and the account box.
- **Lift** (`box-shadow: 0 2px 4px rgb(15 27 45 / 0.08), 0 22px 48px -24px rgb(15 27 45 / 0.45)`): the checkout ticket.
- Dark theme uses the same offsets with black at 0.4 to 0.8.

## Shapes

Four radii with jobs: 4px for plates and tags (signage is rectangular), 6px for controls,
10px for panels, 12px for the checkout ticket, and full round only for the sync line, the
roundel and transit stations. Borders are always full hairlines; never a bar down one side.

## Components

### Buttons
- **Shape:** 6px, 2.375rem tall, 700 weight.
- **Primary:** Action Blue with white text and a soft blue-tinted shadow; one per region.
- **Hover / Focus:** a deeper blue on hover, a 1px press on active, a 2px blue focus ring (yellow on the sign band).
- **Secondary:** panel background with a Rule Strong border. **Quiet:** text only, Ink Soft.
- **Disabled:** 45% opacity, and the reason is shown as visible text nearby, not only in a tooltip.

### Status plates (signature)
Reversed, 4px, 5.5rem minimum width, centred label: Arrived Green (paid), Partial Amber
(partial), Action Blue (overpaid), Owed Red (expired), an outline in Ink Faint (pending) or
Refunded Violet (refunded). When an invoice changes state, its plate flips like a split-flap
(560ms rotateX) and its row is lit in signal tint for 2.4s.

### Transit line (signature)
Stations are 2rem circles joined by a 4px line: dotted Rule Strong ahead, solid Action Blue
where travelled. Done stations are filled blue with a drawn check; the current station is a
signal-yellow plate with a soft yellow halo; stations ahead are hollow. Used for setup steps,
the getting started guide, and flattened into a pill for setup progress.

### Panels
10px, Panel background, a full Rule border, the Panel shadow, 1.375rem 1.5rem 1.5rem padding.
Inside, wells (table heads, inline forms, invoice detail, role boxes) use Panel Sunk; panels
are never nested in panels.

### Inputs
Panel background, Rule Strong border, 6px. Focus turns the border blue with a 3px blue ring at
28%. Invalid turns the border red with a 600-weight error line below.

### Navigation
The sign band is sticky: roundel and wordmark, the yellow network plate, the language switch
(ivory when pressed) and the theme button on deep night.

## Do's and Don'ts

### Do:
- **Do** put every color through a token defined for both themes.
- **Do** show state as a plate with a word, and keep the word even when the color says it.
- **Do** draw any sequence of steps as the transit line.
- **Do** keep the QR code dark on white in both themes, so it scans.

### Don't:
- **Don't** use blue on anything that is not pressable, or red on anything that is not owed or an error.
- **Don't** put a tag or eyebrow above a heading.
- **Don't** use a one-sided accent border, glows, gradient text or glass.
- **Don't** use monospace outside addresses, hashes and code.
