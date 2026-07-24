---
name: Reimagine Renting
description: A trusted second opinion for renters who've already found a few apartments and need to see which one truly fits.
colors:
  ink: "#171717"
  paper: "#ffffff"
  border-neutral: "#d1d5db"
  muted: "#6b7280"
  primary: "#15803d"
  primary-bg: "#f0fdf4"
  primary-hover: "#166534"
  confidence-medium: "#b45309"
  confidence-medium-bg: "#fffbeb"
  confidence-low: "#b91c1c"
  confidence-low-bg: "#fef2f2"
  chart-listed: "#2a78d6"
  chart-included: "#1baf7a"
  chart-estimated: "#eda100"
  chart-based-on-needs: "#4a3aa7"
  chart-neutral-line: "#898781"
typography:
  body:
    fontFamily: "Arial, Helvetica, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Arial, Helvetica, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    letterSpacing: "0.05em"
rounded:
  input: "4px"
  swatch: "2px"
  control: "8px"
  surface: "12px"
  full: "9999px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "24px"
  xl: "40px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.paper}"
    rounded: "{rounded.control}"
    padding: "10px 16px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-primary-large:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.paper}"
    rounded: "{rounded.control}"
    padding: "12px 24px"
  button-secondary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "10px 16px"
  card:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.surface}"
    padding: "20px"
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.input}"
    padding: "4px 8px"
---

# Design System: Reimagine Renting

## Overview

**Creative North Star: "The Trusted Second Opinion"**

Reimagine Renting is the calm, plain-spoken friend a renter consults after they've already done the hard part — finding two or three real apartments. The interface never competes with the decision itself: no marketing gloss, no urgency tricks, no dark patterns nudging toward a listing. It reads like a well-kept notebook that happens to be very good at math and very honest about what it doesn't know yet.

The system is currently monochrome-structural — near-black ink on white paper, thin gray borders, no shadows — inherited from an unstyled MVP scaffold rather than a deliberate flat-design commitment. This pass introduces the system's first real brand decision: a confident green accent, matching the product's house-icon logo mark, that replaces black as the signature color for primary actions, current/selected states, and every "this is good / this is the answer" moment — cost confidence, priority-fit rings, confirmed states — while black/white/gray remain the structural neutral base for text, borders, and surfaces. Brand and "positive" are deliberately the same color here: a fit score or a confirmed field should feel reassuring, not clinical. Amber and red stay reserved for genuine warnings (missing data, low confidence) and never blend with the brand/positive role.

Elevation is not yet a settled invariant. The incumbent flat/bordered look was default, not designed — this system stays open to a future pass that adds subtle depth (e.g. a soft lift on hover/focus) to make interactive elements feel more tactile, without abandoning the calm, low-noise baseline.

A note on restraint going forward: reference mockups exist showing a fuller product (photo-rich comparison cards, a named AI assistant, a broader Dashboard/Shortlist/Research navigation) beyond the current MVP's single compare flow. Their layout and interaction ideas — uniform-green match rings instead of red/amber/green score coding, a persistent help affordance, photography in comparison cards — are worth carrying forward deliberately, surface by surface, not adopted wholesale. Do not expand navigation or add unbuilt sections on their authority alone.

**Key Characteristics:**
- Monochrome structure (ink/paper/border-neutral) carries almost all of the UI; color is spent deliberately, never decoratively.
- One brand accent (green) marks every primary action, current/selected state, and positive/confirmed outcome — nothing else competes for that role.
- Match and fit scores stay a single reassuring green regardless of score value; nuance lives in the text label ("Fair match" / "Excellent match"), not in red-amber-green traffic-lighting a renter's own choices.
- Genuine warnings (missing data, low confidence) stay amber/red and are never confused with the brand/positive green.
- Radius scales with surface size: sharper for inputs, rounder for cards, fully round for pills — never ornamental.
- No shadows at rest; if depth is added, it appears only as a response to interaction, not as ambient decoration.

## Colors

The palette is almost entirely neutral by design, with one confident accent that does double duty as the "positive" signal, and a small functional warning set that must never be read as branding.

### Primary
- **Confident Green** (`#15803d`): every primary button, the current step in navigation, active/selected chip state, confirmed states, and priority-fit / match rings regardless of score. This is also the product's logo color — brand and "good" are intentionally the same hue.
- **Confident Green, Deep** (`#166534`): hover/pressed state for the primary accent. Darkens on interaction, never lightens.
- **Confident Green, Wash** (`#f0fdf4`): background tint behind confirmed/positive badges and callouts.

