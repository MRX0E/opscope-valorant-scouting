import type {
  AnalysisResult,
  AnalysisSummary,
  CoachInsight,
  EconomySummary,
  FilterState,
  ScoutingDataset,
  TimeBucketStats,
  TransferSummary,
  UtilityComboSummary,
  ZoneBreakdownRow
} from "../data/types";
import { analyzeEconomy } from "./economy";
import {
  buildEnrichedHoldPoints,
  buildTimelineStats,
  buildZoneBreakdown,
  countUniqueSniperRounds,
  LOW_SAMPLE_THRESHOLD,
  matchesBaseFilters,
  safePct
} from "./tendency";
import { analyzeTransfers } from "./transfers";
import { analyzeUtilityCombos } from "./utilityCombo";

function confidenceMeta(sampleRounds: number): { lowSample: boolean; confidenceNote: string } {
  const lowSample = sampleRounds < LOW_SAMPLE_THRESHOLD;
  if (sampleRounds === 0) {
    return {
      lowSample: true,
      confidenceNote: "No matching sniper rounds under current filters — widen filters to evaluate."
    };
  }
  if (lowSample) {
    return {
      lowSample: true,
      confidenceNote: `Low Sample (n = ${sampleRounds} < ${LOW_SAMPLE_THRESHOLD}) — Treat as early tendency; verify on VOD.`
    };
  }
  return {
    lowSample: false,
    confidenceNote: `Actionable Sample (n = ${sampleRounds} rounds >= ${LOW_SAMPLE_THRESHOLD}) — High scouting reliability.`
  };
}

