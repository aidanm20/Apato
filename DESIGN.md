---
name: RentWise
description: A bold, hand-drawn decision-layer for NYC renters, guided by the mascot Rae through a cream-and-blob illustrated world.
colors:
  ink: "#15161B"
  cream: "#FAF5E9"
  cream-raised: "#FFFFFF"
  zest: "#DCE83C"
  iris: "#8B6EF2"
  iris-soft: "#C9BBF5"
  coral: "#E85B3E"
  signal: "#2F58F0"
  moss: "#4C8C3C"
typography:
  display:
    fontFamily: "'Baloo 2', 'Segoe UI Rounded', sans-serif"
    fontWeight: 800
    lineHeight: 1.02
    letterSpacing: "-0.01em"
  body:
    fontFamily: "'Inter', 'Segoe UI', sans-serif"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "'Inter', 'Segoe UI', sans-serif"
    fontWeight: 700
    letterSpacing: "0.02em"
rounded:
  sm: "10px"
  md: "16px"
  lg: "24px"
  pill: "999px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "32px"
  xl: "56px"
components:
  button-primary:
    backgroundColor: "{colors.zest}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "14px 28px"
  button-primary-hover:
    backgroundColor: "{colors.zest}"
    textColor: "{colors.ink}"
  button-secondary:
    backgroundColor: "{colors.cream-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "14px 28px"
  chip:
    backgroundColor: "{colors.cream-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "8px 16px"
  chip-selected:
    backgroundColor: "{colors.zest}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "8px 16px"
  card:
    backgroundColor: "{colors.cream-raised}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "20px"
---

# Design System: RentWise

## Overview

**Creative North Star: "The Renter's Field Guide"**

RentWise replaces the sterile comparison-spreadsheet look with the feel of a friendly, hand-annotated field guide — the kind a sharp friend would sketch for you on a napkin before you sign a lease. The world is built from thick black outlines, a warm unbleached-paper ground, oversized organic blob shapes, and a small mascot named **Rae** who narrates the process in a speech bubble at every step. It is confident and a little playful without being childish: the humor lives in the shapes and the mascot, never in the numbers, which stay plain, legible, and precise.

Structurally, RentWise commits to **one idea per screen**. Where the old app scrolled a form or a chat log, RentWise prefers a single full-viewport composition: one question, one decision, one Rae line — with a visible progress bar so the renter always knows how far they are into the process. Density is reserved for the results table, the one place where seeing everything at once is the entire point.

Rejected: soft drop shadows, gradient fills, generic rounded-rectangle icon tiles, corporate blue-on-white SaaS chrome, and a cold neutral gray/green palette pretending to be "trustworthy."

**Key Characteristics:**
- Cream paper ground, never pure white as the primary surface — white is reserved for raised cards.
- Every interactive surface gets a 2px ink outline — no borderless floating elements.
- Depth comes from a hard offset "sticker" shadow, never a soft blur.
- Rae's speech bubble is the narration device: it replaces generic helper text wherever it can carry the same information with personality.
- Large flat organic blobs scatter freely across the whole page as ambient color (one dominant, the rest quieter), always behind content, drifting on a slow ambient path, never intersecting readable text.

## Colors

A warm, high-energy palette used at page scale — one dominant blob color leads each screen while the rest recede as accents. This is a **Full palette** strategy (4 named roles), not a single-accent system.