### Neutral
- **Near-Black Ink** (`#171717`): body text, headings.
- **Paper White** (`#ffffff`): page and card background.
- **Border Neutral** (`#d1d5db`): all default borders — cards, inputs, dividers, unselected chips/pills.
- **Muted Gray** (`#6b7280`): secondary text — labels, metadata, timestamps, helper copy.

### Functional (genuine warnings only — never decorative, never reused for "good")
- **Confidence Medium** (`#b45309` on `#fffbeb`): medium-confidence data badges; also flags a field the user should double-check.
- **Confidence Low** (`#b91c1c` on `#fef2f2`): low-confidence data badges.
- **Cost Source — Listed** (`#2a78d6`): chart/legend color for rent figures taken directly from the listing.
- **Cost Source — Included** (`#1baf7a`): chart/legend color for costs already bundled into rent.
- **Cost Source — Estimated** (`#eda100`): chart/legend color for modeled/estimated costs.
- **Cost Source — Based on Needs** (`#4a3aa7`): chart/legend color for costs derived from the renter's stated profile.
- **Chart Neutral Line** (`#898781`): non-data structural marks in charts and maps — radar-chart gridlines, the dashed straight-line commute connector on the lifestyle map. Never a data value itself, only the scaffolding around one.

### Named Rules
**The One Accent Rule.** Confident Green is the only color that means "act here," "you are here," or "this is good." It never appears as a background fill for merely informational content, and no other hue is ever used for a CTA, a selected/current state, or a positive outcome.

**The No-Traffic-Light Rule.** A fit or match score is never color-coded red/amber/green by value — every score ring and match badge stays the single Confident Green, with the distinction ("Fair match" vs. "Excellent match") carried entirely in text. A renter comparing homes they already chose should never feel their own shortlist is being graded red.

**The Function-Not-Fashion Rule.** Confidence-medium/low warnings and cost-source colors exist to encode meaning (data quality, cost origin), not to decorate. They keep their exact hues everywhere they appear so a renter can learn the code once and reuse it across the whole comparison, and they never borrow the brand/positive green.

## Typography

**Body Font:** Arial, Helvetica, sans-serif (system fallback stack — this is the actually-rendered font; Geist Sans/Mono are loaded via `next/font` but currently unused, see Do's and Don'ts).

**Character:** Plain, legible, and unpretentious — the typography of a notebook, not a marketing page. It gets out of the way so cost figures, addresses, and fit scores read fast under decision pressure.

