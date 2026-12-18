import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deriveZoneStance, getZoneById } from "../src/data/mapZones";
import type {
  BuyTier,
  HeavyWeapon,
  MapName,
  MatchMetadata,
  NormalizedPoint,
  PlayerRole,
  ScoutingDataset,
  ScoutingEvent,
  Side,
  UtilityType
} from "../src/data/types";

export const SAMPLE_SEED = 20261218;

/**
 * Deterministic 32-bit Linear Congruential Generator (Numerical Recipes parameters).
 * Guarantees 100% identical dataset generation across every machine and Node version.
 */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

interface PlayerProfile {
  name: string;
  role: PlayerRole;
  agent: string;
}

interface TeamProfile {
  name: string;
  primarySniper: PlayerProfile;
  secondarySniper: PlayerProfile;
  initiator: PlayerProfile;
  controller: PlayerProfile;
  flex: PlayerProfile;
}

const APEX: TeamProfile = {
  name: "Apex Horizon",
  primarySniper: { name: "Kestrel", role: "Duelist", agent: "Jett" },
  secondarySniper: { name: "Aegis", role: "Sentinel", agent: "Killjoy" },
  initiator: { name: "Vane", role: "Initiator", agent: "Sova" },
  controller: { name: "Nyx", role: "Controller", agent: "Omen" },
  flex: { name: "Pyre", role: "Initiator", agent: "KAY/O" }
};

const VANGUARD: TeamProfile = {
  name: "Vanguard Pulse",
  primarySniper: { name: "Flick", role: "Duelist", agent: "Jett" },
  secondarySniper: { name: "Bastion", role: "Sentinel", agent: "Chamber" },
  initiator: { name: "Echo", role: "Initiator", agent: "Fade" },
  controller: { name: "Sable", role: "Controller", agent: "Brimstone" },
  flex: { name: "Kova", role: "Initiator", agent: "Breach" }
};

interface MatchPlan {
  matchId: string;
  seriesLabel: string;
  mapName: MapName;
  totalRounds: number;
  apexStartsDefense: boolean;
  finalScore: string;
  playedDate: string;
}

// 9 matches summing to exactly 204 rounds (3 Ascent, 3 Bind, 3 Haven)
const MATCH_PLANS: MatchPlan[] = [
  { matchId: "SIM-01", seriesLabel: "VCT-SIM-01", mapName: "Ascent", totalRounds: 26, apexStartsDefense: true, finalScore: "14-12 OT", playedDate: "2026-11-12" },
  { matchId: "SIM-02", seriesLabel: "VCT-SIM-01", mapName: "Bind", totalRounds: 22, apexStartsDefense: false, finalScore: "13-9", playedDate: "2026-11-12" },
  { matchId: "SIM-03", seriesLabel: "VCT-SIM-01", mapName: "Haven", totalRounds: 22, apexStartsDefense: true, finalScore: "13-9", playedDate: "2026-11-12" },
  { matchId: "SIM-04", seriesLabel: "VCT-SIM-02", mapName: "Ascent", totalRounds: 26, apexStartsDefense: true, finalScore: "14-12 OT", playedDate: "2026-11-24" },
  { matchId: "SIM-05", seriesLabel: "VCT-SIM-02", mapName: "Bind", totalRounds: 21, apexStartsDefense: true, finalScore: "13-8", playedDate: "2026-11-24" },
  { matchId: "SIM-06", seriesLabel: "VCT-SIM-02", mapName: "Haven", totalRounds: 21, apexStartsDefense: false, finalScore: "13-8", playedDate: "2026-11-24" },
  { matchId: "SIM-07", seriesLabel: "VCT-SIM-03", mapName: "Ascent", totalRounds: 24, apexStartsDefense: true, finalScore: "13-11", playedDate: "2026-12-06" },
  { matchId: "SIM-08", seriesLabel: "VCT-SIM-03", mapName: "Bind", totalRounds: 21, apexStartsDefense: false, finalScore: "13-8", playedDate: "2026-12-06" },
  { matchId: "SIM-09", seriesLabel: "VCT-SIM-03", mapName: "Haven", totalRounds: 21, apexStartsDefense: false, finalScore: "13-8", playedDate: "2026-12-06" }
];

