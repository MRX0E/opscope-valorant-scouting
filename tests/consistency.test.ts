import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { generateSampleDataset, SAMPLE_SEED } from "../scripts/generate-sample-data";
import { runScoutingAnalysis } from "../src/analysis/insights";
import { DEFAULT_FILTERS, LOW_SAMPLE_THRESHOLD } from "../src/analysis/tendency";
import { parseImportedGridSnapshot } from "../src/data/loader";
import type {
  BuyTier,
  FilterState,
  HeavyWeapon,
  MapName,
  ScoutingDataset,
  Side,
  TimeBucket
} from "../src/data/types";

const sampleDataset = generateSampleDataset(SAMPLE_SEED);
const gridFixture = parseImportedGridSnapshot(
  readFileSync(resolve(process.cwd(), "tests/fixtures/mock-grid-snapshot.json"), "utf-8")
).dataset;

/**
 * Hard 3-way consistency assertion:
 *   Map rendered event points === Zone Breakdown Table sum(holds)
 *                             === Timeline sum(holds)
 *                             === Insight Card denominators (Position, Timing, Pre-Peek Utility)
 * Plus strict n < 20 lowSample invariant and NaN/Infinity freedom.
 */
function assertThreeWayConsistency(dataset: ScoutingDataset, filters: FilterState): void {
  const res = runScoutingAnalysis(dataset, filters);

  const mapPointCount = res.mapPoints.length;
  const tableHoldSum = res.zoneRows.reduce((sum, row) => sum + row.holds, 0);
  const timelineHoldSum = res.timeline.reduce((sum, bucket) => sum + bucket.holds, 0);

  const posInsight = res.insights.find((i) => i.category === "position")!;
  const timingInsight = res.insights.find((i) => i.category === "timing")!;
  const utilInsight = res.insights.find((i) => i.category === "utility_combo")!;

  // 1. Strict 3-way numeric parity
  expect(res.summary.totalHolds).toBe(mapPointCount);
  expect(tableHoldSum).toBe(mapPointCount);
  expect(timelineHoldSum).toBe(mapPointCount);
  expect(posInsight.evidence.events).toBe(mapPointCount);
  expect(timingInsight.evidence.events).toBe(mapPointCount);
  expect(res.utilityCombo.evaluatedHolds).toBe(mapPointCount);
  expect(utilInsight.evidence.events).toBe(mapPointCount);

  // 2. Sniper round sample denominator parity
  expect(posInsight.sampleRounds).toBe(res.summary.sniperRounds);
  expect(timingInsight.sampleRounds).toBe(res.summary.sniperRounds);
  expect(utilInsight.sampleRounds).toBe(res.summary.sniperRounds);

  // 3. Share % sums cleanly to ~100% when non-empty, or 0 when empty
  const shareSum = res.zoneRows.reduce((sum, row) => sum + row.sharePct, 0);
  const timeShareSum = res.timeline.reduce((sum, b) => sum + b.sharePct, 0);
  if (mapPointCount > 0) {
    expect(shareSum).toBeGreaterThanOrEqual(99.5);
    expect(shareSum).toBeLessThanOrEqual(100.5);
    expect(timeShareSum).toBeGreaterThanOrEqual(99.5);
    expect(timeShareSum).toBeLessThanOrEqual(100.5);
  } else {
    expect(shareSum).toBe(0);
    expect(timeShareSum).toBe(0);
  }

  // 4. Every insight strictly obeys n < 20 lowSample rule & never emits NaN/Infinity
  expect(res.insights).toHaveLength(5);
  for (const ins of res.insights) {
    expect(ins.lowSample).toBe(ins.sampleRounds < LOW_SAMPLE_THRESHOLD);
    expect(ins.headline).not.toContain("NaN");
    expect(ins.metricPrimary).not.toContain("NaN");
    expect(ins.metricPrimary).not.toContain("Infinity");
  }
}

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

