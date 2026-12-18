import type {
  EnrichedHoldPoint,
  FilterState,
  LinkedSetupUtility,
  ScoutingDataset,
  ScoutingEvent,
  TimeBucket,
  TimeBucketStats,
  ZoneBreakdownRow
} from "../data/types";

export const LOW_SAMPLE_THRESHOLD = 20;
export const PRE_PEEK_UTILITY_WINDOW_SEC = 4.0;
export const TIME_BUCKETS: TimeBucket[] = ["0-20s", "20-45s", "45s+"];

export const DEFAULT_FILTERS: FilterState = {
  team: "ALL",
  map: "ALL",
  player: "ALL",
  side: "ALL",
  weapon: "ALL",
  timeBucket: "ALL",
  buyTier: "ALL"
};

export function classifyTimeBucket(roundTimeSec: number): TimeBucket {
  if (roundTimeSec < 20) return "0-20s";
  if (roundTimeSec < 45) return "20-45s";
  return "45s+";
}

export function safePct(numerator: number, denominator: number, decimals = 1): number {
  if (denominator <= 0 || !Number.isFinite(numerator) || !Number.isFinite(denominator)) {
    return 0;
  }
  const factor = Math.pow(10, decimals);
  return Math.round((numerator / denominator) * 100 * factor) / factor;
}

export function roundKey(ev: Pick<ScoutingEvent, "matchId" | "roundNumber" | "teamName">): string {
  return `${ev.matchId}::${ev.roundNumber}::${ev.teamName}`;
}

export function matchRoundKey(ev: Pick<ScoutingEvent, "matchId" | "roundNumber">): string {
  return `${ev.matchId}::${ev.roundNumber}`;
}

export function matchesBaseFilters(ev: ScoutingEvent, filters: FilterState): boolean {
  if (filters.team !== "ALL" && ev.teamName !== filters.team) return false;
  if (filters.map !== "ALL" && ev.mapName !== filters.map) return false;
  if (filters.side !== "ALL" && ev.side !== filters.side) return false;
  if (filters.buyTier !== "ALL" && ev.buyTier !== filters.buyTier) return false;
  return true;
}

export function matchesHoldFilters(ev: ScoutingEvent, filters: FilterState): boolean {
  if (ev.eventType !== "sniper_hold") return false;
  if (!matchesBaseFilters(ev, filters)) return false;
  if (filters.player !== "ALL" && ev.playerName !== filters.player) return false;
  if (filters.weapon !== "ALL" && ev.weapon !== filters.weapon) return false;
  if (filters.timeBucket !== "ALL" && classifyTimeBucket(ev.roundTimeSec) !== filters.timeBucket) {
    return false;
  }
  return true;
}

/**
 * Single source of truth for map points, zone aggregation, timeline distribution,
 * and pre-peek utility enrichment. Every downstream panel consumes this exact array.
 */
export function buildEnrichedHoldPoints(
  dataset: ScoutingDataset,
  filters: FilterState
): EnrichedHoldPoint[] {
  const holdEvents = dataset.events.filter((ev) => matchesHoldFilters(ev, filters));
  if (holdEvents.length === 0) return [];

  // Index outcome events & setup utility events by (matchId, roundNumber, teamName)
  const picksByRound = new Map<string, ScoutingEvent[]>();
  const deathsByRound = new Map<string, ScoutingEvent[]>();
  const utilsByRound = new Map<string, ScoutingEvent[]>();

  for (const ev of dataset.events) {
    if (ev.eventType === "opening_pick") {
      const k = roundKey(ev);
      const list = picksByRound.get(k);
      if (list) list.push(ev);
      else picksByRound.set(k, [ev]);
    } else if (ev.eventType === "sniper_death") {
      const k = roundKey(ev);
      const list = deathsByRound.get(k);
      if (list) list.push(ev);
      else deathsByRound.set(k, [ev]);
    } else if (ev.eventType === "setup_utility_cast") {
      const k = roundKey(ev);
      const list = utilsByRound.get(k);
      if (list) list.push(ev);
      else utilsByRound.set(k, [ev]);
    }
  }

  return holdEvents.map((hold) => {
    const k = roundKey(hold);
    const roundPicks = picksByRound.get(k) ?? [];
    const roundDeaths = deathsByRound.get(k) ?? [];
    const roundUtils = utilsByRound.get(k) ?? [];

    const hadOpeningPick = roundPicks.some(
      (p) =>
        p.playerName === hold.playerName &&
        p.zoneId === hold.zoneId &&
        p.roundTimeSec >= hold.roundTimeSec - 1.0 &&
        p.roundTimeSec <= hold.roundTimeSec + 6.0
    );

    const hadSniperDeath = roundDeaths.some(
      (d) =>
        d.playerName === hold.playerName &&
        d.zoneId === hold.zoneId &&
        d.roundTimeSec >= hold.roundTimeSec - 1.0 &&
        d.roundTimeSec <= hold.roundTimeSec + 6.0
    );

    // Match teammate (or self) setup utility cast within [holdTime - 4s, holdTime]
    const linkedUtilities: LinkedSetupUtility[] = [];
    for (const u of roundUtils) {
      const lead = Number((hold.roundTimeSec - u.roundTimeSec).toFixed(2));
      if (lead >= 0 && lead <= PRE_PEEK_UTILITY_WINDOW_SEC) {
        linkedUtilities.push({
          utilityEvent: u,
          leadTimeSec: lead,
          isTeammate: u.playerName !== hold.playerName
        });
      }
    }
    linkedUtilities.sort((a, b) => a.leadTimeSec - b.leadTimeSec);

    return {
      holdEvent: hold,
      timeBucket: classifyTimeBucket(hold.roundTimeSec),
      hadOpeningPick,
      hadSniperDeath,
      linkedUtilities
    };
  });
}

