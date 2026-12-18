# AI_SHOWCASE.md — Building OpScope with JetBrains Tools & AI-Assisted Engineering

> **Cloud9 x JetBrains: Sky's The Limit Hackathon 2026 — Best AI-Powered Workflow Story Showcase**
> **Project:** OpScope — VALORANT Operator Tendency, Economy & Pre-Peek Setup Utility Scouting Board

---

## 1. Engineering Problem & Why Workflow Discipline Mattered

Pre-match VALORANT scouting dashboards fail in production for three subtle engineering reasons:

1. **Silent Metric Drift Across Panels:** When map heatmaps, sortable summary tables, and natural-language coach cards each filter raw events independently, a coach spots `25 / 32` on a card while the table sums to `31` — immediately destroying trust in the tool.
2. **Real-World Telemetry Gaps (GRID Cast Coordinates Without Landing Points):** Official VALORANT esports feeds expose *where and when* an ability was cast (`player-used-ability`), not always where a dart or flash landed. Naive analytics skip utility entirely or fabricate landing locations.
3. **Frontend Secret Leakage:** Connecting a static hackathon web app directly to GRID with `VITE_GRID_API_KEY` exposes credentials in client bundles and triggers CORS blocks.

Solving all three cleanly within a hackathon timeline required strict architectural decomposition, deterministic test fixtures, and rapid feedback loops inside the JetBrains IDE ecosystem.

---

## 2. How JetBrains Tooling Structured the Development Loop

### 2.1 Zero-Friction Shared Run Configurations (`.run/*.run.xml`)
Instead of relying on ad-hoc terminal commands, the repository ships four committed JetBrains run configurations under `.run/`:
- **`1_Dev_Server.run.xml`** — instant Vite HMR for tuning the Canvas 2D Gaussian KDE heatmap and sightline vectors.
- **`2_Unit_&_Consistency_Tests.run.xml`** — runs the entire 28-test Vitest suite directly inside the JetBrains IDE Test Runner with click-to-source failure navigation.
- **`3_Regenerate_Sample_Data.run.xml`** — regenerates the fixed-seed (`SEED = 20261218`) 9-match / 204-round / 1,038-event scrim pack via `tsx`.
- **`4_Production_Build.run.xml`** — executes strict TypeScript verification (`tsc --noEmit`) followed by static bundle verification (`vite build`).

### 2.2 Pure-Function Analysis Core + Hard Invariant Verification
Every analytics module in `src/analysis/` (`tendency.ts`, `economy.ts`, `utilityCombo.ts`, `transfers.ts`, `insights.ts`) is 100% DOM-free and side-effect-free. This enabled:
- **60-slice seeded property testing** in `tests/consistency.test.ts` asserting `mapPoints.length === sum(zoneRows.holds) === sum(timeline.holds) === positionInsight.evidence.events === utilityCombo.evaluatedHolds`.
- **Exact small-sample guardrail testing (`n = 19` vs `n = 20`)** verifying that low-confidence tactical slices always degrade to amber `LOW SAMPLE (n < 20)` advisories instead of overstating small-sample noise.
- **Zero-key GRID snapshot testing** using `tests/fixtures/mock-grid-snapshot.json` to validate raw GRID world-coordinate normalization, ability-name classification, malformed-record resilience, and provenance badge switching (`IMPORTED GRID SNAPSHOT`).

---

## 3. Hardest Engineering Challenges & How AI-Assisted Iteration Resolved Them

### Challenge A — Teammate Pre-Peek Utility Correlation Under Player-Level Filters
- **Failure Mode Caught Early:** When a coach filters `Player = Kestrel` (the AWPer) and `Time Window = 20-45s`, naively filtering `setup_utility_cast` events by `player` and `timeBucket` dropped teammate `Vane`'s recon cast fired 2.2 seconds earlier from `A Tree`!
- **Solution:** In `src/analysis/tendency.ts`, `buildEnrichedHoldPoints()` filters `sniper_hold` events across all 7 dimensions first, then joins each hold against the full match-round `(matchId, roundNumber, teamName)` utility index within `[holdTime - 4.0s, holdTime]`. Filtering by the AWPer now preserves every teammate pre-peek setup cue and keeps the utility denominator locked identically to `mapPoints.length`.

### Challenge B — Visual Parity on `"All Maps"` Without Distorting Geometry
- **Failure Mode Avoided:** Plotting `Ascent`, `Bind`, and `Haven` normalized coordinates onto a single overlapping canvas creates meaningless spatial noise, whereas hiding the map breaks visual parity with the Zone Breakdown Table.
- **Solution:** In `src/ui/schematicCanvas.ts`, selecting `Map = All Maps` renders a **3-Map Tactical Triptych** (`Ascent | Bind | Haven`) inside the same Canvas 2D stage. Every filtered hold renders on its exact map schematic, clicking any frame zooms directly into that map, and the live `PLOTTED HOLDS` counter matches the table footer 1-to-1.

### Challenge C — Realistic Economy Attribution for Weapon Relays
- **Failure Mode Caught Early:** When Sentinel `Bastion` buys an Operator/Outlaw on a force-buy round and drops it to Duelist `Flick` (`weapon_transfer`), filtering `Player = Flick` initially under-counted `Flick`'s economy rounds because `Bastion` owned the `weapon_buy` event.
- **Solution:** `src/analysis/economy.ts` detects `weapon_transfer` events targeting the filtered player and credits those funded rounds into the recipient's economy profile, while `src/analysis/transfers.ts` matches `filters.player` on *either* donor or recipient side.

---

## 4. Hands-On JetBrains IDE / Air / Junie Session Verification Log

> **Maintainer Verification Section (Completed locally in JetBrains IDE prior to final Devpost submission):**

- **JetBrains Tools Used:**
  - [ ] IntelliJ IDEA Ultimate / WebStorm (Version: `<!-- e.g. 2026.x -->`)
  - [ ] JetBrains Junie / JetBrains Air (Version / Task: `<!-- record exact local task run -->`)
- **Real Local Task Executed in JetBrains Tooling:**
  - `<!-- Example: Ran 2_Unit_&_Consistency_Tests via IDEA Test Runner (28/28 green) and used Junie/Air to add an additional edge-case assertion in tests/analysis.test.ts and refine a counter-call template in src/analysis/insights.ts -->`
- **Verified IDE Screenshot:**
  - `<!-- Place clean screenshot (no account email or license key visible) at docs/screenshots/jetbrains-workflow.png and link below -->`
  - `![JetBrains IDE Workflow & Green Vitest Tree](docs/screenshots/jetbrains-workflow.png)`

---

## 5. Key Takeaways for Esports Analytics Engineering

1. **Test invariants, not just happy paths:** A 60-slice seeded consistency test catches subtle denominator bugs in milliseconds that manual UI clicking rarely discovers.
2. **Treat telemetry constraints as design advantages:** Using GRID cast-origin positions within a 4-second pre-peek window produced a *more* coach-actionable audio/visual trigger ("hear Sova recon from Tree -> expect Op on A Main") than attempting brittle projectile physics reconstruction.
3. **Keep security architectural, not procedural:** Splitting local Node ingestion (`scripts/ingest-grid.ts`) from pure browser-memory JSON import guarantees zero leaked keys on public static hosting.