describe("3-Way Numeric Consistency Hard Assertions (Map == Table == Insight Denominators)", () => {
  const curatedSlices: Array<{ name: string; filters: FilterState }> = [
    { name: "Full 9-match pack (ALL)", filters: { ...DEFAULT_FILTERS } },
    {
      name: "Apex Ascent Defense Operator (All time)",
      filters: { team: "Apex Horizon", map: "Ascent", player: "ALL", side: "defense", weapon: "Operator", timeBucket: "ALL", buyTier: "ALL" }
    },
    {
      name: "Apex Ascent Defense Operator (0-20s)",
      filters: { team: "Apex Horizon", map: "Ascent", player: "Kestrel", side: "defense", weapon: "Operator", timeBucket: "0-20s", buyTier: "ALL" }
    },
    {
      name: "Apex Ascent Defense Operator (20-45s)",
      filters: { team: "Apex Horizon", map: "Ascent", player: "Kestrel", side: "defense", weapon: "Operator", timeBucket: "20-45s", buyTier: "ALL" }
    },
    {
      name: "Apex Ascent Defense Operator (45s+)",
      filters: { team: "Apex Horizon", map: "Ascent", player: "Kestrel", side: "defense", weapon: "Operator", timeBucket: "45s+", buyTier: "ALL" }
    },
    {
      name: "Vanguard Force-Buy Hero Sniper",
      filters: { team: "Vanguard Pulse", map: "ALL", player: "ALL", side: "ALL", weapon: "ALL", timeBucket: "ALL", buyTier: "force" }
    },
    {
      name: "Vanguard Flick on Bind Defense",
      filters: { team: "Vanguard Pulse", map: "Bind", player: "Flick", side: "defense", weapon: "ALL", timeBucket: "ALL", buyTier: "ALL" }
    },
    {
      name: "Haven Attack Outlaw only",
      filters: { team: "ALL", map: "Haven", player: "ALL", side: "attack", weapon: "Outlaw", timeBucket: "ALL", buyTier: "ALL" }
    },
    {
      name: "Odin heavy holds across all maps",
      filters: { team: "ALL", map: "ALL", player: "ALL", side: "ALL", weapon: "Odin", timeBucket: "ALL", buyTier: "ALL" }
    },
    {
      name: "Impossible empty slice (Pistol + Operator)",
      filters: { team: "Apex Horizon", map: "Haven", player: "Kestrel", side: "attack", weapon: "Operator", timeBucket: "45s+", buyTier: "pistol" }
    }
  ];

  for (const slice of curatedSlices) {
    it(`maintains 100% 3-way parity for: ${slice.name}`, () => {
      assertThreeWayConsistency(sampleDataset, slice.filters);
    });
  }

  it("maintains 100% 3-way parity across 60 seeded random multi-dimensional filter combinations", () => {
    const rng = createRng(992026);
    const teams = ["ALL", "Apex Horizon", "Vanguard Pulse"];
    const maps: Array<MapName | "ALL"> = ["ALL", "Ascent", "Bind", "Haven"];
    const players = ["ALL", "Kestrel", "Aegis", "Flick", "Bastion"];
    const sides: Array<Side | "ALL"> = ["ALL", "attack", "defense"];
    const weapons: Array<HeavyWeapon | "ALL"> = ["ALL", "Operator", "Outlaw", "Marshal", "Odin"];
    const buckets: Array<TimeBucket | "ALL"> = ["ALL", "0-20s", "20-45s", "45s+"];
    const tiers: Array<BuyTier | "ALL"> = ["ALL", "full", "semi-buy", "force", "eco", "pistol"];

    const pick = <T,>(arr: T[]): T => arr[Math.floor(rng() * arr.length)];

    for (let i = 0; i < 60; i++) {
      const filters: FilterState = {
        team: pick(teams),
        map: pick(maps),
        player: pick(players),
        side: pick(sides),
        weapon: pick(weapons),
        timeBucket: pick(buckets),
        buyTier: pick(tiers)
      };
      assertThreeWayConsistency(sampleDataset, filters);
    }
  });

  it("maintains 100% 3-way parity on imported GRID snapshot fixture across multiple filter slices", () => {
    const slices: FilterState[] = [
      { ...DEFAULT_FILTERS },
      { ...DEFAULT_FILTERS, map: "Ascent" },
      { ...DEFAULT_FILTERS, map: "Haven", weapon: "Outlaw" },
      { ...DEFAULT_FILTERS, team: "Cobalt Crest", timeBucket: "0-20s" },
      { ...DEFAULT_FILTERS, team: "Cobalt Crest", timeBucket: "20-45s" },
      { ...DEFAULT_FILTERS, buyTier: "eco" }
    ];
    for (const f of slices) {
      assertThreeWayConsistency(gridFixture, f);
    }
  });
});
