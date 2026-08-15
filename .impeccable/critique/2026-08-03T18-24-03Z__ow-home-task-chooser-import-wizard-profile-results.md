---
target: Whole RentWise flow (home, task chooser, import, wizard, profile, results)
total_score: 25
max_score: 40
na_heuristics: 
p0_count: 2
p1_count: 2
timestamp: 2026-08-03T18-24-03Z
slug: ow-home-task-chooser-import-wizard-profile-results
---
Method: dual-agent (A: a3de74917b6c1d98b · B: a4fb043607077c7b0)

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 3 | Loading states are bare unstyled text ("Loading..."), no skeleton/Rae, inconsistent with the illustrated rest of the app |
| 2 | Match Between System and Real World | 3 | Good NYC-renter language throughout wizard; CTA copy on `/compare/[id]` ("Continue the Conversation") still describes the old chat-first flow |
| 3 | User Control and Freedom | 3 | Back/skip present throughout wizard; multi-select questions have both an implicit skip (click Next with nothing selected) and an explicit "Skip this question" link doing the same thing, mildly redundant |
| 4 | Consistency and Standards | 2 | Results-page utility components (AIAgentPanel, CostComparison, LifestyleFit) never adopted the RLButton/2px-ink-border/pill system — confirmed independently by the detector's two drift findings |
| 5 | Error Prevention | 2 | A real bug: typing a custom budget on the wizard's first question leaves the only visible "Next" button disabled with no explanation |
| 6 | Recognition Rather Than Recall | 2 | Profile review's "Priorities" field asks users to type a raw `dimension: weight` syntax freehand — an internal data model exposed as UI |
| 7 | Flexibility and Efficiency | 3 | Wizard supports typed shortcuts past chips; import flow supports 3 parallel paths (link/tracked/manual) |
| 8 | Aesthetic and Minimalist Design | 2 | Wizard and marketing screens are clean and intentional; PropertyEditor (15+ fields) and ProfileEditor (8 simultaneous cards) contradict the system's own "one idea per screen" thesis |
| 9 | Error Recovery | 3 | Coral error-pill pattern is consistent and clear wherever it appears |
| 10 | Help and Documentation | 2 | Rae's narration substitutes for help text well on wizard screens, but is absent exactly where confusion is most likely (Profile's weight-syntax field, the AI agent panel before signing a lease) |
| **Total** | | **25/40** | **Acceptable — solid front door, weaker engine room** |

Both heuristics 7 and 10 apply on this Operate-mode flow (not a landing page), so none were marked n/a; 25/40 is a straight read, no renormalization needed.

## Design Specificity Verdict

**LLM assessment**: Partially authored, partially generic underneath a genuinely specific skin. Rae, the sticker-shadow vocabulary, the blob SVGs, and the wizard's per-question full-screen pages are bespoke and copy-specific — they couldn't be dropped onto another product unchanged. But past `PropertyEditor.jsx`, `AIAgentPanel.jsx`, `CostComparison.jsx`, and `LifestyleFit.jsx`, the system reverts to generic SaaS-dashboard patterns (dense field grids, plain `border rounded-xl`, `text-lg font-semibold`) with only color tokens swapped in. The front door is RentWise-specific; the results engine room is a re-skinned spreadsheet app wearing a RentWise sticker.

**Deterministic scan**: `detect.mjs` ran clean structurally (exit 2 = advisory findings present, not a crash) across all 33 targeted files. Two advisory findings, both inside the very components Assessment A flagged as inconsistent:
- `components/results/LifestyleMap.jsx:246` — an undocumented `rgba(0,0,0,0.15)` shadow on a map marker, outside the DESIGN.md palette.
- `components/results/StackedCostBar.jsx:43` — a `4px` border-radius outside the documented rounded scale.

Both are minor and locally self-consistent (not obviously broken), but they're small physical evidence of exactly the drift Assessment A described qualitatively at a larger scale — the detector caught the literal-value symptom, the LLM review caught the systemic pattern behind it.

**Visual overlays**: Not available. No browser automation tool (Playwright/Puppeteer/native screenshot) is exposed in this environment, so no rendered/visual inspection or on-page overlay was possible for either assessment. Both assessments worked from static source reading only — treat spacing, contrast, and motion-feel judgments above as inferred, not observed.

## Overall Impression

The wizard — the actual point of this redesign — is the strongest thing in the app and a real, product-specific piece of design. But the redesign's momentum ran out right after it: the screens on either side of the wizard (property import before, profile review and results-engine-room after) still carry the old app's density and genericness under a color-token facelift. The biggest opportunity isn't more decoration, it's finishing the job the wizard started — carrying its "one idea, one decision, one Rae line" discipline into Profile and Results instead of stopping at the flashiest screen.

## What's Working

