# OpScope — Scouting Methodology & Statistical Specification

## 1. Objective & Coaching Workflow Alignment

**OpScope** targets **Category 1 (VAL/GC)** by turning match event telemetry into pre-match anti-stratting intelligence for VALORANT and Game Changers coaching staff. Rather than displaying generic K/D scoreboards, OpScope models the four operational questions coaches answer before facing a sniper-heavy opponent:

1. **Spatial Hold Tendency & Aggression Profile** (`src/analysis/tendency.ts`)
2. **Round-Clock Stance Shift (`0–20s` vs `20–45s` vs `45s+`)** (`src/analysis/tendency.ts`, `src/analysis/insights.ts`)
3. **Economy Discipline, First-Op Warning & Weapon Relay Networks** (`src/analysis/economy.ts`, `src/analysis/transfers.ts`)
4. **Pre-Peek Setup Utility Tells (`<= 4.0s` prior cast correlation)** (`src/analysis/utilityCombo.ts`)

---

## 2. Unified Event Schema & Deterministic Zone Classification

All telemetry — whether loaded from the built-in deterministic sample pack (`SEED = 20261218`) or normalized from GRID Open Access JSON/JSONL exports (`src/data/gridNormalizer.ts`) — maps into a single typed `ScoutingEvent` schema (`src/data/types.ts`):

- **Tracked Heavy Weapons:** `Operator`, `Outlaw`, `Marshal`, `Odin`
- **Tracked Event Types:** `weapon_buy`, `weapon_transfer`, `sniper_hold`, `opening_pick`, `sniper_death`, `setup_utility_cast`
- **Normalized Spatial Frame:** `[0, 1] x [0, 1]` schematic blueprint coordinates. Raw GRID game-world coordinates are min-max normalized against per-map bounding boxes and clamped into `[0.04, 0.96]`.

### Deterministic Stance Dictionary (`src/data/mapZones.ts`)
Each supported schematic map (`Ascent`, `Bind`, `Haven`) defines 9–10 non-overlapping tactical zones with explicit bounding boxes, default sightline anchors, and a deterministic `stance` tag (`aggressive`, `passive`, or `retake`):

- **`aggressive`**: Forward barrier-line chokes and early-contact duel lanes (e.g., `Ascent: A Main Choke, Mid Arch, B Main Choke`; `Bind: B Long Choke, A Short / Cubby, A Showers Choke`; `Haven: C Long Cubby, Mid Window, A Long Ramp`).
- **`passive`**: Protected site anchors, elevated fallbacks, and connector crossfires (e.g., `Ascent: A Rafters / Heaven, A Tree / Catwalk, Mid Market, B Back / Boathouse`; `Bind: A Lamps / U-Hall, B Hall / Back Site`; `Haven: A Heaven / Tower, Garage / Double Doors, C Back / Logs`).
- **`retake`**: Defender spine / CT spawn rotation corridors typically occupied in late-round or post-plant retakes (`CT Link / Retake`).

Because stance is derived strictly from the map zone dictionary rather than ad-hoc manual labeling, any imported GRID snapshot receives identical classification reproducibility.

---

## 3. Core Statistical Definitions & Three-Way Parity Invariant

### 3.1 Single Source of Truth (`buildEnrichedHoldPoints`)
To prevent cross-panel numeric drift, every spatial metric originates from one canonical filtered array, `mapPoints: EnrichedHoldPoint[]` (all `sniper_hold` events matching the active 7-dimension filter state):

- **Plotted Map Event Count:** $N_{\text{map}} = |\text{mapPoints}|$
- **Zone Breakdown Table Sum:** $N_{\text{table}} = \sum_{z} \text{holds}(z)$
- **Timing Distribution Sum:** $N_{\text{time}} = \text{holds}_{0\text{–}20\text{s}} + \text{holds}_{20\text{–}45\text{s}} + \text{holds}_{45\text{s}+}$
- **Primary Position, Timing & Pre-Peek Utility Insight Denominator:** $N_{\text{insight}}$

OpScope guarantees the hard invariant:

$$N_{\text{map}} \equiv N_{\text{table}} \equiv N_{\text{time}} \equiv N_{\text{insight}}$$

This invariant is verified continuously in the live UI (`✓ 3-Way Parity` badge) and enforced across 10 curated slices, 60 seeded random multi-dimensional filter combinations, and the GRID import fixture in `tests/consistency.test.ts`.

