import { describe, expect, it } from "vitest";
import { generateSampleDataset, SAMPLE_SEED } from "../scripts/generate-sample-data";
import { exportCoachBriefMarkdown, runScoutingAnalysis } from "../src/analysis/insights";
import { DEFAULT_FILTERS, LOW_SAMPLE_THRESHOLD } from "../src/analysis/tendency";
import type { FilterState, ScoutingDataset, ScoutingEvent } from "../src/data/types";

const sampleDataset = generateSampleDataset(SAMPLE_SEED);

function makeSyntheticRoundDataset(roundCount: number): ScoutingDataset {
  const events: ScoutingEvent[] = [];
  for (let r = 1; r <= roundCount; r++) {
    events.push({
      eventId: `SYN-BUY-${r}`,
      matchId: "SYN-M1",
      seriesLabel: "SYN-01",
      mapName: "Ascent",
      roundNumber: r,
      roundTimeSec: 0,
      teamName: "Test Squad",
      opponentName: "Rival Squad",
      playerName: "SniperOne",
      role: "Duelist",
      agentLabel: "Jett",
      side: "defense",
      buyTier: "full",
      teamLoadoutValue: 22000,
      eventType: "weapon_buy",
      weapon: "Operator",
      zoneId: "CT_LINK_RETAKE",
      zoneLabel: "CT Link / Spawn",
      stance: "retake",
      source: "sample"
    });
    events.push({
      eventId: `SYN-HOLD-${r}`,
      matchId: "SYN-M1",
      seriesLabel: "SYN-01",
      mapName: "Ascent",
      roundNumber: r,
      roundTimeSec: 10.0,
      teamName: "Test Squad",
      opponentName: "Rival Squad",
      playerName: "SniperOne",
      role: "Duelist",
      agentLabel: "Jett",
      side: "defense",
      buyTier: "full",
      teamLoadoutValue: 22000,
      eventType: "sniper_hold",
      weapon: "Operator",
      position: { x: 0.79, y: 0.52 },
      targetPosition: { x: 0.79, y: 0.72 },
      zoneId: "A_MAIN_CHOKE",
      zoneLabel: "A Main Choke",
      stance: "aggressive",
      source: "sample"
    });
  }

  return {
    schemaVersion: "1.0",
    datasetName: `Synthetic ${roundCount}r`,
    source: "sample",
    generatedAt: "2026-12-18T00:00:00.000Z",
    disclaimer: "Unit test synthetic dataset",
    matches: [
      {
        matchId: "SYN-M1",
        seriesLabel: "SYN-01",
        mapName: "Ascent",
        totalRounds: Math.max(1, roundCount),
        teams: ["Test Squad", "Rival Squad"],
        finalScore: "13-7",
        playedDate: "2026-12-18"
      }
    ],
    events
  };
}