function getTeamSide(apexStartsDefense: boolean, isApex: boolean, roundNumber: number): Side {
  // Standard VALORANT sides: H1 = R1..12, H2 = R13..24, OT alternates every round starting R25 = H1 side
  let apexDef: boolean;
  if (roundNumber <= 12) {
    apexDef = apexStartsDefense;
  } else if (roundNumber <= 24) {
    apexDef = !apexStartsDefense;
  } else {
    // R25 = starting side, R26 = swapped side
    apexDef = roundNumber % 2 === 1 ? apexStartsDefense : !apexStartsDefense;
  }
  const onDefense = isApex ? apexDef : !apexDef;
  return onDefense ? "defense" : "attack";
}

function jitterInsideZone(
  rng: () => number,
  mapName: MapName,
  zoneId: string
): { pos: NormalizedPoint; target: NormalizedPoint } {
  const zone = getZoneById(mapName, zoneId);
  if (!zone) {
    throw new Error(`Unknown zoneId ${zoneId} on map ${mapName}`);
  }
  const padX = zone.bounds.w * 0.16;
  const padY = zone.bounds.h * 0.16;
  const x = zone.bounds.x + padX + rng() * (zone.bounds.w - 2 * padX);
  const y = zone.bounds.y + padY + rng() * (zone.bounds.h - 2 * padY);
  const tx = Math.min(0.95, Math.max(0.05, zone.defaultSightTarget.x + (rng() - 0.5) * 0.06));
  const ty = Math.min(0.95, Math.max(0.05, zone.defaultSightTarget.y + (rng() - 0.5) * 0.06));
  return {
    pos: { x: Number(x.toFixed(4)), y: Number(y.toFixed(4)) },
    target: { x: Number(tx.toFixed(4)), y: Number(ty.toFixed(4)) }
  };
}

function pickWeighted<T>(rng: () => number, options: Array<[T, number]>): T {
  const total = options.reduce((acc, [, w]) => acc + w, 0);
  let roll = rng() * total;
  for (const [item, weight] of options) {
    roll -= weight;
    if (roll <= 0) return item;
  }
  return options[options.length - 1][0];
}

function loadoutForTier(rng: () => number, tier: BuyTier): number {
  switch (tier) {
    case "pistol":
      return Math.round(4000 + rng() * 600);
    case "eco":
      return Math.round(5200 + rng() * 3400);
    case "force":
      return Math.round(11500 + rng() * 3800);
    case "semi-buy":
      return Math.round(14500 + rng() * 4200);
    case "full":
      return Math.round(21200 + rng() * 4400);
  }
}

