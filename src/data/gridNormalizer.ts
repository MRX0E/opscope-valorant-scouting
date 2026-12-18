import {
  classifyZoneByPosition,
  deriveZoneStance,
  getZoneById,
  normalizeGridCoordinates
} from "./mapZones";
import type {
  BuyTier,
  HeavyWeapon,
  MapName,
  MatchMetadata,
  NormalizedPoint,
  PlayerRole,
  ScoutingDataset,
  ScoutingEvent,
  ScoutingEventType,
  Side,
  UtilityType
} from "./types";

export interface NormalizationResult {
  dataset: ScoutingDataset;
  warnings: string[];
}

const VALID_MAPS = new Set<MapName>(["Ascent", "Bind", "Haven"]);
const VALID_WEAPONS = new Set<HeavyWeapon>(["Operator", "Odin", "Marshal", "Outlaw"]);
const VALID_ROLES = new Set<PlayerRole>(["Duelist", "Initiator", "Controller", "Sentinel"]);
const VALID_SIDES = new Set<Side>(["attack", "defense"]);
const VALID_BUY_TIERS = new Set<BuyTier>(["pistol", "eco", "semi-buy", "force", "full"]);
const VALID_UTILITY = new Set<UtilityType>(["flash", "recon", "smoke", "stun"]);
const VALID_EVENT_TYPES = new Set<ScoutingEventType>([
  "weapon_buy",
  "weapon_transfer",
  "sniper_hold",
  "opening_pick",
  "sniper_death",
  "setup_utility_cast"
]);

function normalizeMapName(raw: unknown): MapName | null {
  if (typeof raw !== "string") return null;
  const lower = raw.trim().toLowerCase();
  if (lower.includes("ascent")) return "Ascent";
  if (lower.includes("bind")) return "Bind";
  if (lower.includes("haven")) return "Haven";
  return VALID_MAPS.has(raw as MapName) ? (raw as MapName) : null;
}

function normalizeWeapon(raw: unknown): HeavyWeapon | undefined {
  if (typeof raw !== "string") return undefined;
  const lower = raw.trim().toLowerCase();
  if (lower.includes("operator") || lower === "op" || lower === "awp") return "Operator";
  if (lower.includes("outlaw")) return "Outlaw";
  if (lower.includes("marshal")) return "Marshal";
  if (lower.includes("odin")) return "Odin";
  return VALID_WEAPONS.has(raw as HeavyWeapon) ? (raw as HeavyWeapon) : undefined;
}

function normalizeRole(raw: unknown, agentLabel?: string): PlayerRole {
  if (typeof raw === "string") {
    const cap = raw.trim().toLowerCase();
    if (cap === "duelist") return "Duelist";
    if (cap === "initiator") return "Initiator";
    if (cap === "controller") return "Controller";
    if (cap === "sentinel") return "Sentinel";
    if (VALID_ROLES.has(raw as PlayerRole)) return raw as PlayerRole;
  }
  const agent = (agentLabel ?? "").toLowerCase();
  if (["jett", "raze", "reyna", "yoru", "neon", "iso", "phoenix"].some((a) => agent.includes(a))) {
    return "Duelist";
  }
  if (["sova", "fade", "skye", "breach", "kayo", "kay/o", "gekko"].some((a) => agent.includes(a))) {
    return "Initiator";
  }
  if (["omen", "brimstone", "viper", "astra", "harbor", "clove"].some((a) => agent.includes(a))) {
    return "Controller";
  }
  return "Sentinel";
}

function normalizeSide(raw: unknown): Side {
  if (typeof raw === "string") {
    const lower = raw.trim().toLowerCase();
    if (lower.startsWith("att") || lower === "t" || lower === "offense") return "attack";
    if (lower.startsWith("def") || lower === "ct") return "defense";
    if (VALID_SIDES.has(raw as Side)) return raw as Side;
  }
  return "defense";
}

function deriveBuyTier(rawTier: unknown, roundNumber: number, loadoutValue: number): BuyTier {
  if (typeof rawTier === "string") {
    const lower = rawTier.trim().toLowerCase();
    if (lower === "pistol") return "pistol";
    if (lower === "eco" || lower === "save" || lower === "thrifty") return "eco";
    if (lower === "semi-buy" || lower === "semi" || lower === "half-buy" || lower === "half") {
      return "semi-buy";
    }
    if (lower === "force" || lower === "force-buy") return "force";
    if (lower === "full" || lower === "full-buy") return "full";
    if (VALID_BUY_TIERS.has(rawTier as BuyTier)) return rawTier as BuyTier;
  }
  if (roundNumber === 1 || roundNumber === 13) return "pistol";
  if (loadoutValue >= 19000) return "full";
  if (loadoutValue >= 13500) return "semi-buy";
  if (loadoutValue >= 9500) return "force";
  return "eco";
}