describe("OpScope deterministic sample dataset & core analysis engine", () => {
  it("generates an exact 9-match / 204-round / >=650-event deterministic pack", () => {
    const again = generateSampleDataset(SAMPLE_SEED);
    expect(sampleDataset.matches.length).toBe(9);
    const totalRounds = sampleDataset.matches.reduce((s, m) => s + m.totalRounds, 0);
    expect(totalRounds).toBe(204);
    expect(sampleDataset.events.length).toBeGreaterThanOrEqual(650);
    expect(again.events).toEqual(sampleDataset.events);
  });

  it("captures Storyline 1: Apex Horizon Kestrel early 0-20s A Main Choke Op tendency (~78.1%)", () => {
    const filters: FilterState = {
      team: "Apex Horizon",
      map: "Ascent",
      player: "Kestrel",
      side: "defense",
      weapon: "Operator",
      timeBucket: "0-20s",
      buyTier: "ALL"
    };
    const res = runScoutingAnalysis(sampleDataset, filters);

    expect(res.summary.sniperRounds).toBe(32);
    expect(res.summary.totalHolds).toBe(32);
    expect(res.zoneRows[0].zoneId).toBe("A_MAIN_CHOKE");
    expect(res.zoneRows[0].holds).toBe(25);
    expect(res.zoneRows[0].sharePct).toBeCloseTo(78.1, 1);

    // High confidence because n = 32 >= 20
    const posInsight = res.insights.find((i) => i.category === "position")!;
    expect(posInsight.lowSample).toBe(false);
    expect(posInsight.sampleRounds).toBe(32);

    // Pre-peek teammate setup utility by Vane (Recon) should exceed 70%
    expect(res.utilityCombo.evaluatedHolds).toBe(32);
    expect(res.utilityCombo.setupUtilityRatePct).toBeGreaterThanOrEqual(70);
    expect(res.utilityCombo.topCombo?.casterName).toBe("Vane");
    expect(res.utilityCombo.topCombo?.utilityType).toBe("recon");
  });

  it("detects dramatic 0-20s aggressive -> 20s+ passive stance shift on Ascent Defense", () => {
    const res = runScoutingAnalysis(sampleDataset, {
      team: "Apex Horizon",
      map: "Ascent",
      player: "Kestrel",
      side: "defense",
      weapon: "Operator",
      timeBucket: "ALL",
      buyTier: "ALL"
    });

    const early = res.timeline.find((t) => t.bucket === "0-20s")!;
    const mid = res.timeline.find((t) => t.bucket === "20-45s")!;
    expect(early.aggressivePct).toBeGreaterThan(85);
    expect(mid.passivePct).toBeGreaterThan(85);
    expect(mid.topZoneLabel).toBe("A Rafters / Heaven");
  });

  it("captures Storyline 2: Vanguard Pulse force/semi hero-sniper buys & Bastion -> Flick relay", () => {
    const res = runScoutingAnalysis(sampleDataset, {
      team: "Vanguard Pulse",
      map: "ALL",
      player: "ALL",
      side: "ALL",
      weapon: "ALL",
      timeBucket: "ALL",
      buyTier: "ALL"
    });

    // Vanguard Pulse relies heavily on force/semi hero-sniper buys (>40% of all sniper buys, vs Apex Horizon's disciplined full-buy profile)
    const apexRes = runScoutingAnalysis(sampleDataset, {
      ...DEFAULT_FILTERS,
      team: "Apex Horizon"
    });
    expect(res.economy.forceSemiSniperRatePct).toBeGreaterThan(40);
    expect(res.economy.forceSemiSniperRatePct).toBeGreaterThan(
      apexRes.economy.forceSemiSniperRatePct + 15
    );
    expect(res.transfers.totalTransfers).toBeGreaterThanOrEqual(15);
    expect(res.transfers.topEdge?.fromPlayer).toBe("Bastion");
    expect(res.transfers.topEdge?.toPlayer).toBe("Flick");
    expect(res.transfers.forceSemiTransfers).toBeGreaterThanOrEqual(8);
  });

  it("preserves teammate pre-peek utility links when filtering by sniper player only", () => {
    const res = runScoutingAnalysis(sampleDataset, {
      team: "Apex Horizon",
      map: "Ascent",
      player: "Kestrel",
      side: "defense",
      weapon: "Operator",
      timeBucket: "0-20s",
      buyTier: "ALL"
    });

    expect(res.utilityCombo.teammateUtilityHolds).toBeGreaterThan(15);
    expect(res.utilityCombo.teammateUtilityRatePct).toBeGreaterThan(60);
  });

  it("enforces strict <= 4.0s pre-peek utility timing boundary (excludes 4.1s prior and post-peek casts)", () => {
    const ds = makeSyntheticRoundDataset(3);
    // R1: cast 2.0s before hold -> SHOULD MATCH
    ds.events.push({
      eventId: "U-MATCH",
      matchId: "SYN-M1",
      seriesLabel: "SYN-01",
      mapName: "Ascent",
      roundNumber: 1,
      roundTimeSec: 8.0,
      teamName: "Test Squad",
      opponentName: "Rival Squad",
      playerName: "SupportA",
      role: "Initiator",
      agentLabel: "Sova",
      side: "defense",
      buyTier: "full",
      teamLoadoutValue: 22000,
      eventType: "setup_utility_cast",
      utilityType: "recon",
      position: { x: 0.63, y: 0.36 },
      zoneId: "A_TREE_GARDEN",
      zoneLabel: "A Tree / Catwalk",
      stance: "passive",
      source: "sample"
    });
    // R2: cast 4.1s before hold -> MUST NOT MATCH
    ds.events.push({
      eventId: "U-TOO-EARLY",
      matchId: "SYN-M1",
      seriesLabel: "SYN-01",
      mapName: "Ascent",
      roundNumber: 2,
      roundTimeSec: 5.9,
      teamName: "Test Squad",
      opponentName: "Rival Squad",
      playerName: "SupportA",
      role: "Initiator",
      agentLabel: "Sova",
      side: "defense",
      buyTier: "full",
      teamLoadoutValue: 22000,
      eventType: "setup_utility_cast",
      utilityType: "recon",
      position: { x: 0.63, y: 0.36 },
      zoneId: "A_TREE_GARDEN",
      zoneLabel: "A Tree / Catwalk",
      stance: "passive",
      source: "sample"
    });
    // R3: cast 0.5s AFTER hold -> MUST NOT MATCH
    ds.events.push({
      eventId: "U-AFTER",
      matchId: "SYN-M1",
      seriesLabel: "SYN-01",
      mapName: "Ascent",
      roundNumber: 3,
      roundTimeSec: 10.5,
      teamName: "Test Squad",
      opponentName: "Rival Squad",
      playerName: "SupportA",
      role: "Initiator",
      agentLabel: "Sova",
      side: "defense",
      buyTier: "full",
      teamLoadoutValue: 22000,
      eventType: "setup_utility_cast",
      utilityType: "flash",
      position: { x: 0.63, y: 0.36 },
      zoneId: "A_TREE_GARDEN",
      zoneLabel: "A Tree / Catwalk",
      stance: "passive",
      source: "sample"
    });

    const res = runScoutingAnalysis(ds, DEFAULT_FILTERS);
    expect(res.utilityCombo.evaluatedHolds).toBe(3);
    expect(res.utilityCombo.holdsWithSetupUtility).toBe(1);
    expect(res.utilityCombo.avgLeadTimeSec).toBe(2.0);
  });

  it("enforces exact n < 20 low-sample boundary degradation (n=19 true, n=20 false)", () => {
    expect(LOW_SAMPLE_THRESHOLD).toBe(20);

    const res19 = runScoutingAnalysis(makeSyntheticRoundDataset(19), DEFAULT_FILTERS);
    for (const ins of res19.insights) {
      expect(ins.sampleRounds).toBe(19);
      expect(ins.lowSample).toBe(true);
      expect(ins.confidenceNote).toContain("Low Sample");
    }

    const res20 = runScoutingAnalysis(makeSyntheticRoundDataset(20), DEFAULT_FILTERS);
    for (const ins of res20.insights) {
      expect(ins.sampleRounds).toBe(20);
      expect(ins.lowSample).toBe(false);
    }
  });

  it("triggers lowSample=true on narrow sample pack slices (Bind Attack Operator)", () => {
    const res = runScoutingAnalysis(sampleDataset, {
      team: "Apex Horizon",
      map: "Bind",
      player: "ALL",
      side: "attack",
      weapon: "Operator",
      timeBucket: "ALL",
      buyTier: "ALL"
    });

    expect(res.summary.sniperRounds).toBeGreaterThan(0);
    expect(res.summary.sniperRounds).toBeLessThan(20);
    for (const ins of res.insights) {
      expect(ins.lowSample).toBe(true);
    }
  });

  it("handles empty filter results safely without NaN, Infinity, or exceptions", () => {
    const res = runScoutingAnalysis(sampleDataset, {
      team: "Apex Horizon",
      map: "Ascent",
      player: "Kestrel",
      side: "defense",
      weapon: "Operator",
      timeBucket: "ALL",
      buyTier: "pistol"
    });

    expect(res.summary.totalHolds).toBe(0);
    expect(res.summary.sniperRounds).toBe(0);
    expect(res.summary.openingPickRatePct).toBe(0);
    expect(res.zoneRows).toHaveLength(0);
    expect(res.insights).toHaveLength(5);
    for (const ins of res.insights) {
      expect(ins.lowSample).toBe(true);
      expect(ins.sampleRounds).toBe(0);
      expect(ins.headline).not.toContain("NaN");
      expect(ins.metricPrimary).not.toContain("NaN");
    }
  });

  it("credits recipient economy buys when filtering by transfer recipient (Flick)", () => {
    const res = runScoutingAnalysis(sampleDataset, {
      team: "Vanguard Pulse",
      map: "ALL",
      player: "Flick",
      side: "ALL",
      weapon: "ALL",
      timeBucket: "ALL",
      buyTier: "force"
    });

    expect(res.economy.totalBuyEvents).toBeGreaterThan(0);
    expect(res.transfers.totalTransfers).toBeGreaterThan(0);
  });

  it("exports a complete Markdown coach brief matching active filters and totals", () => {
    const res = runScoutingAnalysis(sampleDataset, {
      team: "Apex Horizon",
      map: "Ascent",
      player: "ALL",
      side: "defense",
      weapon: "Operator",
      timeBucket: "0-20s",
      buyTier: "ALL"
    });
    const md = exportCoachBriefMarkdown(res, sampleDataset);

    expect(md).toContain("# OpScope Pre-Match Sniper & Utility Scouting Brief");
    expect(md).toContain("FICTIONAL SAMPLE DATA");
    expect(md).toContain("A Main Choke");
    expect(md).toContain(`Total Holds = ${res.summary.totalHolds}`);
    expect(md).toContain("**Counter-Call:**");
    expect(md).toContain("zero Riot Games art assets used");
  });
});
