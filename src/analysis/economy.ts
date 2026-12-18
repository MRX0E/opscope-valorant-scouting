import type {
  EconomySummary,
  EnrichedHoldPoint,
  FilterState,
  HeavyWeapon,
  ScoutingDataset,
  ScoutingEvent
} from "../data/types";
import { matchesBaseFilters, roundKey, safePct } from "./tendency";

/**
 * Computes weapon buy cadence, First-Op Round warning (half-normalized round 1..12),
 * force/semi-buy hero-sniper propensity, and sniper survival rate.
 */
export function analyzeEconomy(
  dataset: ScoutingDataset,
  filters: FilterState,
  mapPoints: EnrichedHoldPoint[]
): EconomySummary {
  // Determine rounds where filtered player received a transferred heavy weapon
  // so Economy recognizes recipient's sniper rounds even when a teammate funded the gun.
  const recipientRoundKeys = new Set<string>();
  if (filters.player !== "ALL") {
    for (const ev of dataset.events) {
      if (
        ev.eventType === "weapon_transfer" &&
        ev.transferToPlayer === filters.player &&
        matchesBaseFilters(ev, filters) &&
        (filters.weapon === "ALL" || ev.weapon === filters.weapon)
      ) {
        recipientRoundKeys.add(roundKey(ev));
      }
    }
  }

  const buyEvents: ScoutingEvent[] = [];
  const deathEvents: ScoutingEvent[] = [];
  const observedRoundTiers = new Map<string, ScoutingEvent["buyTier"]>();

  for (const ev of dataset.events) {
    if (!matchesBaseFilters(ev, filters)) continue;

    // Track all observed rounds for the filtered team/map/side/buyTier
    const rk = roundKey(ev);
    if (!observedRoundTiers.has(rk)) {
      observedRoundTiers.set(rk, ev.buyTier);
    }

    if (ev.eventType === "weapon_buy") {
      if (filters.weapon !== "ALL" && ev.weapon !== filters.weapon) continue;
      if (
        filters.player !== "ALL" &&
        ev.playerName !== filters.player &&
        !recipientRoundKeys.has(rk)
      ) {
        continue;
      }
      buyEvents.push(ev);
    } else if (ev.eventType === "sniper_death") {
      if (filters.weapon !== "ALL" && ev.weapon !== filters.weapon) continue;
      if (filters.player !== "ALL" && ev.playerName !== filters.player) continue;
      deathEvents.push(ev);
    }
  }

  const weaponBreakdown: Record<HeavyWeapon, number> = {
    Operator: 0,
    Outlaw: 0,
    Marshal: 0,
    Odin: 0
  };

  const uniqueBuyRoundsSet = new Set<string>();
  const forceSemiSniperRoundsSet = new Set<string>();
  const fullBuySniperRoundsSet = new Set<string>();
  const firstRoundByHalf = new Map<string, number>();

  let loadoutSum = 0;

  for (const ev of buyEvents) {
    const rk = roundKey(ev);
    uniqueBuyRoundsSet.add(rk);
    loadoutSum += ev.teamLoadoutValue;

    if (ev.weapon && ev.weapon in weaponBreakdown) {
      weaponBreakdown[ev.weapon] += 1;
    }

    if (ev.buyTier === "force" || ev.buyTier === "semi-buy") {
      forceSemiSniperRoundsSet.add(rk);
    } else if (ev.buyTier === "full") {
      fullBuySniperRoundsSet.add(rk);
    }

    // Half-normalized round index (1..12) to measure "First Sniper Round" per half
    if (ev.roundNumber <= 24) {
      const halfIndex = ev.roundNumber <= 12 ? 1 : 2;
      const halfRound = ev.roundNumber <= 12 ? ev.roundNumber : ev.roundNumber - 12;
      const halfKey = `${ev.matchId}::${ev.teamName}::H${halfIndex}`;
      const existing = firstRoundByHalf.get(halfKey);
      if (existing === undefined || halfRound < existing) {
        firstRoundByHalf.set(halfKey, halfRound);
      }
    }
  }

  // Force/Semi share out of all unique sniper buy rounds (avoids survivor bias when non-sniper rounds aren't logged)
  const sniperBuyDenom = uniqueBuyRoundsSet.size;

  const firstRounds = Array.from(firstRoundByHalf.values());
  const firstSniperRoundAvg =
    firstRounds.length > 0
      ? Number((firstRounds.reduce((a, b) => a + b, 0) / firstRounds.length).toFixed(1))
      : null;
  const firstSniperRoundMin = firstRounds.length > 0 ? Math.min(...firstRounds) : null;

  // Calculate sniper survival rate relative to active sniper rounds
  const activeSniperRoundKeys = new Set<string>(mapPoints.map((p) => roundKey(p.holdEvent)));
  const deathRoundKeys = new Set<string>(
    deathEvents
      .map((d) => roundKey(d))
      .filter((k) => activeSniperRoundKeys.size === 0 || activeSniperRoundKeys.has(k))
  );
  const survivalDenom = activeSniperRoundKeys.size > 0 ? activeSniperRoundKeys.size : uniqueBuyRoundsSet.size;
  const survivedRounds = Math.max(0, survivalDenom - deathRoundKeys.size);

  return {
    totalBuyEvents: buyEvents.length,
    uniqueBuyRounds: uniqueBuyRoundsSet.size,
    uniqueFilteredRounds: observedRoundTiers.size,
    firstSniperRoundAvg,
    firstSniperRoundMin,
    forceSemiBuyRounds: sniperBuyDenom,
    forceSemiSniperRounds: forceSemiSniperRoundsSet.size,
    forceSemiSniperRatePct: safePct(forceSemiSniperRoundsSet.size, sniperBuyDenom),
    fullBuySniperRounds: fullBuySniperRoundsSet.size,
    sniperDeathEvents: deathEvents.length,
    sniperSurvivalRatePct: safePct(survivedRounds, survivalDenom),
    weaponBreakdown,
    avgLoadoutValue: buyEvents.length > 0 ? Math.round(loadoutSum / buyEvents.length) : 0
  };
}
