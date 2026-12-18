# OpScope — Demo Video Storyboard & Voiceover Script (<= 3:00)

- **Target Runtime:** `2:35` (safely under the `3:00` Devpost limit)
- **Format:** 1080p screen capture, clean dark UI, clear English narration, zero copyrighted music, zero Riot Games logos/artwork, zero API keys or personal emails visible.

---

## Scene 1: The Coaching Pain Point & Instant Opening View (`0:00 – 0:22`)

- **On Screen:**
  - Open deployed **OpScope** web app directly on the default view (`Apex Horizon` · `Ascent` · `Defense` · `Operator`, `FICTIONAL SAMPLE DATA` badge visible in top-right, `Pack: 9m / 204r / 1038 ev` in header).
  - Briefly sweep cursor over the top evidence pill (`Matches: 3 | Sniper Rounds: 32 / 76 | Plotted Holds: 62`) and the `✓ 3-Way Parity` badge.
- **Voiceover (~45 words):**
  > "Preparing for a VALORANT match means spending hours scrubbing VODs just to track an opponent's Operator — where they peek early, when they fall back, and what utility sets them up. Meet **OpScope**: a zero-backend tactical scouting board built for coaches to generate anti-strats in seconds."

---

## Scene 2: Heatmap, Sightlines & The 0–20s Timing Shift (`0:22 – 1:15`)

- **On Screen:**
  - `0:22`: Click **Time Window -> `0-20s`** (or click the `0-20s` segment in the bottom Timeline Distribution Bar). Watch the Heatmap tighten sharply onto **`A Main Choke`** (`78.1% · 25 / 32 holds`).
  - `0:35`: Hover over **`A Main Choke`** on the schematic canvas to show the floating tooltip (`25 holds, 78.1% share, Opening Pick %, Pre-Peek Util %`), then point to Card 1 (**Primary Hold Tendency**) and its concrete **Counter-Call**.
  - `0:50`: Click **`20-45s`** on the Timeline Bar. Watch the glowing hotspot jump cleanly back from `A Main Choke` (Aggressive) to **`A Rafters / Heaven`** and **`A Tree`** (Passive).
  - `1:02`: Toggle map mode from **`Heatmap`** to **`Sightlines & Pins`** to show stance-coded pins, directional sightline arrows, and white opening-pick rings.
- **Voiceover (~115 words):**
  > "Here we're scouting Apex Horizon's defense on Ascent using our built-in deterministic 9-match, 204-round scrim pack. Filtering to the first 20 seconds immediately exposes a clear habit: Kestrel aggressively contests **A Main Choke** on **78.1% of Operator rounds** — 25 out of 32 holds.
  > Notice what happens when we click into **20 to 45 seconds**: the hotspot completely retreats to passive anchors in **A Rafters** and **A Tree**. Every map blueprint is 100% code-drawn on Canvas 2D with zero Riot art assets. Switching to **Sightlines and Pins** exposes exact view vectors, opening-pick conversion rings, and click-to-focus linkage with the sortable Zone Breakdown Table below."

---

## Scene 3: Pre-Peek Utility Tell, Low-Sample Guardrail & Zero-Key GRID Import (`1:15 – 1:58`)

- **On Screen:**
  - `1:15`: Click preset **`Apex · 0–20s A Main Tell`** (Sightlines & Pins + `Show Pre-Peek Setup Utility (<=4s)` checked). Point out the emerald curved tethers running from **`A Tree`** to **`A Main Choke`** and read Card 4 (**Pre-Peek Setup Utility Tell**: `Vane` casts `RECON` within 4s prior).
  - `1:30`: Click preset **`Vanguard · Hero Sniper & Relay`** to show the **3-Map Tactical Triptych** (`Ascent | Bind | Haven`) and the `Bastion -> Flick` force-buy weapon relay insight.
  - `1:40`: Click preset **`Low-Sample Guardrail (n < 20)`**. Highlight the amber **`⚠ LOW SAMPLE (n < 20)`** cards warning the coach not to overfit small samples.
  - `1:48`: Click **`Import GRID JSON`** and select `tests/fixtures/mock-grid-snapshot.json`. Watch the top-right badge flip instantly to green **`IMPORTED GRID SNAPSHOT`** and recompute all panels in browser memory.
- **Voiceover (~110 words):**
  > "Two details separate OpScope from generic stat pages. First: GRID telemetry provides ability *cast* coordinates even without landing points. OpScope links teammate utility cast within 4 seconds before a peek — revealing that Vane throws a recon dart from A Tree right before Kestrel peeks A Main. Hear the dart, call the Op.
  > Second: switching to Vanguard Pulse shows our 3-map triptych and tracks Sentinel-to-Duelist hero-sniper drops on force buys — while narrow slices under 20 rounds automatically trigger an amber **Low Sample** warning. And for real GRID matches, our local Node CLI exports keyless snapshots you drag and drop right into browser memory — zero API keys ever touch the frontend."

---

## Scene 4: JetBrains Workflow, 3-Way Parity Tests & Coach Brief Export (`1:58 – 2:35`)

- **On Screen:**
  - `1:58`: Switch to **IntelliJ IDEA / WebStorm**. Show the `.run/` shared run configurations dropdown in the top-right toolbar (`1_Dev_Server`, `2_Unit_&_Consistency_Tests`, `3_Regenerate_Sample_Data`, `4_Production_Build`).
  - `2:06`: Click Run on **`2_Unit_&_Consistency_Tests`**. Show the green IDE Test Runner tree passing all 28 Vitest assertions — briefly highlighting `tests/consistency.test.ts` (asserting Map == Table == Insight denominator parity across 60 random filter slices).
  - `2:22`: Switch back to OpScope in the browser, click **`Export Coach Brief (.md)`**, and briefly flash the downloaded Markdown anti-strat sheet.
- **Voiceover (~80 words):**
  > "Under the hood, OpScope is engineered around a pure-function TypeScript analysis layer managed in JetBrains IDE with shared `.run` configurations. Running our Vitest suite right from the IDE toolbar verifies 28 tests — including hard 3-way consistency assertions across 60 random filter combinations proving that map dots, table totals, and insight denominators never drift.
  > Finally, one click exports the live scouting view as a ready-to-share Markdown Coach Brief. Thanks for watching — that's **OpScope**."