function buildInsights(
  filters: FilterState,
  summary: AnalysisSummary,
  zoneRows: ZoneBreakdownRow[],
  timeline: TimeBucketStats[],
  economy: EconomySummary,
  utilityCombo: UtilityComboSummary,
  transfers: TransferSummary
): CoachInsight[] {
  const subject =
    filters.player !== "ALL"
      ? filters.player
      : filters.team !== "ALL"
        ? filters.team
        : "Filtered teams";
  const weaponLabel = filters.weapon !== "ALL" ? filters.weapon : "heavy sniper";
  const sideLabel = filters.side !== "ALL" ? `${filters.side} side` : "both sides";
  const mapLabel = filters.map !== "ALL" ? filters.map : "all maps";

  const totalHolds = summary.totalHolds;
  const sniperRounds = summary.sniperRounds;
  const matchedMatches = summary.filteredMatches;
  const holdConf = confidenceMeta(sniperRounds);

  // 1) Primary Hold Tendency
  const topZone = zoneRows[0];
  let positionInsight: CoachInsight;
  if (!topZone || totalHolds === 0) {
    positionInsight = {
      id: "insight-position",
      category: "position",
      title: "Primary Hold Tendency",
      headline: `No ${weaponLabel} hold events recorded for ${subject} on ${mapLabel} (${sideLabel}).`,
      counterCall: "Reset one or more narrow filters to uncover primary sniper sightlines.",
      metricPrimary: "0.0% (0 / 0 holds)",
      sampleRounds: 0,
      lowSample: true,
      confidenceNote: holdConf.confidenceNote,
      evidence: { matches: matchedMatches, rounds: 0, events: 0 }
    };
  } else {
    const aggTag = topZone.stance === "aggressive" ? "aggressive forward" : topZone.stance === "retake" ? "late retake" : "passive anchor";
    const counterCall =
      topZone.stance === "aggressive"
        ? `Delay dry-peeking ${topZone.zoneLabel} past 0:20, or open with jump-spot / smoke + flash directly onto ${topZone.zoneLabel} to force an early reposition.`
        : `Avoid slow single-contact walks into ${topZone.zoneLabel}; clear the angle with double-utility (flash/recon) or split the opposite site to draw the sniper out.`;
    positionInsight = {
      id: "insight-position",
      category: "position",
      title: "Primary Hold Tendency",
      headline: `${subject} anchors ${topZone.zoneLabel} (${topZone.mapName}) on ${topZone.sharePct}% of filtered holds (${aggTag}, ${topZone.openingPickPct}% opening pick conversion).`,
      counterCall,
      metricPrimary: `${topZone.sharePct}% (${topZone.holds} / ${totalHolds} holds · ${sniperRounds} rds)`,
      sampleRounds: sniperRounds,
      lowSample: holdConf.lowSample,
      confidenceNote: holdConf.confidenceNote,
      evidence: { matches: matchedMatches, rounds: sniperRounds, events: totalHolds }
    };
  }

  // 2) Round Timing Shift (0-20s vs 20s+)
  const early = timeline[0];
  const mid = timeline[1];
  const late = timeline[2];
  const post20Holds = mid.holds + late.holds;
  const post20Passive = mid.passiveHolds + late.passiveHolds + mid.retakeHolds + late.retakeHolds;
  const post20PassivePct = safePct(post20Passive, post20Holds);

  let timingInsight: CoachInsight;
  if (totalHolds === 0) {
    timingInsight = {
      id: "insight-timing",
      category: "timing",
      title: "Round Timing Shift (0-20s vs 20s+)",
      headline: `No timed hold intervals available under current filters.`,
      counterCall: "Broaden time window or weapon filters to inspect early-vs-late pacing shifts.",
      metricPrimary: "0 / 0 holds",
      sampleRounds: 0,
      lowSample: true,
      confidenceNote: holdConf.confidenceNote,
      evidence: { matches: matchedMatches, rounds: 0, events: 0 }
    };
  } else if (filters.timeBucket !== "ALL") {
    const activeBucket = timeline.find((t) => t.bucket === filters.timeBucket) ?? early;
    const dominantStance =
      activeBucket.aggressiveHolds >= activeBucket.passiveHolds ? "aggressive" : "passive";
    const dominantPct =
      dominantStance === "aggressive" ? activeBucket.aggressivePct : activeBucket.passivePct;
    timingInsight = {
      id: "insight-timing",
      category: "timing",
      title: `Timing Window Focus (${filters.timeBucket})`,
      headline: `Inside ${filters.timeBucket}, ${subject} plays ${dominantPct}% ${dominantStance} (${activeBucket.topZoneLabel} leads with ${activeBucket.topZoneHolds}/${activeBucket.holds} holds).`,
      counterCall:
        filters.timeBucket === "0-20s"
          ? `Respect the opening ${filters.timeBucket} line at ${activeBucket.topZoneLabel}; wait until 0:22 or trade with anti-Op utility before committing execs.`
          : `During ${filters.timeBucket}, expect ${subject} to hold deep at ${activeBucket.topZoneLabel} — fast mid-round splits deny time to re-establish crossfires.`,
      metricPrimary: `${dominantPct}% ${dominantStance} (${activeBucket.holds} / ${totalHolds} holds)`,
      sampleRounds: sniperRounds,
      lowSample: holdConf.lowSample,
      confidenceNote: holdConf.confidenceNote,
      evidence: { matches: matchedMatches, rounds: sniperRounds, events: totalHolds }
    };
  } else {
    const shiftDelta = Number((early.aggressivePct - safePct(mid.aggressiveHolds + late.aggressiveHolds, post20Holds)).toFixed(1));
    timingInsight = {
      id: "insight-timing",
      category: "timing",
      title: "Round Timing Shift (0-20s vs 20s+)",
      headline:
        post20Holds > 0
          ? `${subject} plays ${early.aggressivePct}% aggressive in 0-20s (${early.topZoneLabel}), then shifts to ${post20PassivePct}% passive/retake after 20s (${mid.topZoneLabel}).`
          : `${early.aggressivePct}% of ${subject}'s holds occur aggressively inside 0-20s (${early.topZoneLabel}).`,
      counterCall:
        shiftDelta >= 25
          ? `Default passively until 0:22 to nullify the ${early.topZoneLabel} opening duel, then hit with coordinated exec utility once the sniper falls back to ${mid.topZoneLabel}.`
          : `Maintain jump-spot discipline throughout mid-round; ${subject} keeps forward pressure even beyond 20s.`,
      metricPrimary: `0-20s: ${early.aggressivePct}% aggro -> 20s+: ${post20PassivePct}% passive (${totalHolds} holds)`,
      sampleRounds: sniperRounds,
      lowSample: holdConf.lowSample,
      confidenceNote: holdConf.confidenceNote,
      evidence: { matches: matchedMatches, rounds: sniperRounds, events: totalHolds }
    };
  }

  // 3) Economy & First-Op Round Trigger
  const econSampleRounds = economy.uniqueBuyRounds;
  const econConf = confidenceMeta(econSampleRounds);
  let economyInsight: CoachInsight;
  if (economy.totalBuyEvents === 0) {
    economyInsight = {
      id: "insight-economy",
      category: "economy",
      title: "Economy & First-Op Round Trigger",
      headline: `No ${weaponLabel} purchases matched the current economy/filter slice.`,
      counterCall: "Switch Buy Tier to All or widen Weapon selection to inspect full economy triggers.",
      metricPrimary: "0 sniper buys",
      sampleRounds: 0,
      lowSample: true,
      confidenceNote: econConf.confidenceNote,
      evidence: { matches: matchedMatches, rounds: 0, events: 0 }
    };
  } else {
    const firstWarning =
      economy.firstSniperRoundMin !== null
        ? `Earliest R${economy.firstSniperRoundMin} (avg R${economy.firstSniperRoundAvg})`
        : "N/A";
    const highForceAlert = economy.forceSemiSniperRatePct >= 35;
    economyInsight = {
      id: "insight-economy",
      category: "economy",
      title: "Economy & First-Op Round Trigger",
      headline: `First-Op warning hits as early as Round ${economy.firstSniperRoundMin ?? "?"} (avg R${economy.firstSniperRoundAvg ?? "?"}); ${economy.forceSemiSniperRatePct}% of sniper buys occur on force/semi rounds (${economy.forceSemiSniperRounds}/${economy.forceSemiBuyRounds}), with ${economy.sniperSurvivalRatePct}% save/survival rate.`,
      counterCall: highForceAlert
        ? `Call an explicit Hero-Sniper warning after every rifle-round win — expect Outlaw/Operator force-buys at Round ${economy.firstSniperRoundMin ?? 2}+ and deny free dry-peeks.`
        : `Track enemy economy from Round ${economy.firstSniperRoundMin ?? 3}; hunt the surviving sniper on post-plant exits to break their ${economy.sniperSurvivalRatePct}% save economy.`,
      metricPrimary: `${firstWarning} · ${economy.forceSemiSniperRatePct}% force/semi (${economy.uniqueBuyRounds} buy rds)`,
      sampleRounds: econSampleRounds,
      lowSample: econConf.lowSample,
      confidenceNote: econConf.confidenceNote,
      evidence: {
        matches: matchedMatches,
        rounds: econSampleRounds,
        events: economy.totalBuyEvents
      }
    };
  }

  // 4) Pre-Peek Utility Tell (<= 4s prior cast)
  let utilityInsight: CoachInsight;
  if (totalHolds === 0) {
    utilityInsight = {
      id: "insight-utility",
      category: "utility_combo",
      title: "Pre-Peek Setup Utility Tell",
      headline: `No holds available to evaluate 4-second pre-peek setup utility correlations.`,
      counterCall: "Widen filters to inspect initiator/controller setup cues preceding sniper peeks.",
      metricPrimary: "0.0% (0 / 0 holds)",
      sampleRounds: 0,
      lowSample: true,
      confidenceNote: holdConf.confidenceNote,
      evidence: { matches: matchedMatches, rounds: 0, events: 0 }
    };
  } else if (!utilityCombo.topCombo) {
    utilityInsight = {
      id: "insight-utility",
      category: "utility_combo",
      title: "Pre-Peek Setup Utility Tell",
      headline: `Solo-peek profile: 0 / ${totalHolds} holds had teammate utility cast within 4.0s prior.`,
      counterCall: `Expect dry, un-telegraphed sniper peeks without preceding initiator audio cues — default jump-spot every main choke.`,
      metricPrimary: `0.0% (0 / ${totalHolds} holds)`,
      sampleRounds: sniperRounds,
      lowSample: holdConf.lowSample,
      confidenceNote: holdConf.confidenceNote,
      evidence: { matches: matchedMatches, rounds: sniperRounds, events: totalHolds }
    };
  } else {
    const top = utilityCombo.topCombo;
    utilityInsight = {
      id: "insight-utility",
      category: "utility_combo",
      title: "Pre-Peek Setup Utility Tell",
      headline: `${utilityCombo.setupUtilityRatePct}% of holds are preceded by <=4s setup utility (avg -${utilityCombo.avgLeadTimeSec}s); top tell: ${top.casterName} (${top.casterRole}) casts ${top.utilityType.toUpperCase()} from ${top.utilityZoneLabel} before ${top.sniperZoneLabel} peeks (${top.count}x).`,
      counterCall: `Treat ${top.casterName}'s ${top.utilityType} audio/visual cue near ${top.utilityZoneLabel} as an immediate "Sniper Active at ${top.sniperZoneLabel}" callout — smoke the choke or counter-flash instead of dry-swinging.`,
      metricPrimary: `${utilityCombo.setupUtilityRatePct}% (${utilityCombo.holdsWithSetupUtility} / ${utilityCombo.evaluatedHolds} holds)`,
      sampleRounds: sniperRounds,
      lowSample: holdConf.lowSample,
      confidenceNote: holdConf.confidenceNote,
      evidence: {
        matches: matchedMatches,
        rounds: sniperRounds,
        events: utilityCombo.evaluatedHolds
      }
    };
  }

  // 5) Weapon Relay / Drop Pattern
  const relayRatePct = safePct(transfers.uniqueTransferRounds, sniperRounds);
  let transferInsight: CoachInsight;
  if (sniperRounds === 0 && transfers.totalTransfers === 0) {
    transferInsight = {
      id: "insight-transfer",
      category: "transfer",
      title: "Weapon Relay / Drop Pattern",
      headline: `No sniper rounds or weapon relay events matched the active filters.`,
      counterCall: "Clear narrow filters to inspect buyer-to-AWPer drop networks.",
      metricPrimary: "0 relays",
      sampleRounds: 0,
      lowSample: true,
      confidenceNote: holdConf.confidenceNote,
      evidence: { matches: matchedMatches, rounds: 0, events: 0 }
    };
  } else if (!transfers.topEdge) {
    transferInsight = {
      id: "insight-transfer",
      category: "transfer",
      title: "Weapon Relay / Drop Pattern",
      headline: `Self-funded sniper economy: 0 weapon drop relays detected across ${sniperRounds} sniper rounds.`,
      counterCall: `Focus economy pressure directly on the primary AWPer's credit bank rather than expecting Sentinel drop funding.`,
      metricPrimary: `0 relays (0.0% of ${sniperRounds} sniper rds)`,
      sampleRounds: sniperRounds,
      lowSample: holdConf.lowSample,
      confidenceNote: holdConf.confidenceNote,
      evidence: { matches: matchedMatches, rounds: sniperRounds, events: 0 }
    };
  } else {
    const edge = transfers.topEdge;
    transferInsight = {
      id: "insight-transfer",
      category: "transfer",
      title: "Weapon Relay / Drop Pattern",
      headline: `${edge.fromPlayer} (${edge.fromRole}) funds and drops ${edge.weapon} to ${edge.toPlayer} ${edge.count}x (${transfers.forceSemiTransfers}/${transfers.totalTransfers} relays on force/semi rounds; ${relayRatePct}% of sniper rounds).`,
      counterCall: `Never assume ${edge.toPlayer} cannot afford a sniper when broke — check ${edge.fromPlayer}'s bank at buy phase start and anticipate Hero-${edge.weapon} drops on ${edge.topMap}.`,
      metricPrimary: `${edge.fromPlayer} -> ${edge.toPlayer} (${edge.count}x · ${transfers.totalTransfers} total relays)`,
      sampleRounds: sniperRounds > 0 ? sniperRounds : transfers.uniqueTransferRounds,
      lowSample: (sniperRounds > 0 ? sniperRounds : transfers.uniqueTransferRounds) < LOW_SAMPLE_THRESHOLD,
      confidenceNote: confidenceMeta(sniperRounds > 0 ? sniperRounds : transfers.uniqueTransferRounds).confidenceNote,
      evidence: {
        matches: matchedMatches,
        rounds: sniperRounds > 0 ? sniperRounds : transfers.uniqueTransferRounds,
        events: transfers.totalTransfers
      }
    };
  }

  return [
    positionInsight,
    timingInsight,
    economyInsight,
    utilityInsight,
    transferInsight
  ];
}