function normalizeUtilityType(raw: unknown, abilityName?: unknown): UtilityType | undefined {
  const candidate = typeof raw === "string" ? raw : typeof abilityName === "string" ? abilityName : "";
  const lower = candidate.trim().toLowerCase();
  if (!lower) return undefined;
  if (VALID_UTILITY.has(lower as UtilityType)) return lower as UtilityType;
  if (
    lower.includes("recon") ||
    lower.includes("haunt") ||
    lower.includes("dart") ||
    lower.includes("drone") ||
    lower.includes("eye") ||
    lower.includes("knife") ||
    lower.includes("zero/point") ||
    lower.includes("prowler")
  ) {
    return "recon";
  }
  if (
    lower.includes("flash") ||
    lower.includes("paranoia") ||
    lower.includes("blind") ||
    lower.includes("leer") ||
    lower.includes("dizzy") ||
    lower.includes("guiding light")
  ) {
    return "flash";
  }
  if (
    lower.includes("smoke") ||
    lower.includes("dark cover") ||
    lower.includes("sky smoke") ||
    lower.includes("nebula") ||
    lower.includes("cloudburst") ||
    lower.includes("screen") ||
    lower.includes("ruse")
  ) {
    return "smoke";
  }
  if (
    lower.includes("stun") ||
    lower.includes("fault line") ||
    lower.includes("nova") ||
    lower.includes("concuss") ||
    lower.includes("seize") ||
    lower.includes("relay bolt")
  ) {
    return "stun";
  }
  return undefined;
}

function normalizePoint(
  mapName: MapName,
  raw: unknown
): NormalizedPoint | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const rec = raw as Record<string, unknown>;
  const x = typeof rec.x === "number" ? rec.x : Number(rec.x);
  const y = typeof rec.y === "number" ? rec.y : Number(rec.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
  // Already normalized [0, 1]
  if (x >= 0 && x <= 1 && y >= 0 && y <= 1) {
    return { x: Number(x.toFixed(4)), y: Number(y.toFixed(4)) };
  }
  // Raw GRID world coordinates -> clamp and map to [0, 1]
  return normalizeGridCoordinates(mapName, x, y);
}

