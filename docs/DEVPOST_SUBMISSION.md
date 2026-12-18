# Devpost Submission Copy — OpScope (Category 1: VAL/GC)

> Ready-to-paste English copy for the Cloud9 x JetBrains: Sky's The Limit Hackathon 2026 submission form.
> **Important reminder before submitting:** In the JetBrains Tooling Explanation section, keep ONLY the exact JetBrains tools you personally installed and ran locally.

---

## Project Title
**OpScope — VALORANT Operator Tendency, Economy & Pre-Peek Setup Utility Scouting Board**

## Tagline (<= 120 chars)
Instant VALORANT sniper scouting: heatmaps, 0-20s timing shifts, <=4s pre-peek utility tells & zero-key GRID import.

## Category
`Category 1 (VAL/GC) — VALORANT Tactical Scouting, Utility Placement & Operator Profiler`

---

## Inspiration
VALORANT and Game Changers coaching staff routinely spend 6–10 hours scrubbing VODs before a single series just to answer four critical questions about an opponent's AWPer: *Which choke do they peek in the first 20 seconds? Where do they fall back after 0:20? Which teammate throws a recon or flash right before they swing? And which teammate buys and drops them a hero sniper on force-buy rounds?*

Existing stats sites give flat season averages without timing windows, weapon drop relays, or pre-peek utility correlation — and coaches cannot trust analytics dashboards where map dots, tables, and takeaway cards disagree on basic counts.

## What It Does
**OpScope** is an instant, zero-backend tactical scouting console built with TypeScript, Vite, and HTML5 Canvas 2D:

- **Dual-Mode Schematic Tactical Blueprint (`Ascent`, `Bind`, `Haven` + 3-Map Triptych):** Switch smoothly between a colorblind-safe continuous Gaussian KDE **Heatmap** (with numeric density scale) and **Sightlines & Pins** showing stance-coded holds, directional view vectors, and opening pick conversion halos. All maps are code-drawn vector schematics with zero Riot Games art assets.
- **Pre-Peek Setup Utility Tells (`<= 4.0s` Window):** Working natively with GRID's cast-position telemetry (without requiring unavailable utility landing points), OpScope links teammate `recon`, `flash`, `smoke`, and `stun` casts fired within 4 seconds prior to a sniper peek — turning an initiator audio cue into an immediate anti-strat callout.
- **5 Actionable Coach Insight Cards + Counter-Calls:** Automatically synthesizes Primary Hold Tendency, Round Timing Shift (`0-20s` vs `20s+`), Economy & First-Op Round Trigger, Pre-Peek Utility Tell, and Weapon Relay / Drop Pattern — each paired with a concrete tactical counter-call and an automatic **amber `Low Sample (n < 20)` guardrail**.
- **One-Click Pre-Match Coach Brief Export (`.md`):** Exports the active filtered scouting report, counter-calls, timing shifts, and zone breakdown table directly to Markdown for pre-match team briefings.
- **Zero-Key Dual-Track Data Architecture:** Opens immediately with a deterministic 9-match / 204-round / 1,038-event fictional scrim pack (`FICTIONAL SAMPLE DATA`), while supporting real GRID Open Access feeds through a local Node CLI (`scripts/ingest-grid.ts`) and pure browser-memory drag-and-drop import (`IMPORTED GRID SNAPSHOT`) — guaranteeing zero API key exposure in the static web bundle.

## How We Built It
- **Pure-Function Analysis Layer (`src/analysis/`):** Zero DOM dependencies across tendency, economy, pre-peek utility correlation, weapon transfer graphs, and insight synthesis.
- **Hard 3-Way Numeric Parity:** A single canonical filtered event slice drives the Canvas blueprint, Zone Breakdown Table, Timing Distribution Bar, and Insight Cards. Our automated Vitest suite enforces `Map plotted holds === Table sum(holds) === Timeline sum(holds) === Insight sample denominator` across curated views, 60 seeded random multi-dimensional filter combinations, and an imported GRID snapshot fixture.
- **Custom Canvas 2D Tactical Engine (`src/ui/schematicCanvas.ts`):** HiDPI procedural blueprints, offscreen Gaussian KDE density rendering, curved teammate utility tethers, interactive zone tooltips, and bidirectional map-to-table highlighting — achieving `< 1ms` filter recomputation with zero heavy charting dependencies and zero external CDN assets.

## Challenges We Ran Into
1. **Preserving Teammate Utility Under Single-Player Filters:** Filtering to an individual AWPer (`Kestrel`) initially hid teammate (`Vane`) recon casts. We redesigned `buildEnrichedHoldPoints()` to join filtered holds against the full match-round team utility index within `[t - 4.0s, t]`, preserving every teammate setup tell while maintaining strict denominator parity.
2. **Weapon Relay Economy Credit:** When a Sentinel (`Bastion`) buys an Outlaw/Operator and drops it to a Duelist (`Flick`), filtering by the recipient previously under-counted their force-buy sniper rounds. We added transfer-aware recipient resolution in `src/analysis/economy.ts`.
3. **Keeping GRID Credentials Out of Static Hosting:** Rather than embedding a leaky `VITE_GRID_API_KEY`, we architected an offline-capable Node CLI normalizer plus browser-memory JSON/JSONL drag-and-drop import.

## JetBrains Tooling Explanation (Verify Locally Before Pasting!)
- **IntelliJ IDEA / WebStorm** *(edit to match exact IDE installed)*: Used as the primary TypeScript development and verification environment. We committed four shared JetBrains run configurations in `.run/` (`1_Dev_Server`, `2_Unit_&_Consistency_Tests`, `3_Regenerate_Sample_Data`, `4_Production_Build`) so any reviewer opening the project gets one-click dev server, Vitest Test Runner execution, deterministic dataset regeneration, and production type-check/build right in the IDE toolbar.
- **JetBrains IDE Test Runner & TypeScript Inspections**: Used continuously while tuning the 3-way numeric parity suite (`tests/consistency.test.ts`) and GRID normalizer edge-case tests (`tests/gridNormalizer.test.ts`), verifying 28/28 green assertions with zero strict-mode TypeScript warnings.
- *(Optional — include ONLY if run locally)* **JetBrains Junie / JetBrains Air**: Used to refine edge-case unit tests and verify coach counter-call phrasing directly within the IDE workflow (full breakdown documented in `AI_SHOWCASE.md`).

## Accomplishments That We're Proud Of
- **Zero-trust-gap analytics:** Live `✓ 3-Way Parity` verification guarantees coaches never see conflicting numbers between visual heatmaps, tables, and insight summaries.
- **Coach-first anti-stratting:** Connecting 4-second teammate utility cast triggers to sniper holds creates an insight teams can actually call live mid-round.
- **Strict compliance & security:** 100% original procedural schematics, zero Riot art assets, zero real-team misrepresentation, and zero exposed API keys.

## What's Next for OpScope
- Expanding `src/data/mapZones.ts` blueprints across the full VCT map pool (`Lotus`, `Sunset`, `Abyss`, `Pearl`, `Split`).
- Adding multi-series opponent comparison (Patch A vs Patch B sniper adaptation drift).
- Exporting annotated tactical call-sheets directly as PNG snapshots alongside Markdown briefs.