/**
 * Top-level pure analysis pipeline. Guarantees 3-way numeric consistency across
 * `mapPoints.length`, `sum(zoneRows.holds)`, `sum(timeline.holds)`, and insight denominators.
 */
export function runScoutingAnalysis(
  dataset: ScoutingDataset,
  filters: FilterState
): AnalysisResult {
  const mapPoints = buildEnrichedHoldPoints(dataset, filters);
  const zoneRows = buildZoneBreakdown(mapPoints);
  const timeline = buildTimelineStats(mapPoints);
  const economy = analyzeEconomy(dataset, filters, mapPoints);
  const utilityCombo = analyzeUtilityCombos(mapPoints);
  const transfers = analyzeTransfers(dataset, filters);

  // Match & round provenance counts
  const matchingMatches = dataset.matches.filter((m) => {
    if (filters.map !== "ALL" && m.mapName !== filters.map) return false;
    if (filters.team !== "ALL" && !m.teams.includes(filters.team)) return false;
    return true;
  });

  const filteredBaseEvents = dataset.events.filter((ev) => matchesBaseFilters(ev, filters));
  const packRounds = dataset.matches.reduce((sum, m) => sum + m.totalRounds, 0);
  const filteredTotalRounds = matchingMatches.reduce((sum, m) => sum + m.totalRounds, 0);
  const sniperRounds = countUniqueSniperRounds(mapPoints);
  const totalHolds = mapPoints.length;

  const openingPicks = mapPoints.filter((p) => p.hadOpeningPick).length;
  const aggressiveHolds = mapPoints.filter((p) => p.holdEvent.stance === "aggressive").length;

  const summary: AnalysisSummary = {
    packMatches: dataset.matches.length,
    packRounds,
    packEvents: dataset.events.length,
    filteredMatches: matchingMatches.length,
    filteredTotalRounds,
    sniperRounds,
    totalHolds,
    totalFilteredEvents: filteredBaseEvents.length,
    openingPickRatePct: safePct(openingPicks, totalHolds),
    aggressiveRatePct: safePct(aggressiveHolds, totalHolds)
  };

  const insights = buildInsights(
    filters,
    summary,
    zoneRows,
    timeline,
    economy,
    utilityCombo,
    transfers
  );

  return {
    filters: { ...filters },
    summary,
    mapPoints,
    zoneRows,
    timeline,
    economy,
    utilityCombo,
    transfers,
    insights
  };
}

