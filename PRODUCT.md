# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary users are NYC renters, especially Gen Z and first-time renters, who have already shortlisted 2-3 apartments from Zillow, StreetEasy, a broker, or elsewhere and need to decide between them. They are not browsing for new listings — they arrive with specific properties in hand and want help deciding which one truly fits their life. The product will expand to the rest of the US later; NYC-specific assumptions (broker fees, StreetEasy as a source, subway/transit commutes) are current, not permanent.

## Product Purpose

Reimagine Renting turns a shortlist of already-found apartments into a structured decision: import each property, have a conversation that builds a renter profile (priorities, must-haves, lifestyle), then generate a side-by-side comparison covering estimated costs, move-in cash required, commute, everyday convenience/amenities, and a fit score per property — plus the open questions still worth asking before signing a lease. Success means the renter leaves with a confident, well-reasoned choice instead of a spreadsheet of guesses.

## Positioning

"This is not another apartment-search website." Competitors (Zillow, StreetEasy) help people find listings; this product assumes listings are already found and is the decision layer on top — AI-driven profile-building plus a cost/commute/lifestyle/fit comparison engine a listing site has no reason to build.

## Operating Context

Core flow: import properties (`/compare/new`, paste/import from Zillow/StreetEasy or manual entry, confirm extracted details) → conversational profile-building with an AI (`/compare/[id]/chat`) → review/edit the extracted profile (`/compare/[id]/profile`) → generate and view results (`/compare/[id]/results`) with cost reality, priority fit, lifestyle fit, must-haves, an open-questions panel, an AI agent panel for follow-up questions, and an explore/scenario mode for recalculating under different assumptions. A step nav tracks progress across this pipeline. A sample comparison (`/compare/sample`) lets a visitor preview results without going through the flow. Supabase stores comparisons/properties/profiles; Claude (Haiku) powers extraction, question generation, and explanations; Mapbox powers commute directions and the results map; Google Places powers nearby-amenity lookups.

## Capabilities and Constraints

- Supports comparing 2-3 properties per comparison (import capped at 3).
- Property import can pull from listing sites or be entered/edited manually; each property must be user-confirmed before continuing.
- Priorities are built through the guided questions and Rae conversation. A collapsed Priority Profile on Results lets the user review or edit them; saving refreshes the result.
- Results include: cost reality (estimated costs + move-in cash), priority fit, lifestyle fit, must-haves check, a questions panel, an AI agent for follow-up, and an explore mode for recalculating scenarios.
- Currently NYC-only in practice (transit commute assumptions, broker-fee cost modeling, StreetEasy as a named import source); multi-city support is a known future expansion, not yet built.
- Early MVP stage — validating whether the comparison flow itself is useful, not yet optimized for scale or a large existing user base.

## Brand Commitments

Product name: **RentWise** (rebranded from "Reimagine Renting" as part of the RentWise visual relaunch; repo/package name `apartment-compare` is an internal/technical name only, not the brand). The brand is carried by a persistent mascot character, **Rae**, who narrates the flow via a speech bubble on every step.

**"Rental Case" is the user-facing term** for what the code calls a comparison — a persistent workspace holding priorities, listings, results, and (eventually) tasks/comments/status. UI copy should say "Rental Case," not "comparison"; code identifiers, table names (`comparisons`, `comparison_properties`), and API routes (`/api/comparisons/...`) stay as-is — renaming those is out of scope until/unless a real schema migration is planned.

## Evidence on Hand

No real customer testimonials, press, or case studies exist yet. A synthetic `/compare/sample` walkthrough (see `lib/sampleComparison.js`) exists to demonstrate the results experience without fabricated real-world claims. Future work must not invent testimonials, user counts, or press mentions.

## Product Principles

1. Assume the user already found their properties — never re-litigate search/discovery as part of this product's job.
2. Every result must be traceable to what the renter actually told the product (profile, priorities, must-haves) or to sourced data (cost, commute, amenities) — no unexplained scores.
3. Confirmation gates (property details, profile) exist because AI extraction is fallible; preserve the "review and confirm before proceeding" pattern rather than trusting extraction silently.
4. Design for first-time/Gen Z renters who may not know standard NYC rental norms (broker fees, move-in cash, lease questions) — surface these rather than assuming prior knowledge.
5. Treat NYC specifics as current scope, not permanent architecture; avoid hardcoding assumptions in ways that block the planned US-wide expansion.

## Accessibility & Inclusion

No product-specific accessibility requirement has been established yet.
