import type {
  FilterState,
  HeavyWeapon,
  MapName,
  PlayerRole,
  ScoutingDataset,
  TransferEdge,
  TransferSummary
} from "../data/types";
import { matchesBaseFilters, roundKey } from "./tendency";

/**
 * Builds the Donor -> Recipient heavy weapon relay matrix (`weapon_transfer` events).
 * Matches a selected player whether they are the donor (`playerName`) OR recipient (`transferToPlayer`).
 */
export function analyzeTransfers(
  dataset: ScoutingDataset,
  filters: FilterState
): TransferSummary {
  const transferEvents = dataset.events.filter((ev) => {
    if (ev.eventType !== "weapon_transfer") return false;
    if (!matchesBaseFilters(ev, filters)) return false;
    if (filters.weapon !== "ALL" && ev.weapon !== filters.weapon) return false;
    if (
      filters.player !== "ALL" &&
      ev.playerName !== filters.player &&
      ev.transferToPlayer !== filters.player
    ) {
      return false;
    }
    return Boolean(ev.transferToPlayer && ev.weapon);
  });

  if (transferEvents.length === 0) {
    return {
      totalTransfers: 0,
      uniqueTransferRounds: 0,
      forceSemiTransfers: 0,
      edges: [],
      topEdge: null
    };
  }

  const rounds = new Set<string>();
  let forceSemiTransfers = 0;

  const edgeMap = new Map<
    string,
    {
      fromPlayer: string;
      fromRole: PlayerRole;
      toPlayer: string;
      weapon: HeavyWeapon;
      count: number;
      forceSemiCount: number;
      mapCounts: Map<MapName, number>;
    }
  >();

  for (const ev of transferEvents) {
    rounds.add(roundKey(ev));
    const isForceSemi = ev.buyTier === "force" || ev.buyTier === "semi-buy";
    if (isForceSemi) forceSemiTransfers += 1;

    const toPlayer = ev.transferToPlayer!;
    const weapon = ev.weapon!;
    const key = `${ev.playerName}::${toPlayer}::${weapon}`;

    let entry = edgeMap.get(key);
    if (!entry) {
      entry = {
        fromPlayer: ev.playerName,
        fromRole: ev.role,
        toPlayer,
        weapon,
        count: 0,
        forceSemiCount: 0,
        mapCounts: new Map<MapName, number>()
      };
      edgeMap.set(key, entry);
    }
    entry.count += 1;
    if (isForceSemi) entry.forceSemiCount += 1;
    entry.mapCounts.set(ev.mapName, (entry.mapCounts.get(ev.mapName) ?? 0) + 1);
  }

  const edges: TransferEdge[] = Array.from(edgeMap.values())
    .map((e) => {
      let topMap: MapName = "Ascent";
      let topMapCount = -1;
      for (const [m, c] of e.mapCounts.entries()) {
        if (c > topMapCount) {
          topMapCount = c;
          topMap = m;
        }
      }
      return {
        fromPlayer: e.fromPlayer,
        fromRole: e.fromRole,
        toPlayer: e.toPlayer,
        weapon: e.weapon,
        count: e.count,
        forceSemiCount: e.forceSemiCount,
        topMap
      };
    })
    .sort((a, b) => b.count - a.count || a.fromPlayer.localeCompare(b.fromPlayer));

  return {
    totalTransfers: transferEvents.length,
    uniqueTransferRounds: rounds.size,
    forceSemiTransfers,
    edges,
    topEdge: edges[0] ?? null
  };
}