### 3.2 Key Metrics
- **Zone Share %:** $\frac{\text{holds}(z)}{N_{\text{map}}} \times 100$ (safe-zero when $N_{\text{map}} = 0$).
- **Sniper Round Coverage %:** $\frac{\text{unique rounds with a hold in } z}{\text{unique filtered sniper rounds}} \times 100$.
- **Opening Pick Conversion %:** Percentage of holds in zone $z$ paired with an `opening_pick` by the same player in the same match, round, and zone within $[-1.0\text{s}, +6.0\text{s}]$ of the hold timestamp.
- **First-Op Round Warning:** Per half (`H1: R1–R12`, `H2: R13–R24` normalized to half-round `1..12`), records the earliest round index containing a tracked heavy weapon purchase, reporting both earliest (`min`) and average (`mean`) warning round.
- **Force / Semi-Buy Hero Sniper Share:** Percentage of all tracked sniper buy rounds in the filtered scope that occurred during `force` or `semi-buy` economy states (`forceSemiSniperRounds / uniqueBuyRounds`, crediting dropped weapons when filtering by recipient player) — an unbiased ratio even on sparse GRID snapshots where non-sniper rounds emit no buy events.
- **Sniper Survival / Save Rate:** $100 - \frac{\text{unique sniper rounds with sniper\_death}}{\text{unique active sniper rounds}} \times 100$.

---

## 4. Modeling Pre-Peek Setup Utility Without Utility Landing Coordinates

A well-known constraint of VALORANT esports event feeds (including GRID Open Access) is that ability events report **caster player position and cast timestamp**, not necessarily projectile landing coordinates or smoke/flash impact zones.

OpScope turns this constraint into a practical coaching signal:
1. For each filtered `sniper_hold` event $h$ at time $t_h$, the engine searches all `setup_utility_cast` events $u$ from the **same match, round, and team** (preserving teammate casts even when filtering to a single AWPer!).
2. A utility cast links to hold $h$ if and only if:
   $$0 \le (t_h - t_u) \le 4.0\text{ seconds}$$
3. Ability labels from raw GRID feeds (e.g., `Recon Bolt`, `Haunt`, `Flashpoint`, `Paranoia`, `Dark Cover`, `Fault Line`) are deterministically mapped into four tactical classes: `recon`, `flash`, `smoke`, `stun`.
4. The canvas overlays a directional tether from the **teammate's cast zone** (e.g., `Vane` in `A Tree / Catwalk`) to the **sniper's peek zone** (`Kestrel` at `A Main Choke`) with average lead time (e.g., `-2.4s`). In live matches, players hear the initiator cast cue before seeing the sniper — making cast-origin correlation directly actionable as an in-round anti-strat callout.

---

## 5. Small-Sample Statistical Guardrail (`n < 20`)

Tactical data sliced across 7 dimensions (Team × Map × Player × Side × Weapon × Time Window × Buy Tier) frequently yields small samples where percentages like `100% (2/2)` can mislead players on match day.

- **Hard Threshold:** `LOW_SAMPLE_THRESHOLD = 20` unique rounds (`src/analysis/tendency.ts`).
- Every `CoachInsight` carries explicit `sampleRounds`, `lowSample: sampleRounds < 20`, and `evidence: { matches, rounds, events }`.
- When `lowSample === true`, the UI switches the card border and confidence pill to high-contrast amber (`⚠ LOW SAMPLE (n < 20) — Treat as early tendency`) and surfaces the identical caveat in exported Markdown Coach Briefs.

---

## 6. Data Provenance, Compliance & Limitations

### Dual-Track Provenance Separation
- **Sample Mode (`FICTIONAL SAMPLE DATA`):** Ships a fixed-seed (`SEED = 20261218`) synthetic scrim dataset of 2 fictional teams (`Apex Horizon`, `Vanguard Pulse`), 9 matches, 204 legal VALORANT rounds, and 1,038 events so judges can evaluate every interaction in 1 second with zero setup.
- **GRID Mode (`IMPORTED GRID SNAPSHOT`):** Coaches pull or convert real GRID Open Access feeds offline via `scripts/ingest-grid.ts` (keeping `GRID_API_KEY` strictly on their local workstation) and drag-and-drop the resulting JSON/JSONL snapshot into OpScope for pure in-memory browser analysis.

### Known Limitations & Future Work
1. **Schematic Geometry:** Vector blueprints are intentionally stylized and not to scale to remain 100% compliant with Riot Games Developer Policies; pixel-level wallbang geometry is out of scope.
2. **Kill-Only GRID Feeds:** When a GRID feed lacks continuous position ticks and only supplies combat kills (`player-killed-player`), OpScope synthesizes paired `sniper_hold` coordinates from the combat location — accurately capturing contested holds while under-representing uncontested passive holds where no duel occurred.
3. **Current Map Pool:** Built-in schematic blueprints cover `Ascent`, `Bind`, and `Haven`; adding additional VCT rotation maps requires only appending declarative `MapBlueprint` entries to `src/data/mapZones.ts`.
