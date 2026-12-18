import type {
  EnrichedHoldPoint,
  PlayerRole,
  UtilityComboPair,
  UtilityComboSummary,
  UtilityType
} from "../data/types";
import { safePct } from "./tendency";

/**
 * Analyzes pre-peek setup utility cast within <= 4.0 seconds prior to sniper holds.
 * Evaluated strictly over `mapPoints` so `evaluatedHolds === mapPoints.length` at all times.
 */
export function analyzeUtilityCombos(mapPoints: EnrichedHoldPoint[]): UtilityComboSummary {
  const evaluatedHolds = mapPoints.length;
  if (evaluatedHolds === 0) {
    return {
      evaluatedHolds: 0,
      holdsWithSetupUtility: 0,
      setupUtilityRatePct: 0,
      teammateUtilityHolds: 0,
      teammateUtilityRatePct: 0,
      avgLeadTimeSec: 0,
      topCombo: null,
      combos: []
    };
  }

  let holdsWithSetupUtility = 0;
  let teammateUtilityHolds = 0;
  let leadSum = 0;
  let leadCount = 0;

  const comboMap = new Map<
    string,
    {
      casterName: string;
      casterRole: PlayerRole;
      utilityType: UtilityType;
      utilityZoneLabel: string;
      sniperZoneLabel: string;
      count: number;
      leadSum: number;
      teammateCount: number;
    }
  >();

  for (const pt of mapPoints) {
    if (pt.linkedUtilities.length === 0) continue;
    holdsWithSetupUtility += 1;

    const hasTeammate = pt.linkedUtilities.some((u) => u.isTeammate);
    if (hasTeammate) teammateUtilityHolds += 1;

    // Attribute primary trigger utility (closest preceding cast to the sniper peek)
    const primary = pt.linkedUtilities[0];
    const uEv = primary.utilityEvent;
    const utilType: UtilityType = uEv.utilityType ?? "recon";

    leadSum += primary.leadTimeSec;
    leadCount += 1;

    const key = `${uEv.playerName}::${utilType}::${uEv.zoneLabel}::${pt.holdEvent.zoneLabel}`;
    let entry = comboMap.get(key);
    if (!entry) {
      entry = {
        casterName: uEv.playerName,
        casterRole: uEv.role,
        utilityType: utilType,
        utilityZoneLabel: uEv.zoneLabel,
        sniperZoneLabel: pt.holdEvent.zoneLabel,
        count: 0,
        leadSum: 0,
        teammateCount: 0
      };
      comboMap.set(key, entry);
    }
    entry.count += 1;
    entry.leadSum += primary.leadTimeSec;
    if (primary.isTeammate) entry.teammateCount += 1;
  }

  const combos: UtilityComboPair[] = Array.from(comboMap.values())
    .map((c) => ({
      casterName: c.casterName,
      casterRole: c.casterRole,
      utilityType: c.utilityType,
      utilityZoneLabel: c.utilityZoneLabel,
      sniperZoneLabel: c.sniperZoneLabel,
      count: c.count,
      avgLeadTimeSec: Number((c.leadSum / c.count).toFixed(1)),
      teammateCount: c.teammateCount
    }))
    .sort((a, b) => b.count - a.count || a.avgLeadTimeSec - b.avgLeadTimeSec);

  return {
    evaluatedHolds,
    holdsWithSetupUtility,
    setupUtilityRatePct: safePct(holdsWithSetupUtility, evaluatedHolds),
    teammateUtilityHolds,
    teammateUtilityRatePct: safePct(teammateUtilityHolds, evaluatedHolds),
    avgLeadTimeSec: leadCount > 0 ? Number((leadSum / leadCount).toFixed(1)) : 0,
    topCombo: combos[0] ?? null,
    combos
  };
}