export function generateSampleDataset(seed = SAMPLE_SEED): ScoutingDataset {
  const rng = createSeededRng(seed);
  const events: ScoutingEvent[] = [];
  let seq = 1;

  const pushEvent = (
    base: Omit<ScoutingEvent, "eventId" | "zoneLabel" | "stance" | "source">
  ): void => {
    const zone = getZoneById(base.mapName, base.zoneId);
    if (!zone) {
      throw new Error(`Invalid zone ${base.zoneId} for ${base.mapName}`);
    }
    events.push({
      ...base,
      eventId: `OPS-${String(seq++).padStart(5, "0")}`,
      zoneLabel: zone.label,
      stance: deriveZoneStance(base.mapName, base.zoneId),
      source: "sample"
    });
  };

  // Track exact flagship quota for Apex Horizon Kestrel Ascent Defense Operator rounds
  // so the headline storyline lands cleanly at ~78.1% (25/32) early A Main Choke + >72% Vane Recon
  let apexAscentDefOpIndex = 0;
  // Deterministic 32-round schedule: 25 A_MAIN_CHOKE, 3 MID_ARCH, 2 B_MAIN_CHOKE, 2 A_RAFTERS
  const ascentEarlyZones: string[] = [
    ...Array<string>(25).fill("A_MAIN_CHOKE"),
    "MID_ARCH",
    "MID_ARCH",
    "MID_ARCH",
    "B_MAIN_CHOKE",
    "B_MAIN_CHOKE",
    "A_RAFTERS",
    "A_RAFTERS"
  ];
  // Deterministically shuffle with rng so the distribution looks organic across matches
  for (let i = ascentEarlyZones.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [ascentEarlyZones[i], ascentEarlyZones[j]] = [ascentEarlyZones[j], ascentEarlyZones[i]];
  }

  for (const plan of MATCH_PLANS) {
    for (let round = 1; round <= plan.totalRounds; round++) {
      const teams: Array<{ team: TeamProfile; opp: TeamProfile; isApex: boolean }> = [
        { team: APEX, opp: VANGUARD, isApex: true },
        { team: VANGUARD, opp: APEX, isApex: false }
      ];

      for (const { team, opp, isApex } of teams) {
        const side = getTeamSide(plan.apexStartsDefense, isApex, round);
        const halfRound = round <= 12 ? round : round <= 24 ? round - 12 : 12;

        // Realistic VALORANT economy cadence
        let buyTier: BuyTier;
        if (round === 1 || round === 13) {
          buyTier = "pistol";
        } else if (round >= 25) {
          buyTier = "full";
        } else if (halfRound === 2) {
          buyTier = isApex ? (rng() < 0.65 ? "semi-buy" : "eco") : rng() < 0.72 ? "force" : "eco";
        } else if (halfRound === 3) {
          buyTier = isApex ? "full" : rng() < 0.55 ? "force" : "semi-buy";
        } else {
          const r = rng();
          if (isApex) {
            buyTier = r < 0.72 ? "full" : r < 0.86 ? "semi-buy" : r < 0.94 ? "force" : "eco";
          } else {
            // Vanguard Pulse plays aggressive force/semi hero-sniper economics
            buyTier = r < 0.54 ? "full" : r < 0.78 ? "force" : r < 0.92 ? "semi-buy" : "eco";
          }
        }

        const teamLoadoutValue = loadoutForTier(rng, buyTier);
        if (buyTier === "pistol") continue;

        // Determine if this team fields a sniper / heavy weapon this round
        let weapon: HeavyWeapon | null = null;
        let holder: PlayerProfile = team.primarySniper;
        let buyer: PlayerProfile = team.primarySniper;

        if (isApex && plan.mapName === "Ascent" && side === "defense") {
          // Flagship Storyline 1: Kestrel fields Operator across 32 Ascent defense rounds (R3..R12 + OT),
          // occasionally carrying a saved Op into a semi-buy/force round (realistic pro save discipline).
          if (halfRound >= 3 && apexAscentDefOpIndex < 32) {
            if (buyTier === "eco") {
              buyTier = "semi-buy";
            }
            weapon = "Operator";
            holder = team.primarySniper;
            buyer =
              (buyTier === "semi-buy" || buyTier === "force") && rng() < 0.45
                ? team.secondarySniper
                : team.primarySniper;
          } else if (halfRound === 2 && rng() < 0.45) {
            weapon = "Marshal";
            holder = team.primarySniper;
            buyer = team.primarySniper;
          } else if (buyTier === "full" && rng() < 0.45) {
            weapon = "Odin";
            holder = team.secondarySniper;
            buyer = team.secondarySniper;
          }
        } else if (isApex) {
          // Apex Horizon on Bind / Haven / Ascent Attack
          if (side === "defense") {
            if (buyTier === "full" && rng() < 0.76) {
              weapon = "Operator";
              holder = team.primarySniper;
              buyer = rng() < 0.16 ? team.secondarySniper : team.primarySniper;
            } else if ((buyTier === "semi-buy" || buyTier === "force") && rng() < 0.36) {
              weapon = rng() < 0.55 ? "Outlaw" : "Marshal";
              holder = team.primarySniper;
              buyer = team.primarySniper;
            } else if (buyTier === "full" && rng() < 0.24) {
              weapon = "Odin";
              holder = team.secondarySniper;
              buyer = team.secondarySniper;
            }
          } else {
            // Attack side: selective Operator / Outlaw usage -> naturally yields <20 rounds on single map!
            if (buyTier === "full" && rng() < 0.38) {
              weapon = "Operator";
              holder = team.primarySniper;
              buyer = team.primarySniper;
            } else if (buyTier === "semi-buy" && rng() < 0.26) {
              weapon = "Outlaw";
              holder = team.primarySniper;
              buyer = team.primarySniper;
            }
          }
        } else {
          // Flagship Storyline 2: Vanguard Pulse Hero-Sniper Force-Buy + Bastion -> Flick Weapon Relay
          if (buyTier === "force" || buyTier === "semi-buy") {
            if (rng() < 0.68) {
              weapon = rng() < 0.58 ? "Outlaw" : "Operator";
              holder = team.primarySniper; // Flick
              // Sentinel Bastion buys & drops Hero Sniper to Flick at high frequency!
              buyer = rng() < 0.72 ? team.secondarySniper : team.primarySniper;
            }
          } else if (buyTier === "full") {
            if (side === "defense" && rng() < 0.78) {
              weapon = "Operator";
              holder = rng() < 0.84 ? team.primarySniper : team.secondarySniper;
              buyer = holder === team.primarySniper && rng() < 0.34 ? team.secondarySniper : holder;
            } else if (side === "attack" && rng() < 0.34) {
              weapon = rng() < 0.72 ? "Operator" : "Outlaw";
              holder = team.primarySniper;
              buyer = rng() < 0.28 ? team.secondarySniper : team.primarySniper;
            }
          } else if (buyTier === "eco" && rng() < 0.22) {
            weapon = "Marshal";
            holder = team.secondarySniper;
            buyer = team.secondarySniper;
          }
        }

        if (!weapon) continue;

        // 1) Weapon Buy Event (Buy Phase t = 0s)
        const spawnZoneId =
          plan.mapName === "Ascent"
            ? "CT_LINK_RETAKE"
            : plan.mapName === "Bind"
              ? "CT_SPAWN_RETAKE"
              : "CT_ROTATE_RETAKE";

        pushEvent({
          matchId: plan.matchId,
          seriesLabel: plan.seriesLabel,
          mapName: plan.mapName,
          roundNumber: round,
          roundTimeSec: 0,
          teamName: team.name,
          opponentName: opp.name,
          playerName: buyer.name,
          role: buyer.role,
          agentLabel: buyer.agent,
          side,
          buyTier,
          teamLoadoutValue,
          eventType: "weapon_buy",
          weapon,
          zoneId: spawnZoneId
        });

        // 2) Weapon Transfer Event if donor bought & dropped to sniper
        if (buyer.name !== holder.name) {
          pushEvent({
            matchId: plan.matchId,
            seriesLabel: plan.seriesLabel,
            mapName: plan.mapName,
            roundNumber: round,
            roundTimeSec: Number((1.2 + rng() * 1.4).toFixed(1)),
            teamName: team.name,
            opponentName: opp.name,
            playerName: buyer.name,
            role: buyer.role,
            agentLabel: buyer.agent,
            side,
            buyTier,
            teamLoadoutValue,
            eventType: "weapon_transfer",
            weapon,
            transferToPlayer: holder.name,
            zoneId: spawnZoneId
          });
        }

        // 3) Early Hold (0-20s) + Pre-Peek Setup Utility + Outcome + Mid/Late Repositioning
        let earlyZoneId: string;
        let midZoneId: string;
        let lateZoneId: string;
        let utilCaster: PlayerProfile = team.initiator;
        let utilType: UtilityType = "recon";
        let utilZoneId: string;
        let utilProb = 0.48;
        let openingPickProb = 0.34;

        if (isApex && plan.mapName === "Ascent" && side === "defense" && weapon === "Operator") {
          earlyZoneId = ascentEarlyZones[apexAscentDefOpIndex++] ?? "A_MAIN_CHOKE";
          midZoneId = pickWeighted(rng, [
            ["A_RAFTERS", 58],
            ["A_TREE_GARDEN", 26],
            ["MID_MARKET", 12],
            ["B_BACK_BOATHOUSE", 4]
          ]);
          lateZoneId = pickWeighted(rng, [
            ["A_RAFTERS", 48],
            ["CT_LINK_RETAKE", 36],
            ["MID_MARKET", 16]
          ]);
          utilCaster = earlyZoneId === "A_MAIN_CHOKE" ? team.initiator : rng() < 0.65 ? team.initiator : team.controller;
          utilType = utilCaster === team.initiator ? "recon" : "flash";
          utilZoneId = earlyZoneId === "A_MAIN_CHOKE" ? "A_TREE_GARDEN" : earlyZoneId === "MID_ARCH" ? "MID_MARKET" : "B_BACK_BOATHOUSE";
          utilProb = earlyZoneId === "A_MAIN_CHOKE" ? 0.78 : 0.65;
          openingPickProb = earlyZoneId === "A_MAIN_CHOKE" ? 0.44 : 0.32;
        } else if (plan.mapName === "Ascent") {
          if (side === "defense") {
            earlyZoneId =
              weapon === "Odin"
                ? "B_MAIN_CHOKE"
                : pickWeighted(rng, [
                    ["MID_ARCH", 42],
                    ["A_MAIN_CHOKE", 32],
                    ["B_MAIN_CHOKE", 18],
                    ["A_RAFTERS", 8]
                  ]);
            midZoneId = pickWeighted(rng, [
              ["MID_MARKET", 40],
              ["A_RAFTERS", 32],
              ["B_BACK_BOATHOUSE", 28]
            ]);
            lateZoneId = pickWeighted(rng, [
              ["CT_LINK_RETAKE", 52],
              ["A_RAFTERS", 28],
              ["B_BACK_BOATHOUSE", 20]
            ]);
          } else {
            earlyZoneId = pickWeighted(rng, [
              ["MID_COURTYARD", 44],
              ["A_LOBBY_WINE", 34],
              ["B_MAIN_CHOKE", 22]
            ]);
            midZoneId = pickWeighted(rng, [
              ["A_TREE_GARDEN", 38],
              ["MID_ARCH", 36],
              ["B_MAIN_CHOKE", 26]
            ]);
            lateZoneId = pickWeighted(rng, [
              ["A_LOBBY_WINE", 42],
              ["B_BACK_BOATHOUSE", 34],
              ["MID_MARKET", 24]
            ]);
          }
          utilCaster = rng() < 0.65 ? team.initiator : team.controller;
          utilType = utilCaster === team.initiator ? "recon" : "flash";
          utilZoneId = earlyZoneId === "MID_COURTYARD" ? "MID_ARCH" : "A_TREE_GARDEN";
          utilProb = 0.56;
        } else if (plan.mapName === "Bind") {
          if (side === "defense") {
            earlyZoneId = isApex
              ? pickWeighted(rng, [
                  ["B_LONG_ELBOW", 56],
                  ["A_SHORT_CUBBY", 22],
                  ["A_SHOWERS_CHOKE", 14],
                  ["B_HALL_BACK", 8]
                ])
              : pickWeighted(rng, [
                  ["A_SHORT_CUBBY", 48],
                  ["A_SHOWERS_CHOKE", 28],
                  ["B_LONG_ELBOW", 16],
                  ["B_HOOKAH_WINDOW", 8]
                ]);
            midZoneId = isApex
              ? pickWeighted(rng, [
                  ["B_HALL_BACK", 48],
                  ["B_ELBOW_ANCHOR", 30],
                  ["A_HEAVEN_BACK", 22]
                ])
              : pickWeighted(rng, [
                  ["A_LAMPS_UHALL", 46],
                  ["A_HEAVEN_BACK", 34],
                  ["B_ELBOW_ANCHOR", 20]
                ]);
            lateZoneId = pickWeighted(rng, [
              ["CT_SPAWN_RETAKE", 48],
              ["A_HEAVEN_BACK", 28],
              ["B_HALL_BACK", 24]
            ]);
          } else {
            earlyZoneId = pickWeighted(rng, [
              ["B_LONG_ELBOW", 46],
              ["A_SHORT_CUBBY", 34],
              ["A_SHOWERS_CHOKE", 20]
            ]);
            midZoneId = pickWeighted(rng, [
              ["B_HOOKAH_WINDOW", 40],
              ["A_LAMPS_UHALL", 34],
              ["B_LONG_ELBOW", 26]
            ]);
            lateZoneId = pickWeighted(rng, [
              ["B_HALL_BACK", 44],
              ["A_HEAVEN_BACK", 36],
              ["B_ELBOW_ANCHOR", 20]
            ]);
          }
          utilCaster = isApex ? team.controller : team.flex;
          utilType = isApex ? (rng() < 0.6 ? "smoke" : "flash") : rng() < 0.62 ? "stun" : "flash";
          utilZoneId = earlyZoneId.startsWith("B_") ? "B_ELBOW_ANCHOR" : "A_LAMPS_UHALL";
          utilProb = 0.62;
        } else {
          // Haven (3-site schematic)
          if (side === "defense") {
            earlyZoneId = isApex
              ? pickWeighted(rng, [
                  ["C_LONG_CUBBY", 54],
                  ["MID_WINDOW", 26],
                  ["A_LONG_RAMP", 12],
                  ["C_GARAGE_DOORS", 8]
                ])
              : pickWeighted(rng, [
                  ["A_LONG_RAMP", 52],
                  ["MID_WINDOW", 26],
                  ["A_SHORT_SEWERS", 14],
                  ["C_LONG_CUBBY", 8]
                ]);
            midZoneId = isApex
              ? pickWeighted(rng, [
                  ["C_BACK_LOGS", 42],
                  ["C_GARAGE_DOORS", 32],
                  ["A_HEAVEN_TOWER", 26]
                ])
              : pickWeighted(rng, [
                  ["A_HEAVEN_TOWER", 46],
                  ["A_LINK_HELL", 32],
                  ["B_SITE_PILLAR", 22]
                ]);
            lateZoneId = pickWeighted(rng, [
              ["CT_ROTATE_RETAKE", 50],
              ["A_HEAVEN_TOWER", 28],
              ["C_BACK_LOGS", 22]
            ]);
          } else {
            earlyZoneId = pickWeighted(rng, [
              ["C_LONG_CUBBY", 42],
              ["A_LONG_RAMP", 36],
              ["MID_WINDOW", 22]
            ]);
            midZoneId = pickWeighted(rng, [
              ["C_GARAGE_DOORS", 38],
              ["A_SHORT_SEWERS", 36],
              ["B_SITE_PILLAR", 26]
            ]);
            lateZoneId = pickWeighted(rng, [
              ["C_BACK_LOGS", 38],
              ["A_LINK_HELL", 36],
              ["B_SITE_PILLAR", 26]
            ]);
          }
          utilCaster = team.initiator;
          utilType = "recon";
          utilZoneId = earlyZoneId.startsWith("C_") ? "C_GARAGE_DOORS" : "A_LINK_HELL";
          utilProb = 0.66;
        }

        // Emit Early Hold (0-20s)
        const earlyTime = Number((6.2 + rng() * 11.4).toFixed(1)); // 6.2s..17.6s
        const earlyCoords = jitterInsideZone(rng, plan.mapName, earlyZoneId);

        // Optional Pre-Peek Setup Utility cast 1.4s..3.5s BEFORE early hold
        if (rng() < utilProb) {
          const leadSec = Number((1.4 + rng() * 2.1).toFixed(1));
          const castTime = Math.max(0.8, Number((earlyTime - leadSec).toFixed(1)));
          const utilCoords = jitterInsideZone(rng, plan.mapName, utilZoneId);
          pushEvent({
            matchId: plan.matchId,
            seriesLabel: plan.seriesLabel,
            mapName: plan.mapName,
            roundNumber: round,
            roundTimeSec: castTime,
            teamName: team.name,
            opponentName: opp.name,
            playerName: utilCaster.name,
            role: utilCaster.role,
            agentLabel: utilCaster.agent,
            side,
            buyTier,
            teamLoadoutValue,
            eventType: "setup_utility_cast",
            utilityType: utilType,
            position: utilCoords.pos,
            zoneId: utilZoneId
          });
        }

        pushEvent({
          matchId: plan.matchId,
          seriesLabel: plan.seriesLabel,
          mapName: plan.mapName,
          roundNumber: round,
          roundTimeSec: earlyTime,
          teamName: team.name,
          opponentName: opp.name,
          playerName: holder.name,
          role: holder.role,
          agentLabel: holder.agent,
          side,
          buyTier,
          teamLoadoutValue,
          eventType: "sniper_hold",
          weapon,
          position: earlyCoords.pos,
          targetPosition: earlyCoords.target,
          zoneId: earlyZoneId
        });

        let survivedEarly = true;
        const duelRoll = rng();
        if (duelRoll < openingPickProb) {
          pushEvent({
            matchId: plan.matchId,
            seriesLabel: plan.seriesLabel,
            mapName: plan.mapName,
            roundNumber: round,
            roundTimeSec: Number((earlyTime + 0.9 + rng() * 1.4).toFixed(1)),
            teamName: team.name,
            opponentName: opp.name,
            playerName: holder.name,
            role: holder.role,
            agentLabel: holder.agent,
            side,
            buyTier,
            teamLoadoutValue,
            eventType: "opening_pick",
            weapon,
            position: earlyCoords.pos,
            targetPosition: earlyCoords.target,
            zoneId: earlyZoneId
          });
        } else if (duelRoll > 0.84) {
          survivedEarly = false;
          pushEvent({
            matchId: plan.matchId,
            seriesLabel: plan.seriesLabel,
            mapName: plan.mapName,
            roundNumber: round,
            roundTimeSec: Number((earlyTime + 1.2 + rng() * 1.8).toFixed(1)),
            teamName: team.name,
            opponentName: opp.name,
            playerName: holder.name,
            role: holder.role,
            agentLabel: holder.agent,
            side,
            buyTier,
            teamLoadoutValue,
            eventType: "sniper_death",
            weapon,
            position: earlyCoords.pos,
            zoneId: earlyZoneId
          });
          // Mid-round sniper recovery / save transfer by secondary player
          if (rng() < 0.35) {
            pushEvent({
              matchId: plan.matchId,
              seriesLabel: plan.seriesLabel,
              mapName: plan.mapName,
              roundNumber: round,
              roundTimeSec: Number((earlyTime + 5.5 + rng() * 4.0).toFixed(1)),
              teamName: team.name,
              opponentName: opp.name,
              playerName: holder.name,
              role: holder.role,
              agentLabel: holder.agent,
              side,
              buyTier,
              teamLoadoutValue,
              eventType: "weapon_transfer",
              weapon,
              transferToPlayer: team.secondarySniper.name,
              zoneId: earlyZoneId
            });
          }
        }

        // 4) Mid-round Reposition Hold (20-45s) — dramatic shift from aggressive early peek to passive anchor
        if (survivedEarly && rng() < 0.72) {
          const midTime = Number((23.5 + rng() * 18.0).toFixed(1)); // 23.5s..41.5s
          const midCoords = jitterInsideZone(rng, plan.mapName, midZoneId);

          // Occasional mid-round smoke/flash setup
          if (rng() < 0.28) {
            const leadSec = Number((1.5 + rng() * 2.0).toFixed(1));
            const midUtilCoords = jitterInsideZone(rng, plan.mapName, midZoneId);
            pushEvent({
              matchId: plan.matchId,
              seriesLabel: plan.seriesLabel,
              mapName: plan.mapName,
              roundNumber: round,
              roundTimeSec: Number((midTime - leadSec).toFixed(1)),
              teamName: team.name,
              opponentName: opp.name,
              playerName: team.controller.name,
              role: team.controller.role,
              agentLabel: team.controller.agent,
              side,
              buyTier,
              teamLoadoutValue,
              eventType: "setup_utility_cast",
              utilityType: "smoke",
              position: midUtilCoords.pos,
              zoneId: midZoneId
            });
          }

          pushEvent({
            matchId: plan.matchId,
            seriesLabel: plan.seriesLabel,
            mapName: plan.mapName,
            roundNumber: round,
            roundTimeSec: midTime,
            teamName: team.name,
            opponentName: opp.name,
            playerName: holder.name,
            role: holder.role,
            agentLabel: holder.agent,
            side,
            buyTier,
            teamLoadoutValue,
            eventType: "sniper_hold",
            weapon,
            position: midCoords.pos,
            targetPosition: midCoords.target,
            zoneId: midZoneId
          });

          const midRoll = rng();
          if (midRoll < 0.24) {
            pushEvent({
              matchId: plan.matchId,
              seriesLabel: plan.seriesLabel,
              mapName: plan.mapName,
              roundNumber: round,
              roundTimeSec: Number((midTime + 1.1 + rng() * 1.4).toFixed(1)),
              teamName: team.name,
              opponentName: opp.name,
              playerName: holder.name,
              role: holder.role,
              agentLabel: holder.agent,
              side,
              buyTier,
              teamLoadoutValue,
              eventType: "opening_pick",
              weapon,
              position: midCoords.pos,
              targetPosition: midCoords.target,
              zoneId: midZoneId
            });
          } else if (midRoll > 0.80) {
            survivedEarly = false;
            pushEvent({
              matchId: plan.matchId,
              seriesLabel: plan.seriesLabel,
              mapName: plan.mapName,
              roundNumber: round,
              roundTimeSec: Number((midTime + 1.5 + rng() * 2.0).toFixed(1)),
              teamName: team.name,
              opponentName: opp.name,
              playerName: holder.name,
              role: holder.role,
              agentLabel: holder.agent,
              side,
              buyTier,
              teamLoadoutValue,
              eventType: "sniper_death",
              weapon,
              position: midCoords.pos,
              zoneId: midZoneId
            });
          }
        }

        // 5) Late-round / Retake Hold (45s+)
        if (survivedEarly && rng() < 0.32) {
          const lateTime = Number((48.0 + rng() * 28.0).toFixed(1)); // 48s..76s
          const lateCoords = jitterInsideZone(rng, plan.mapName, lateZoneId);

          pushEvent({
            matchId: plan.matchId,
            seriesLabel: plan.seriesLabel,
            mapName: plan.mapName,
            roundNumber: round,
            roundTimeSec: lateTime,
            teamName: team.name,
            opponentName: opp.name,
            playerName: holder.name,
            role: holder.role,
            agentLabel: holder.agent,
            side,
            buyTier,
            teamLoadoutValue,
            eventType: "sniper_hold",
            weapon,
            position: lateCoords.pos,
            targetPosition: lateCoords.target,
            zoneId: lateZoneId
          });

          if (rng() < 0.22) {
            pushEvent({
              matchId: plan.matchId,
              seriesLabel: plan.seriesLabel,
              mapName: plan.mapName,
              roundNumber: round,
              roundTimeSec: Number((lateTime + 1.4 + rng() * 1.6).toFixed(1)),
              teamName: team.name,
              opponentName: opp.name,
              playerName: holder.name,
              role: holder.role,
              agentLabel: holder.agent,
              side,
              buyTier,
              teamLoadoutValue,
              eventType: "opening_pick",
              weapon,
              position: lateCoords.pos,
              targetPosition: lateCoords.target,
              zoneId: lateZoneId
            });
          }
        }
      }
    }
  }

  const matches: MatchMetadata[] = MATCH_PLANS.map((m) => ({
    matchId: m.matchId,
    seriesLabel: m.seriesLabel,
    mapName: m.mapName,
    totalRounds: m.totalRounds,
    teams: [APEX.name, VANGUARD.name],
    finalScore: m.finalScore,
    playedDate: m.playedDate
  }));

  return {
    schemaVersion: "1.0",
    datasetName: "Fictional Pro Scrim Pack — Apex Horizon vs Vanguard Pulse (9 Matches / 204 Rounds)",
    source: "sample",
    seed,
    generatedAt: "2026-12-18T00:00:00.000Z",
    disclaimer:
      "Fictional Pro Scrim Dataset — Sample Mode. Deterministically generated with SEED=20261218. Original fictional teams/players and schematic tactical geometry; zero Riot Games art assets used.",
    matches,
    events
  };
}

// Execute when run directly via `tsx scripts/generate-sample-data.ts`
const isMain =
  typeof process !== "undefined" &&
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isMain) {
  const dataset = generateSampleDataset(SAMPLE_SEED);
  const outPath = resolve(dirname(fileURLToPath(import.meta.url)), "../public/data/sample-scouting-pack.json");
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(dataset, null, 2)}\n`, "utf-8");

  const totalRounds = dataset.matches.reduce((sum, m) => sum + m.totalRounds, 0);
  const holdCount = dataset.events.filter((e) => e.eventType === "sniper_hold").length;
  const utilCount = dataset.events.filter((e) => e.eventType === "setup_utility_cast").length;
  const transferCount = dataset.events.filter((e) => e.eventType === "weapon_transfer").length;
  console.log(
    `[OpScope] Generated deterministic sample pack (SEED=${SAMPLE_SEED}):\n` +
      `  Matches:   ${dataset.matches.length}\n` +
      `  Rounds:    ${totalRounds}\n` +
      `  Events:    ${dataset.events.length} (holds=${holdCount}, setup_util=${utilCount}, transfers=${transferCount})\n` +
      `  Output:    ${outPath}`
  );
}