### Primary
- **Zest** (#DCE83C): the one call-to-action color. Every primary button and the "best fit" badge use it, and nothing else does — its rarity is what makes it read as "go."

### Secondary
- **Iris** (#8B6EF2): Rae's body color and the dominant blob/brand color; used for the logo mark, Rae, and the leading blob on most screens.
- **Iris Soft** (#C9BBF5): Rae's beanie, tinted card backgrounds behind budget/priority icon badges.

### Tertiary
- **Coral** (#E85B3E): the second blob color and the "attention" accent — used for warm counterpoints (a corner blob, a commute icon badge), never for errors.
- **Signal Blue** (#2F58F0): hand-drawn accents — underlines, asterisks, sparks — plus the transit/commute icon badge and links.

### Neutral
- **Cream** (#FAF5E9): page background.
- **Cream Raised** (#FFFFFF): card and input surfaces, always paired with an ink border so they read as "raised," not just "whiter."
- **Ink** (#15161B): all text, all outlines. Never a lighter gray substitute — secondary text uses Ink at reduced opacity (65%) instead of switching to gray, so it stays warm rather than going cold/corporate.

### Named Rules
**The Blob Rule.** Each screen carries at least four blobs: one dominant blob at higher opacity, and three or more quieter secondary blobs (opacity ~0.2–0.4) placed freely around the page via `Blob`'s `top`/`left` percentage props — not pinned to the four corners, but scattered at varied heights and depths (some near edges, some tucked into open margins mid-page) so they read as a loose ambient scatter rather than a symmetric corner frame. Every blob drifts continuously on a slow (~18–32s), looping, low-amplitude path (`rl-blob-float` in `globals.css`, driven by `Blob`'s built-in per-instance seed) — never a static pin. The remaining palette colors also appear as small badges, underlines, or icons. A screen with several blobs at equal weight/opacity, or blobs clustered in the same area, has not chosen a lead.

**No clipped blobs.** `Blob` is always a child of the page's outer `relative min-h-screen overflow-hidden` `<main>`, never of an inner `max-w-*` wrapper — clipping a blob's bleed against a narrow centered column (instead of the full-width page) cuts it off with a hard, unintentional edge. Put `max-w-*`/padding on a `relative` div nested inside `<main>`, alongside the content, not on `<main>` itself.

**The No-Gray Rule.** Never reach for Tailwind gray for text or borders. Secondary text is Ink/65%; borders are Ink at full opacity, thin (1–2px) or none.

## Typography

**Display Font:** Baloo 2 (with system rounded fallback)
**Body Font:** Inter (with system sans fallback)

**Character:** Baloo 2's rounded terminals echo the blob shapes and Rae's silhouette, so headlines feel drawn from the same hand as the illustration system rather than dropped on top of it. Inter stays out of the way for body copy, data rows, and form fields, where legibility matters more than personality.

### Hierarchy
- **Display** (800, clamp(2rem, 5vw, 3rem), 1.02): page-level headline per screen ("Your Priority Profile", "What's your max rent?"). Always paired with a hand-drawn underline accent under the last word or phrase.
- **Title** (700, 1.125rem, 1.3): card and section headers (property names, question labels inside results rows).
- **Body** (400, 1rem, 1.5, measure 60–70ch): supporting copy, Rae's speech-bubble lines.
- **Label** (700, 0.75rem, letterspacing 0.02em, uppercase where used for step counters only): progress indicators ("3 of 7"), badges.

### Named Rules
**The One Headline Rule.** Exactly one Display-size headline per screen. Everything else steps down at least two levels — no competing large numerals outside the results table.

## Layout

Single-column, centered content column (max-width ~640px for wizard screens, ~1024px for results) sitting on a full-bleed cream canvas with blobs pinned to the four corners via fixed/absolute positioning behind a content z-index. Wizard screens are designed to fit one viewport without scrolling on desktop; body copy and chip lists may wrap on mobile before scrolling is needed. Results uses a wider grid (results table / card columns) because comparing 2–3 listings side by side is the one place density wins. The editable Priority Profile stays collapsed inside Results until requested. Spacing rhythm: generous section gaps (32–56px), tight internal card padding (16–20px), always more space above a heading than below it.

## Elevation & Depth

RentWise is flat with one deliberate exception: a hard-edged "sticker" offset shadow (no blur) on primary buttons, the active/selected card in a comparison, and Rae's speech bubble. Everything else sits flush on the page with only its ink border for separation.

### Shadow Vocabulary
- **Sticker** (`box-shadow: 4px 4px 0 #15161B`): primary buttons, the highlighted "best fit" result card, speech bubbles. Shifts to `2px 2px 0` on press for a tactile "pushed in" feel.

### Named Rules
**The Hard Shadow Only Rule.** No soft/blurred shadows anywhere in the system. If something needs to lift, it gets the sticker shadow or nothing.

## Shapes

Two registers only: **fully rounded pills** (999px) for every button and chip, and **large rounded rectangles** (16–24px radius) for cards, inputs, and the speech bubble. No sharp corners except inside data tables (results rows), which stay rectilinear for scanability. Every card, button, and chip carries a 2px ink border — flat fills without a border don't belong in this system except the cream page background itself and full-bleed blob shapes.

## Components

### Buttons
- **Shape:** full pill (999px radius), 2px ink border always.
- **Primary:** Zest fill, ink text, bold, sticker shadow, uppercase or title-case per context; shadow compresses on press.
- **Secondary/Ghost:** cream-raised (white) fill or transparent, ink text, ink border, no shadow — used for "Back," secondary actions.
- **Skip links:** plain underlined ink text at reduced opacity, never styled as a button — skipping should feel low-friction, not like a competing CTA.

### Chips (multiple-choice answers, tags)
- **Style:** pill, cream-raised background, ink border, ink text at rest.
- **Selected:** Zest fill, ink border, ink text, no shadow (shadow is reserved for primary CTAs).

### Cards / Containers
- **Corner style:** 16–24px radius.
- **Background:** cream-raised (white) on the cream page ground.
- **Border:** 2px ink, always.
- **Shadow:** none at rest; sticker shadow only for the emphasized/"best fit" card in a set.
- **Internal padding:** 20px standard, 16px for compact rows.

### Inputs / Fields
- **Style:** cream-raised background, 2px ink border, 16px radius, generous padding (12–14px).
- **Focus:** border shifts to Signal Blue, no glow/ring — the color change alone signals focus.

### Icon badges (data-row leading icons: cost, commute, quiet, laundry, etc.)
- **Style:** filled circle (32–36px) in one of Zest/Iris/Coral/Signal per dimension, a simple 2-color line icon inside, no border on the badge itself.

### Progress indicator
- **Style:** "N of M" label in Ink at 65%, paired with a thin pill track (Cream Raised, ink border) filled with Signal Blue up to current progress. Appears top-center on every wizard screen.

### Rae (signature component)
**Placeholder notice:** Rae's final illustration is not resolved yet — repeated attempts at a blob/mascot shape did not land, so `components/Rae.jsx` currently renders a plain rounded square (Iris fill, ink border) with two dot eyes and a mouth curve, on purpose, rather than a half-finished creature. Treat this as an explicit placeholder to replace with real character art (illustrator pass or a chosen reference), not as the committed design. Rae sits beside a speech-bubble (cream-raised, ink border, sticker shadow, small tail pointing at Rae) that carries the screen's one-line narration. Rae appears once per screen, top-left of the content column; it never appears twice on the same viewport.

## Do's and Don'ts

### Do:
- **Do** give every screen a dominant blob plus at least three quieter secondary blobs scattered freely across the page (The Blob Rule), and keep them on `<main>` so they don't clip against a narrow content column.
- **Do** use the sticker shadow only for primary CTAs, the emphasized comparison card, and Rae's speech bubble.
- **Do** keep secondary text as Ink/65%, never gray.
- **Do** pair every Display headline with a hand-drawn underline accent.

### Don't:
- **Don't** use soft/blurred box-shadows anywhere.
- **Don't** let a blob shape overlap or reduce contrast under readable text.
- **Don't** style the "skip" action as a button — it must always read as lower-commitment than the primary action.
- **Don't** show Rae more than once per viewport, and never let her speech bubble get longer than ~2 short sentences.