export function countUniqueSniperRounds(points: EnrichedHoldPoint[]): number {
  const keys = new Set<string>();
  for (const pt of points) {
    keys.add(roundKey(pt.holdEvent));
  }
  return keys.size;
}

export function buildZoneBreakdown(points: EnrichedHoldPoint[]): ZoneBreakdownRow[] {
  const totalHolds = points.length;
  if (totalHolds === 0) return [];
  const totalSniperRounds = countUniqueSniperRounds(points);

  const grouped = new Map<
    string,
    {
      mapName: ScoutingEvent["mapName"];
      zoneId: string;
      zoneLabel: string;
      stance: ScoutingEvent["stance"];
      holds: number;
      rounds: Set<string>;
      timeSum: number;
      openingPicks: number;
      prePeekUtilityHolds: number;
    }
  >();

  for (const pt of points) {
    const h = pt.holdEvent;
    const key = `${h.mapName}::${h.zoneId}`;
    let entry = grouped.get(key);
    if (!entry) {
      entry = {
        mapName: h.mapName,
        zoneId: h.zoneId,
        zoneLabel: h.zoneLabel,
        stance: h.stance,
        holds: 0,
        rounds: new Set<string>(),
        timeSum: 0,
        openingPicks: 0,
        prePeekUtilityHolds: 0
      };
      grouped.set(key, entry);
    }
    entry.holds += 1;
    entry.rounds.add(roundKey(h));
    entry.timeSum += h.roundTimeSec;
    if (pt.hadOpeningPick) entry.openingPicks += 1;
    if (pt.linkedUtilities.length > 0) entry.prePeekUtilityHolds += 1;
  }

  return Array.from(grouped.values())
    .map((g) => ({
      mapName: g.mapName,
      zoneId: g.zoneId,
      zoneLabel: g.zoneLabel,
      stance: g.stance,
      holds: g.holds,
      sharePct: safePct(g.holds, totalHolds),
      sniperRoundCoveragePct: safePct(g.rounds.size, totalSniperRounds),
      uniqueRounds: g.rounds.size,
      avgTimeSec: Number((g.timeSum / g.holds).toFixed(1)),
      openingPicks: g.openingPicks,
      openingPickPct: safePct(g.openingPicks, g.holds),
      prePeekUtilityHolds: g.prePeekUtilityHolds,
      prePeekUtilityPct: safePct(g.prePeekUtilityHolds, g.holds)
    }))
    .sort((a, b) => b.holds - a.holds || a.zoneLabel.localeCompare(b.zoneLabel));
}

export function buildTimelineStats(points: EnrichedHoldPoint[]): TimeBucketStats[] {
  const totalHolds = points.length;

  return TIME_BUCKETS.map((bucket) => {
    const inBucket = points.filter((p) => p.timeBucket === bucket);
    const holds = inBucket.length;
    const aggressiveHolds = inBucket.filter((p) => p.holdEvent.stance === "aggressive").length;
    const passiveHolds = inBucket.filter((p) => p.holdEvent.stance === "passive").length;
    const retakeHolds = inBucket.filter((p) => p.holdEvent.stance === "retake").length;
    const openingPicks = inBucket.filter((p) => p.hadOpeningPick).length;

    const zoneCounts = new Map<string, number>();
    for (const p of inBucket) {
      zoneCounts.set(p.holdEvent.zoneLabel, (zoneCounts.get(p.holdEvent.zoneLabel) ?? 0) + 1);
    }
    let topZoneLabel = "—";
    let topZoneHolds = 0;
    for (const [label, count] of zoneCounts.entries()) {
      if (count > topZoneHolds) {
        topZoneHolds = count;
        topZoneLabel = label;
      }
    }

    return {
      bucket,
      holds,
      sharePct: safePct(holds, totalHolds),
      aggressiveHolds,
      aggressivePct: safePct(aggressiveHolds, holds),
      passiveHolds,
      passivePct: safePct(passiveHolds, holds),
      retakeHolds,
      openingPicks,
      openingPickPct: safePct(openingPicks, holds),
      topZoneLabel,
      topZoneHolds
    };
  });
}