function clampNumber(val: unknown, fallback: number, min: number, max: number): number {
  const n = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function buildMatchesFromEvents(events: ScoutingEvent[], existingMatches?: unknown): MatchMetadata[] {
  if (Array.isArray(existingMatches) && existingMatches.length > 0) {
    const valid: MatchMetadata[] = [];
    for (const m of existingMatches) {
      if (!m || typeof m !== "object") continue;
      const rec = m as Record<string, unknown>;
      const mapName = normalizeMapName(rec.mapName);
      if (!mapName || typeof rec.matchId !== "string") continue;
      const teamsRaw = Array.isArray(rec.teams) ? rec.teams.map(String) : [];
      const teams: [string, string] = [
        teamsRaw[0] || "Team Alpha",
        teamsRaw[1] || "Team Beta"
      ];
      valid.push({
        matchId: rec.matchId,
        seriesLabel: typeof rec.seriesLabel === "string" ? rec.seriesLabel : rec.matchId,
        mapName,
        totalRounds: Math.max(1, Math.round(clampNumber(rec.totalRounds, 20, 1, 60))),
        teams,
        finalScore: typeof rec.finalScore === "string" ? rec.finalScore : "Imported",
        playedDate: typeof rec.playedDate === "string" ? rec.playedDate : "2026-12-01"
      });
    }
    if (valid.length > 0) return valid;
  }

  const byMatch = new Map<
    string,
    { seriesLabel: string; mapName: MapName; maxRound: number; teams: Set<string> }
  >();
  for (const ev of events) {
    let entry = byMatch.get(ev.matchId);
    if (!entry) {
      entry = {
        seriesLabel: ev.seriesLabel,
        mapName: ev.mapName,
        maxRound: ev.roundNumber,
        teams: new Set<string>()
      };
      byMatch.set(ev.matchId, entry);
    }
    entry.maxRound = Math.max(entry.maxRound, ev.roundNumber);
    entry.teams.add(ev.teamName);
    if (ev.opponentName) entry.teams.add(ev.opponentName);
  }

  return Array.from(byMatch.entries()).map(([matchId, info]) => {
    const teamList = Array.from(info.teams);
    return {
      matchId,
      seriesLabel: info.seriesLabel,
      mapName: info.mapName,
      totalRounds: Math.max(1, info.maxRound),
      teams: [teamList[0] ?? "Team A", teamList[1] ?? "Team B"],
      finalScore: `${info.maxRound}r snapshot`,
      playedDate: "Imported"
    };
  });
}

function mapRawGridEventType(rawType: unknown): ScoutingEventType | null {
  if (typeof rawType !== "string") return null;
  if (VALID_EVENT_TYPES.has(rawType as ScoutingEventType)) {
    return rawType as ScoutingEventType;
  }
  const lower = rawType.trim().toLowerCase();
  if (lower.includes("purchase") || lower.includes("bought") || lower.includes("buy")) {
    return "weapon_buy";
  }
  if (lower.includes("drop") || lower.includes("transfer") || lower.includes("pickup") || lower.includes("pickedup")) {
    return "weapon_transfer";
  }
  if (lower.includes("ability") || lower.includes("utility") || lower.includes("cast")) {
    return "setup_utility_cast";
  }
  if (lower.includes("killed") || lower.includes("first-blood") || lower.includes("opening")) {
    return "opening_pick";
  }
  if (lower.includes("death") || lower.includes("died")) {
    return "sniper_death";
  }
  if (lower.includes("hold") || lower.includes("position") || lower.includes("peek") || lower.includes("scoped")) {
    return "sniper_hold";
  }
  return null;
}

/**
 * Pure-function normalizer that transforms either:
 * 1) An OpScope normalized snapshot JSON, or
 * 2) Raw GRID Open Access Series State / Series Events JSON payloads
 * into a validated, deterministic ScoutingDataset tagged source: "grid" (or preserved source).
 */
export function normalizeGridPayload(
  payload: unknown,
  options: { forceSource?: "sample" | "grid"; datasetName?: string } = {}
): NormalizationResult {
  const warnings: string[] = [];
  if (!payload || typeof payload !== "object") {
    throw new Error("Invalid snapshot payload: expected a JSON object or event array.");
  }

  const root = payload as Record<string, unknown>;
  const targetSource: "sample" | "grid" =
    options.forceSource ?? (root.source === "sample" ? "sample" : "grid");

  // Extract raw event candidates from either OpScope format, GRID events array, or GRID seriesState
  let rawEvents: unknown[] = [];
  let defaultSeriesLabel =
    typeof root.seriesLabel === "string"
      ? root.seriesLabel
      : typeof root.seriesId === "string"
        ? `GRID-${root.seriesId}`
        : "GRID-IMPORT";
  let defaultMapName = normalizeMapName(root.mapName);
  let defaultMatchId =
    typeof root.matchId === "string"
      ? root.matchId
      : typeof root.seriesId === "string"
        ? `GRID-${root.seriesId}-M1`
        : "GRID-MATCH-1";

  if (Array.isArray(payload)) {
    rawEvents = payload;
  } else if (Array.isArray(root.events)) {
    rawEvents = root.events;
  } else if (Array.isArray(root.seriesEvents)) {
    rawEvents = root.seriesEvents;
  } else if (root.seriesState && typeof root.seriesState === "object") {
    const ss = root.seriesState as Record<string, unknown>;
    defaultSeriesLabel = typeof ss.id === "string" ? `GRID-${ss.id}` : defaultSeriesLabel;
    const games = Array.isArray(ss.games) ? ss.games : [];
    for (let gIdx = 0; gIdx < games.length; gIdx++) {
      const game = games[gIdx] as Record<string, unknown>;
      const gMap = normalizeMapName((game.map as Record<string, unknown> | undefined)?.name ?? game.mapName);
      const gMatchId = typeof game.id === "string" ? `GRID-${game.id}` : `${defaultSeriesLabel}-G${gIdx + 1}`;
      const gEvents = Array.isArray(game.events) ? game.events : [];
      for (const ge of gEvents) {
        if (ge && typeof ge === "object") {
          rawEvents.push({
            ...(ge as Record<string, unknown>),
            matchId: (ge as Record<string, unknown>).matchId ?? gMatchId,
            mapName: (ge as Record<string, unknown>).mapName ?? gMap ?? defaultMapName ?? "Ascent",
            seriesLabel: (ge as Record<string, unknown>).seriesLabel ?? defaultSeriesLabel
          });
        }
      }
    }
  } else {
    throw new Error(
      "Unrecognized JSON structure: expected `events[]`, `seriesEvents[]`, `seriesState.games[]`, or a JSON array of GRID events."
    );
  }

  const normalizedEvents: ScoutingEvent[] = [];
  const holdKeysPresent = new Set<string>();

  for (let i = 0; i < rawEvents.length; i++) {
    const item = rawEvents[i];
    if (!item || typeof item !== "object") {
      warnings.push(`Skipped non-object event at index ${i}.`);
      continue;
    }
    const r = item as Record<string, unknown>;

    const actor = (r.actor && typeof r.actor === "object" ? r.actor : {}) as Record<string, unknown>;
    const target = (r.target && typeof r.target === "object" ? r.target : {}) as Record<string, unknown>;
    const mapName = normalizeMapName(r.mapName ?? r.map ?? defaultMapName);
    if (!mapName) {
      warnings.push(`Skipped event ${i}: unsupported or missing mapName (${String(r.mapName ?? r.map)}).`);
      continue;
    }

    const eventType = mapRawGridEventType(r.eventType ?? r.type);
    if (!eventType) {
      warnings.push(`Skipped event ${i}: unrecognized event type "${String(r.eventType ?? r.type)}".`);
      continue;
    }

    const matchId =
      typeof r.matchId === "string" && r.matchId.trim()
        ? r.matchId.trim()
        : defaultMatchId;
    const seriesLabel =
      typeof r.seriesLabel === "string" && r.seriesLabel.trim()
        ? r.seriesLabel.trim()
        : defaultSeriesLabel;
    const roundNumber = Math.round(clampNumber(r.roundNumber ?? r.round ?? 1, 1, 1, 60));
    const roundTimeSec = Number(clampNumber(r.roundTimeSec ?? r.clockSec ?? r.timeSec ?? 12, 12, 0, 140).toFixed(1));

    const teamName =
      typeof r.teamName === "string" && r.teamName.trim()
        ? r.teamName.trim()
        : typeof actor.teamName === "string" && actor.teamName.trim()
          ? actor.teamName.trim()
          : "Imported Team";
    const opponentName =
      typeof r.opponentName === "string" && r.opponentName.trim()
        ? r.opponentName.trim()
        : typeof target.teamName === "string" && target.teamName.trim()
          ? target.teamName.trim()
          : "Opponent";
    const playerName =
      typeof r.playerName === "string" && r.playerName.trim()
        ? r.playerName.trim()
        : typeof actor.name === "string" && actor.name.trim()
          ? actor.name.trim()
          : "Unknown Player";
    const agentLabel =
      typeof r.agentLabel === "string" && r.agentLabel.trim()
        ? r.agentLabel.trim()
        : typeof actor.character === "string" && actor.character.trim()
          ? actor.character.trim()
          : "Agent";
    const role = normalizeRole(r.role ?? actor.role, agentLabel);
    const side = normalizeSide(r.side ?? actor.side);
    const teamLoadoutValue = Math.round(clampNumber(r.teamLoadoutValue ?? r.loadoutValue ?? 21000, 21000, 0, 40000));
    const buyTier = deriveBuyTier(r.buyTier, roundNumber, teamLoadoutValue);

    const weapon = normalizeWeapon(r.weapon ?? r.itemName ?? (r.item as Record<string, unknown> | undefined)?.name);
    const utilityType = normalizeUtilityType(r.utilityType, r.abilityName ?? r.ability);
    const transferToPlayer =
      typeof r.transferToPlayer === "string" && r.transferToPlayer.trim()
        ? r.transferToPlayer.trim()
        : typeof target.name === "string" && target.name.trim() && eventType === "weapon_transfer"
          ? target.name.trim()
          : undefined;

    // Filter out non-heavy weapon buys/transfers in raw GRID streams
    if ((eventType === "weapon_buy" || eventType === "weapon_transfer") && !weapon) {
      warnings.push(`Skipped event ${i}: ${eventType} missing tracked heavy weapon.`);
      continue;
    }
    if (eventType === "setup_utility_cast" && !utilityType) {
      warnings.push(`Skipped event ${i}: setup_utility_cast missing recognized utilityType.`);
      continue;
    }

    const pos = normalizePoint(mapName, r.position ?? actor.position);
    const targetPos = normalizePoint(mapName, r.targetPosition ?? target.position);

    // Deterministic zone + stance classification
    const existingZone = typeof r.zoneId === "string" ? getZoneById(mapName, r.zoneId) : undefined;
    const classifiedZone = existingZone ?? (pos ? classifyZoneByPosition(mapName, pos) : undefined);
    const fallbackZone = classifiedZone ?? classifyZoneByPosition(mapName, { x: 0.5, y: 0.5 });

    const finalPosition: NormalizedPoint | undefined =
      pos ??
      (eventType === "sniper_hold" ||
      eventType === "opening_pick" ||
      eventType === "sniper_death" ||
      eventType === "setup_utility_cast"
        ? { ...fallbackZone.anchor }
        : undefined);

    const finalTargetPos: NormalizedPoint | undefined =
      targetPos ??
      (eventType === "sniper_hold" || eventType === "opening_pick"
        ? { ...fallbackZone.defaultSightTarget }
        : undefined);

    const eventId =
      typeof r.eventId === "string" && r.eventId.trim()
        ? r.eventId.trim()
        : `${matchId}-R${roundNumber}-E${i + 1}`;

    const ev: ScoutingEvent = {
      eventId,
      matchId,
      seriesLabel,
      mapName,
      roundNumber,
      roundTimeSec,
      teamName,
      opponentName,
      playerName,
      role,
      agentLabel,
      side,
      buyTier,
      teamLoadoutValue,
      eventType,
      ...(weapon ? { weapon } : {}),
      ...(transferToPlayer ? { transferToPlayer } : {}),
      ...(utilityType ? { utilityType } : {}),
      ...(finalPosition ? { position: finalPosition } : {}),
      ...(finalTargetPos ? { targetPosition: finalTargetPos } : {}),
      zoneId: fallbackZone.id,
      zoneLabel: fallbackZone.label,
      stance: deriveZoneStance(mapName, fallbackZone.id),
      source: targetSource
    };

    if (ev.eventType === "sniper_hold") {
      holdKeysPresent.add(`${ev.matchId}:${ev.roundNumber}:${ev.playerName}:${ev.zoneId}`);
    }

    normalizedEvents.push(ev);
  }

  // If raw GRID kill-stream events include opening_pick with a heavy weapon but no paired sniper_hold,
  // synthesize a paired sniper_hold at that exact location so kill-only snapshots plot seamlessly.
  const synthesizedHolds: ScoutingEvent[] = [];
  for (const ev of normalizedEvents) {
    if (ev.eventType === "opening_pick" && ev.weapon && ev.position) {
      const key = `${ev.matchId}:${ev.roundNumber}:${ev.playerName}:${ev.zoneId}`;
      if (!holdKeysPresent.has(key)) {
        holdKeysPresent.add(key);
        synthesizedHolds.push({
          ...ev,
          eventId: `${ev.eventId}-hold`,
          eventType: "sniper_hold",
          roundTimeSec: Math.max(0.5, Number((ev.roundTimeSec - 0.8).toFixed(1)))
        });
      }
    }
  }

  const allEvents = [...normalizedEvents, ...synthesizedHolds].sort((a, b) => {
    if (a.matchId !== b.matchId) return a.matchId.localeCompare(b.matchId);
    if (a.roundNumber !== b.roundNumber) return a.roundNumber - b.roundNumber;
    return a.roundTimeSec - b.roundTimeSec;
  });

  if (allEvents.length === 0) {
    throw new Error("No valid VALORANT scouting events found in the provided JSON snapshot.");
  }

  const matches = buildMatchesFromEvents(allEvents, root.matches);

  const dataset: ScoutingDataset = {
    schemaVersion: "1.0",
    datasetName:
      options.datasetName ??
      (typeof root.datasetName === "string" && root.datasetName.trim()
        ? root.datasetName.trim()
        : targetSource === "grid"
          ? "Imported GRID Snapshot"
          : "OpScope Tactical Sample Pack"),
    source: targetSource,
    ...(typeof root.seed === "number" ? { seed: root.seed } : {}),
    generatedAt:
      typeof root.generatedAt === "string"
        ? root.generatedAt
        : new Date().toISOString(),
    disclaimer:
      targetSource === "grid"
        ? "Normalized locally in browser memory from an imported GRID JSON snapshot. Zero API keys transmitted."
        : typeof root.disclaimer === "string"
          ? root.disclaimer
          : "Fictional Pro Scrim Dataset — Sample Mode. Deterministic synthetic data; no Riot Games assets used.",
    matches,
    events: allEvents
  };

  return { dataset, warnings };
}