/**
 * Exports a clean, coach-ready pre-match scouting Markdown brief from the exact live analysis result.
 */
export function exportCoachBriefMarkdown(
  result: AnalysisResult,
  dataset: ScoutingDataset
): string {
  const f = result.filters;
  const s = result.summary;
  const provenance =
    dataset.source === "grid"
      ? "IMPORTED GRID SNAPSHOT (Normalized locally)"
      : "FICTIONAL SAMPLE DATA (Deterministic Seed Pack)";

  const lines: string[] = [
    `# OpScope Pre-Match Sniper & Utility Scouting Brief`,
    ``,
    `- **Data Source:** ${provenance} — ${dataset.datasetName}`,
    `- **Active Filters:** Team=\`${f.team}\` | Map=\`${f.map}\` | Player=\`${f.player}\` | Side=\`${f.side}\` | Weapon=\`${f.weapon}\` | Time=\`${f.timeBucket}\` | Buy Tier=\`${f.buyTier}\``,
    `- **Evidence Scope:** ${s.filteredMatches} matches | ${s.sniperRounds} sniper rounds across ${s.filteredTotalRounds} filtered rounds | **${s.totalHolds} plotted sniper holds**`,
    `- **Headline Metrics:** Aggressive Hold Share: **${s.aggressiveRatePct}%** | Opening Pick Conversion: **${s.openingPickRatePct}%** | Pre-Peek Setup Utility Rate: **${result.utilityCombo.setupUtilityRatePct}%**`,
    ``,
    `---`,
    ``,
    `## Actionable Coach Insights & Counter-Calls`,
    ``
  ];

  for (const ins of result.insights) {
    const badge = ins.lowSample ? `LOW SAMPLE (n=${ins.sampleRounds} < ${LOW_SAMPLE_THRESHOLD})` : `HIGH CONFIDENCE (n=${ins.sampleRounds})`;
    lines.push(`### ${ins.title} — \`${ins.metricPrimary}\``);
    lines.push(`- **Read:** ${ins.headline}`);
    lines.push(`- **Counter-Call:** ${ins.counterCall}`);
    lines.push(`- **Confidence:** ${badge} — ${ins.confidenceNote}`);
    lines.push(``);
  }

  lines.push(`---`, ``, `## Round Timing Breakdown`, ``);
  lines.push(`| Time Window | Holds | Share % | Aggressive % | Passive % | Opening Pick % | Top Zone |`);
  lines.push(`| :--- | ---: | ---: | ---: | ---: | ---: | :--- |`);
  for (const b of result.timeline) {
    lines.push(
      `| ${b.bucket} | ${b.holds} | ${b.sharePct}% | ${b.aggressivePct}% | ${b.passivePct}% | ${b.openingPickPct}% | ${b.topZoneLabel} (${b.topZoneHolds}) |`
    );
  }

  lines.push(``, `## Zone Breakdown (Total Holds = ${s.totalHolds})`, ``);
  lines.push(`| Map | Zone | Stance | Holds | Share % | Avg Time (s) | Opening Pick % | Pre-Peek Utility % |`);
  lines.push(`| :--- | :--- | :--- | ---: | ---: | ---: | ---: | ---: |`);
  for (const z of result.zoneRows) {
    lines.push(
      `| ${z.mapName} | ${z.zoneLabel} | ${z.stance} | ${z.holds} | ${z.sharePct}% | ${z.avgTimeSec}s | ${z.openingPickPct}% | ${z.prePeekUtilityPct}% |`
    );
  }

  lines.push(
    ``,
    `---`,
    ``,
    `> *Generated by OpScope (Category 1 — Cloud9 x JetBrains Hackathon 2026). Schematic tactical layout — not to scale; zero Riot Games art assets used.*`
  );

  return `${lines.join("\n")}\n`;
}