1. **The wizard step composition** (`chat/page.js`'s `WizardStep`) is the strongest execution of the brand: icon badge, underline headline, Rae's one-liner, chip/text input, and a skip link deliberately styled as low-commitment plain text per DESIGN.md's own rule. This is a screen that could only be RentWise.
2. **`PropertyCard.jsx`'s progressive disclosure** (collapsed summary → expanded detail) correctly matches "density reserved for results" while keeping the initial comparison view scannable.
3. **`RLButton.jsx`'s press-state mechanics** — the sticker shadow compressing 4px → 2px → 0 on active — makes the "sticker" metaphor feel physically true rather than purely decorative.

## Priority Issues

**[P0] Budget question's Next button silently refuses typed input**
- **Why it matters**: On the very first wizard screen, a user who types a custom rent amount (rather than clicking a preset chip) finds the only visible CTA disabled with no explanation — an early trust-breaking moment in a financial decision tool.
- **Fix**: In `app/compare/[id]/chat/page.js`, the `'choice'`-type question's Next button must check `textDraft` the same way the `'text'`-type branch already does, not only `current`.
- **Suggested command**: `/impeccable harden`

**[P0] Profile review exposes raw internal syntax to non-technical users**
- **Why it matters**: `ProfileEditor.jsx`'s "Priorities" field asks users to type `dimension: weight` (e.g. "commute: 5") freehand — directly contradicting PRODUCT.md's own principle to not assume domain/technical knowledge, and a jarring tonal drop right after the friendly wizard.
- **Fix**: Replace the textarea with sliders or chip-based weight pickers per dimension, in the wizard's own interaction language.
- **Suggested command**: `/impeccable clarify`

**[P1] DESIGN.md's "One Blob Rule" is violated by the shared `Blob` component's own call sites**
- **Why it matters**: Nearly every screen (home hero, task chooser, every wizard step) renders two large-opacity blobs, not the one the system's own named rule requires. This is systemic — baked into the wizard's per-step pattern — not an isolated slip.
- **Fix**: Either drop the secondary blob call at each site, or update DESIGN.md to formally permit a two-blob pattern if that's the real intended look.
- **Suggested command**: `/impeccable polish`

**[P1] Results-page utility components never adopted the RLButton/ink-border/pill system**
- **Why it matters**: `AIAgentPanel.jsx`, `CostComparison.jsx`, and `LifestyleFit.jsx` still use plain `border`, generic `rounded-lg/xl`, and `bg-signal text-white` buttons — most visible exactly where brand-driven reassurance matters most (AI Q&A right before signing a lease). Confirmed by the detector's two independent drift findings in this same component cluster.
- **Fix**: Bring these components onto `RLButton`, 2px ink borders, and the documented radius scale.
- **Suggested command**: `/impeccable polish`

**[P2] Cognitive-load whiplash between screens in the same journey**
- **Why it matters**: `PropertyEditor.jsx` (15+ fields per property, up to 3 at once, no Rae) and `ProfileEditor.jsx` (8 simultaneous cards) both contradict the "one idea per screen" thesis the wizard just established one step earlier — an inconsistent pacing model within a single user journey.
- **Fix**: Apply progressive disclosure (accordion/step-through) to both screens, matching the wizard's cadence.
- **Suggested command**: `/impeccable distill`

## Persona Red Flags

**Jordan (first-timer)**: Hits `PropertyEditor.jsx`'s 15-field grid (deposit, broker fee, application fee, lease term, utilities checklist) immediately after choosing "Compare my listings" — no Rae, no explanation of what a "broker fee" is, despite PRODUCT.md's explicit principle to surface NYC norms for newcomers. Then hits the undocumented `dimension: weight` syntax on Profile with zero onboarding. Both are stall points for this persona.

**Sam (accessibility-dependent)**: Focus states are color-only (`focus:border-signal`, no ring) across every input and `RLButton`, per DESIGN.md's explicit "no glow/ring" rule — on the dense 15-field `PropertyEditor` grid or 8-card `ProfileEditor`, a keyboard user has only a thin border-color shift to track focus. `ComparisonCard.jsx`'s `MUST_HAVE_ICON` emoji (✅⚠️❌) also rely on color/shape with only a `title` tooltip as fallback, not a reliable screen-reader affordance.

**Riley (stress tester)**: Finds the budget-question submit bug within the first wizard screen — typing a valid answer and having the primary CTA silently refuse to advance is exactly the "is this broken?" moment that erodes trust in a financial decision tool.

## Minor Observations

- `app/page.js`'s `ChatDemo` hero preview still depicts a free-scrolling open-chat exchange ("What matters most to you in a home?") — stale copy describing the old flow, not the new fixed wizard; sets the wrong expectation before signup.
- `app/compare/[id]/page.js` still uses chat-era CTA copy ("Continue the Conversation") and has no Rae/RaeSays at all, breaking the "narrates every step" brand commitment.
- The post-wizard AI chat fallback screen also has no Rae, despite being mid-flow.
- `StepNav.jsx`'s horizontal `flex` step list with no wrap is an unverified mobile risk (Casey persona) — flagged but not confirmed without rendering.

## Questions to Consider

1. If the wizard's whole premise is "one idea per screen so nobody feels overwhelmed," why does the very next screen (Profile) put 8 ideas on screen at once — deliberate density trade, or did the redesign simply run out of scope before reaching it?
2. Is the AI-chat fallback still needed given the wizard already covers budget/commute/must-haves/dealbreakers — or has it quietly become the app's most confusing, least-styled screen?
3. DESIGN.md's own "One Blob Rule" is violated by the `Blob` component's actual call sites everywhere — was that rule aspirational copy that never got implemented, or is two-blob-per-screen the real intended pattern and the written rule needs to catch up?
