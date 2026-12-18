# OpScope — VALORANT Operator Tendency, Economy & Pre-Peek Setup Utility Scouting Board

> **Cloud9 x JetBrains: Sky's The Limit Hackathon 2026**
> **Track:** Category 1 (VAL/GC) — VALORANT Tactical Scouting, Utility Placement & Operator Profiler

**OpScope** is a pure-frontend TypeScript + Vite + HTML5 Canvas 2D pre-match tactical scouting board built for VALORANT and Game Changers coaching staff. Instead of scrubbing through hours of VODs to map an opponent's AWPer, coaches get instant answers to four match-winning anti-strat questions:

1. **Where & Stance:** Where does the opponent's primary sniper hold (`Heatmap` Gaussian KDE & `Sightlines & Pins`), and is it an aggressive forward peek or passive anchor?
2. **When (Timing Shift):** Does the sniper contest early (`0–20s`) before falling back to passive crossfires (`20–45s` / `45s+`)?
3. **Pre-Peek Setup Utility Tell (`<= 4s`):** Which teammate casts a recon, flash, smoke, or stun within 4 seconds *before* the sniper peeks — turning an initiator audio cue into an immediate *"Sniper Active"* callout?
4. **Economy & Weapon Relay:** When is the earliest First-Op warning round, how frequently do they hero-sniper on `force`/`semi-buy` rounds, and which teammate buys & drops (`weapon_transfer`) the Operator/Outlaw?

---

## Architecture & Zero-Key Security Model

OpScope intentionally runs as a **100% static frontend web application** with **zero backend servers and zero frontend API keys**:

```text
[Track A: Zero-Config Instant Demo]
  scripts/generate-sample-data.ts (SEED=20261218)
       └──> public/data/sample-scouting-pack.json (9 matches / 204 rounds / 1,038 events)
                 └──> Static Web UI (Badge: "FICTIONAL SAMPLE DATA")

[Track B: Real GRID Open Access Data — Zero Browser Secret Exposure]
  Local Node CLI: scripts/ingest-grid.ts (reads local process.env.GRID_API_KEY or local JSONL)
       └──> Keyless normalized JSON snapshot
                 └──> Drag-and-Drop / "Import GRID JSON" in browser memory
                           └──> Static Web UI (Badge: "IMPORTED GRID SNAPSHOT")
```

- **Strict Secret Boundary:** `GRID_API_KEY` is read **only** in the local Node CLI (`scripts/ingest-grid.ts`). No `VITE_GRID_API_KEY` or API token is ever read, referenced, or bundled into `dist/`.
- **Strict 3-Way Numeric Consistency:** A single pure-function analysis pipeline (`src/analysis/insights.ts`) drives the Canvas map, Zone Breakdown Table, Timing Distribution Bar, and Coach Insight Cards — enforced by automated Vitest assertions across curated and 60 seeded random filter combinations (`Map plotted holds === Table sum(holds) === Timeline sum(holds) === Insight sample denominator`).
- **Statistical Discipline (`n < 20` Guardrail):** Any insight slice backed by fewer than 20 unique sniper rounds automatically degrades to an amber `LOW SAMPLE (n < 20) — Treat as early tendency` warning.

---

## Quick Start

```bash
npm install
npm run dev       # Launch local Vite dev server
npm test          # Run 28 Vitest unit, GRID normalizer & 3-way consistency assertions
npm run build     # Type-check (tsc --noEmit) & build zero-CDN static dist/
```

### Regenerating the Deterministic Sample Pack

```bash
npm run data:generate
```

### Local GRID Ingestion CLI (Node-Only)

```bash
# Offline conversion of a local GRID JSON / JSONL export (no API key required)
npm run grid:ingest -- --input tests/fixtures/mock-grid-snapshot.json --out snapshots/demo-grid.json

# Live GRID Open Access Series State pull (requires local GRID_API_KEY in .env)
cp .env.example .env
npm run grid:ingest -- --series <GRID_SERIES_ID> --out snapshots/series.json
```

Then drag and drop the exported `.json` file directly onto the OpScope browser window (or click **Import GRID JSON**).

---

## JetBrains IDE Shared Run Configurations (`.run/`)

Opening this repository in **IntelliJ IDEA** or **WebStorm** automatically loads four shared run configurations in the top-right toolbar:

| Configuration | File | Command |
| :--- | :--- | :--- |
| `1_Dev_Server` | `.run/1_Dev_Server.run.xml` | `npm run dev` |
| `2_Unit_&_Consistency_Tests` | `.run/2_Unit_&_Consistency_Tests.run.xml` | `npm test` |
| `3_Regenerate_Sample_Data` | `.run/3_Regenerate_Sample_Data.run.xml` | `npm run data:generate` |
| `4_Production_Build` | `.run/4_Production_Build.run.xml` | `npm run build` |

---

## Documentation Index

- [`docs/METHODOLOGY.md`](docs/METHODOLOGY.md) — Statistical definitions, zone classification rationale, GRID cast-origin pre-peek utility correlation, and limitations
- [`docs/DEVPOST_SUBMISSION.md`](docs/DEVPOST_SUBMISSION.md) — Devpost project description & JetBrains tooling write-up
- [`docs/VIDEO_SCRIPT.md`](docs/VIDEO_SCRIPT.md) — `<= 3:00` demo video storyboard & voiceover script
- [`AI_SHOWCASE.md`](AI_SHOWCASE.md) — AI-powered engineering & JetBrains workflow showcase

---

## Riot Games Developer Policy & Compliance Notice

- All map visuals are **original procedural Canvas 2D schematic blueprints** (*"Schematic tactical layout — not to scale, no Riot Games assets used"*).
- **Zero** Riot Games official minimap artwork, agent portraits, weapon icons, or esports team logos are included anywhere in this repository.
- Built-in sample datasets use **100% fictional teams** (`Apex Horizon`, `Vanguard Pulse`) and **100% fictional player handles** (`Kestrel`, `Vane`, `Nyx`, `Aegis`, `Pyre`, `Flick`, `Bastion`, `Echo`, `Sable`, `Kova`).
- Licensed under the [MIT License](LICENSE).