### Hierarchy
- **Title** (semibold, `text-lg`–`text-2xl`): page and card headings ("Import Your Properties," a property's address card).
- **Body** (regular, `text-sm`–`text-base`): the bulk of copy — descriptions, form values, chat messages.
- **Label** (medium, `text-xs`, uppercase, `tracking-wide`): section eyebrows ("Cost Reality," "Priority Fit," "Before Applying, Confirm").
- **Numeric emphasis** (bold, `text-2xl`+): the few numbers a renter needs to see first — a fit score, a step number.

## Layout

Every page uses a constrained single-column reading measure, not a dashboard grid: `max-w-2xl`–`max-w-3xl` for form/profile/chat flows, wider containers only on the results page where side-by-side property comparison needs the room. Standard page padding is `px-6 py-10` (24px horizontal, 40px vertical); the landing page alone uses more vertical breathing room (`py-16`).

Internal rhythm runs on an 8px-derived scale: tight groups use `gap-2`–`gap-3` (8–12px), card sections stack with `gap-4` (16px), major page sections separate with `mb-6` (24px). Cards use `p-4`–`p-5` (16–20px) internal padding.

A persistent step nav (`StepNav`) tracks progress across the multi-step flow (import → chat → profile → results), always anchored above the page title.

## Elevation & Depth

Flat at rest: no shadows appear anywhere in the current implementation. Depth, where it exists at all, is conveyed entirely through a 1px `border-neutral` line and background color, not through simulated lighting.

This is inherited from an unstyled MVP, not a confirmed design invariant — the system is open to a future pass introducing a single, restrained elevation step (a soft ambient lift) triggered only on hover/focus of interactive elements (buttons, cards that act as links), never present at rest. Until that pass happens, treat the current flat baseline as the default and do not add shadows speculatively.

## Shapes

Corner radius scales with the size and role of the surface, forming a deliberate three-step system:
- **Inputs** (`rounded`, 4px): text fields, number fields — the tightest radius, reflecting their small, dense role.
- **Controls** (`rounded-lg`, 8px): buttons.
- **Surfaces** (`rounded-xl`, 12px): cards, panels, comparison tiles — the roomiest radius, reserved for containers.
- **Pills** (`rounded-full`): chips, step-nav badges, confidence tags — anything representing a discrete, selectable, or status token.

Borders are uniformly 1px, `border-neutral`, with no double borders or heavier weights; emphasis comes from fill color (green, confidence colors) rather than border weight.

### Named Rules
**The Radius-Signals-Role Rule.** A surface's corner radius alone tells you what kind of element it is: sharp for input, medium for action, round for container, full for status/selection token. Never mix radii within the same role.

## Components

### Buttons
- **Shape:** `rounded-lg` (8px).
- **Primary:** Confident Green (`#15803d`) background, white text, `10px 16px` padding for in-flow actions, `12px 24px` for the landing page's hero CTA. Replaces the incumbent black primary button.
- **Hover:** darkens to `#166534`; no shadow or scale change.
- **Secondary/Ghost:** white background, `border-neutral` border, `text-ink`; hover fills `bg-gray-50`. Used for lower-emphasis actions ("View a Sample Comparison," "Remove").
- **Disabled:** `opacity-40`–`opacity-50`, no other treatment change.

### Chips & Pills
- **Style:** `rounded-full`, 1px border, `text-xs`–`text-sm`, `px-3 py-1.5` (chip) or `px-2.5 py-1` (step-nav badge).
- **Selected/Current:** Confident Green background, white text, green border — replaces the incumbent black fill.
- **Unselected but reachable:** `border-neutral`, `text-ink`, transparent fill.
- **Unreachable/disabled:** lighter gray border and text (`border-gray-200`, `text-gray-300`).

### Score / Match Rings
- **Style:** circular ring or badge, Confident Green stroke/fill regardless of score value (see The No-Traffic-Light Rule); the numeric score in bold `ink`, the qualitative label ("Fair match," "Excellent match") in `muted` text beside or below it.
- **Never:** color-shift the ring toward amber/red for a lower score — that reads as a grade, not a comparison aid.

### Cards / Panels
- **Corner Style:** `rounded-xl` (12px).
- **Background:** Paper White.
- **Border:** 1px `border-neutral`; a card representing a confirmed state may add an inset `border-t` divider rather than a second outer border.
- **Shadow Strategy:** none at rest (see Elevation & Depth).
- **Internal Padding:** `16px`–`20px` (`p-4`/`p-5`).

### Inputs / Fields
- **Style:** 1px `border-neutral`, `rounded` (4px), `px-2 py-1`, full width within its label.
- **Missing/needs-attention:** border and background shift to the Confidence Medium pair (`border-amber-400`, `bg-amber-50`) rather than a generic error color — reinforcing that this is "we couldn't find this," not "you made a mistake."
- **Checkboxes:** native, unstyled, inline with their label text.

### Navigation
- **Header:** flat white bar, 1px bottom border, wordmark left, secondary links (`text-sm`, `text-gray-500`, underline on hover) right.
- **Step Nav:** horizontal pill sequence (see Chips & Pills) with plain-text Back/Next links (`text-sm`, `text-gray-500`) flanking it; unreachable steps are visually present but muted, never hidden — the renter always sees the whole path ahead.

## Do's and Don'ts

### Do:
- **Do** use Confident Green (`#15803d`) for every primary button, current-step badge, selected chip, and positive/confirmed state — it is the only element allowed to signal "this is the next action" or "this is good."
- **Do** keep every match/fit score ring the same green regardless of value; carry quality distinctions in text, not color (The No-Traffic-Light Rule).
- **Do** keep confidence-warning and cost-source colors exactly as specified everywhere they appear; they're a legend the renter learns once.
- **Do** scale radius by role: 4px inputs, 8px buttons, 12px cards, full pills.
- **Do** use the amber confidence-medium treatment (not a generic red error state) for "we couldn't find this field" — it's a data gap, not a user mistake.

### Don't:
- **Don't** use pure black (`#000000`/`#171717`) as an accent or CTA color going forward — it's reserved for ink (text) only. Confident Green is the sole accent.
- **Don't** color-code a fit/match score red-amber-green by value — every score stays Confident Green; this product doesn't grade a renter's own shortlist.
- **Don't** add shadows or elevation at rest. If a future pass adds depth, it appears only on hover/focus, never ambiently.
- **Don't** repurpose the confidence-warning or cost-source colors for anything decorative or brand-related — they must stay legible as data, not style.
- **Don't** expand navigation to Dashboard/Shortlist/Research or add photo-rich cards on the strength of reference mockups alone — those are UX pattern ideas for future surfaces, not an approved scope change; confirm before building them.
- **Don't** ship new UI assuming Geist is the live body font — `globals.css` currently hard-sets `Arial, Helvetica, sans-serif` on `body`, overriding the loaded `next/font` Geist variables. Treat this as an open inconsistency to resolve deliberately (wire up Geist, or drop the unused font load), not a font to build against silently.
