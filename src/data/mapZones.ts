import type { MapName, NormalizedPoint, StanceTag } from "./types";

export interface RectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SchematicFeature {
  kind: "site" | "corridor" | "cover" | "spawn" | "teleporter";
  label?: string;
  rect: RectBox;
  /** Optional arrow endpoint for Bind teleporter links */
  linkTo?: NormalizedPoint;
}

export interface ZoneDefinition {
  id: string;
  mapName: MapName;
  label: string;
  shortLabel: string;
  bounds: RectBox;
  anchor: NormalizedPoint;
  defaultSightTarget: NormalizedPoint;
  stance: StanceTag;
  rationale: string;
}

export interface MapBlueprint {
  mapName: MapName;
  subtitle: string;
  /** Schematic world bounds used when normalizing raw GRID game coordinates */
  gridWorldBounds: { minX: number; maxX: number; minY: number; maxY: number };
  features: SchematicFeature[];
  zones: ZoneDefinition[];
}

export const MAP_BLUEPRINTS: Record<MapName, MapBlueprint> = {
  Ascent: {
    mapName: "Ascent",
    subtitle: "2-Site Open Mid Control Schematic",
    gridWorldBounds: { minX: -5200, maxX: 6800, minY: -10200, maxY: 1800 },
    features: [
      { kind: "spawn", label: "DEF SPAWN", rect: { x: 0.37, y: 0.05, w: 0.26, h: 0.09 } },
      { kind: "spawn", label: "ATK SPAWN", rect: { x: 0.35, y: 0.87, w: 0.30, h: 0.08 } },
      // B Site & lanes (Left)
      { kind: "site", label: "B SITE", rect: { x: 0.11, y: 0.20, w: 0.20, h: 0.22 } },
      { kind: "corridor", label: "B MAIN", rect: { x: 0.12, y: 0.44, w: 0.15, h: 0.32 } },
      { kind: "corridor", label: "MARKET", rect: { x: 0.32, y: 0.26, w: 0.12, h: 0.20 } },
      // Mid (Center)
      { kind: "corridor", label: "MID ARCH", rect: { x: 0.45, y: 0.34, w: 0.12, h: 0.18 } },
      { kind: "corridor", label: "MID COURTYARD", rect: { x: 0.41, y: 0.53, w: 0.20, h: 0.24 } },
      // A Site & lanes (Right)
      { kind: "site", label: "A SITE", rect: { x: 0.69, y: 0.22, w: 0.20, h: 0.22 } },
      { kind: "corridor", label: "A TREE", rect: { x: 0.58, y: 0.28, w: 0.10, h: 0.18 } },
      { kind: "corridor", label: "A MAIN", rect: { x: 0.72, y: 0.45, w: 0.15, h: 0.32 } },
      { kind: "corridor", label: "CT LINK", rect: { x: 0.28, y: 0.14, w: 0.44, h: 0.07 } },
      // Schematic cover blocks (not to scale)
      { kind: "cover", rect: { x: 0.76, y: 0.30, w: 0.06, h: 0.05 } },
      { kind: "cover", rect: { x: 0.18, y: 0.29, w: 0.06, h: 0.06 } },
      { kind: "cover", rect: { x: 0.48, y: 0.61, w: 0.05, h: 0.04 } },
      { kind: "cover", rect: { x: 0.72, y: 0.53, w: 0.04, h: 0.03 } }
    ],
    zones: [
      {
        id: "A_MAIN_CHOKE",
        mapName: "Ascent",
        label: "A Main Choke",
        shortLabel: "A Main",
        bounds: { x: 0.71, y: 0.46, w: 0.17, h: 0.17 },
        anchor: { x: 0.79, y: 0.52 },
        defaultSightTarget: { x: 0.79, y: 0.72 },
        stance: "aggressive",
        rationale: "Forward barrier line contest directly into A Lobby sightline"
      },
      {
        id: "A_RAFTERS",
        mapName: "Ascent",
        label: "A Rafters / Heaven",
        shortLabel: "A Rafters",
        bounds: { x: 0.69, y: 0.17, w: 0.20, h: 0.13 },
        anchor: { x: 0.79, y: 0.23 },
        defaultSightTarget: { x: 0.78, y: 0.46 },
        stance: "passive",
        rationale: "Elevated fallback anchor holding site crossfire after early info"
      },
      {
        id: "A_TREE_GARDEN",
        mapName: "Ascent",
        label: "A Tree / Catwalk",
        shortLabel: "A Tree",
        bounds: { x: 0.57, y: 0.28, w: 0.12, h: 0.18 },
        anchor: { x: 0.63, y: 0.36 },
        defaultSightTarget: { x: 0.53, y: 0.50 },
        stance: "passive",
        rationale: "Mid-to-A connector anchor and primary initiator recon pocket"
      },
      {
        id: "A_LOBBY_WINE",
        mapName: "Ascent",
        label: "A Lobby / Wine",
        shortLabel: "A Lobby",
        bounds: { x: 0.70, y: 0.64, w: 0.19, h: 0.18 },
        anchor: { x: 0.79, y: 0.73 },
        defaultSightTarget: { x: 0.79, y: 0.50 },
        stance: "aggressive",
        rationale: "Deep A Lobby duel pocket contesting main barrier control"
      },
      {
        id: "MID_ARCH",
        mapName: "Ascent",
        label: "Mid Arch / Link",
        shortLabel: "Mid Arch",
        bounds: { x: 0.44, y: 0.34, w: 0.13, h: 0.18 },
        anchor: { x: 0.50, y: 0.43 },
        defaultSightTarget: { x: 0.50, y: 0.64 },
        stance: "aggressive",
        rationale: "Early mid-lane opening pick line toward Top Mid"
      },
      {
        id: "MID_MARKET",
        mapName: "Ascent",
        label: "Mid Market",
        shortLabel: "Market",
        bounds: { x: 0.31, y: 0.25, w: 0.13, h: 0.20 },
        anchor: { x: 0.37, y: 0.34 },
        defaultSightTarget: { x: 0.48, y: 0.54 },
        stance: "passive",
        rationale: "Protected mid-to-B crossfire anchor guarding courtyard splits"
      },
      {
        id: "MID_COURTYARD",
        mapName: "Ascent",
        label: "Mid Courtyard",
        shortLabel: "Mid Court",
        bounds: { x: 0.40, y: 0.53, w: 0.21, h: 0.23 },
        anchor: { x: 0.51, y: 0.64 },
        defaultSightTarget: { x: 0.50, y: 0.42 },
        stance: "aggressive",
        rationale: "Open mid duel space contesting Catwalk and Arch"
      },
      {
        id: "B_MAIN_CHOKE",
        mapName: "Ascent",
        label: "B Main Choke",
        shortLabel: "B Main",
        bounds: { x: 0.11, y: 0.45, w: 0.17, h: 0.20 },
        anchor: { x: 0.19, y: 0.53 },
        defaultSightTarget: { x: 0.19, y: 0.73 },
        stance: "aggressive",
        rationale: "Forward B Main line contesting attacker entry before 20s"
      },
      {
        id: "B_BACK_BOATHOUSE",
        mapName: "Ascent",
        label: "B Back / Boathouse",
        shortLabel: "B Back",
        bounds: { x: 0.10, y: 0.18, w: 0.21, h: 0.24 },
        anchor: { x: 0.19, y: 0.26 },
        defaultSightTarget: { x: 0.20, y: 0.48 },
        stance: "passive",
        rationale: "Deep site anchor holding B Lane choke safely"
      },
      {
        id: "CT_LINK_RETAKE",
        mapName: "Ascent",
        label: "CT Link / Spawn",
        shortLabel: "CT Retake",
        bounds: { x: 0.33, y: 0.08, w: 0.34, h: 0.13 },
        anchor: { x: 0.50, y: 0.14 },
        defaultSightTarget: { x: 0.66, y: 0.26 },
        stance: "retake",
        rationale: "Late-round cross-map rotation and post-plant retake corridor"
      }
    ]
  },

  Bind: {
    mapName: "Bind",
    subtitle: "2-Site Teleporter Split Schematic",
    gridWorldBounds: { minX: -2000, maxX: 11200, minY: -6500, maxY: 6500 },
    features: [
      { kind: "spawn", label: "DEF SPAWN", rect: { x: 0.38, y: 0.05, w: 0.24, h: 0.08 } },
      { kind: "spawn", label: "ATK SPAWN", rect: { x: 0.36, y: 0.87, w: 0.28, h: 0.08 } },
      // B Site & lanes (Left)
      { kind: "site", label: "B SITE", rect: { x: 0.12, y: 0.22, w: 0.22, h: 0.20 } },
      { kind: "corridor", label: "B LONG", rect: { x: 0.09, y: 0.44, w: 0.13, h: 0.34 } },
      { kind: "corridor", label: "HOOKAH", rect: { x: 0.27, y: 0.44, w: 0.15, h: 0.22 } },
      { kind: "corridor", label: "ELBOW", rect: { x: 0.34, y: 0.20, w: 0.10, h: 0.18 } },
      // A Site & lanes (Right)
      { kind: "site", label: "A SITE", rect: { x: 0.64, y: 0.22, w: 0.22, h: 0.20 } },
      { kind: "corridor", label: "LAMPS", rect: { x: 0.52, y: 0.28, w: 0.11, h: 0.16 } },
      { kind: "corridor", label: "A SHORT", rect: { x: 0.54, y: 0.45, w: 0.16, h: 0.30 } },
      { kind: "corridor", label: "SHOWERS", rect: { x: 0.78, y: 0.44, w: 0.13, h: 0.32 } },
      { kind: "corridor", label: "CT LINK", rect: { x: 0.26, y: 0.13, w: 0.48, h: 0.07 } },
      // Schematic teleporter relays
      { kind: "teleporter", label: "TP A→B", rect: { x: 0.55, y: 0.56, w: 0.06, h: 0.05 }, linkTo: { x: 0.33, y: 0.65 } },
      { kind: "teleporter", label: "TP B→A", rect: { x: 0.11, y: 0.50, w: 0.05, h: 0.05 }, linkTo: { x: 0.76, y: 0.68 } },
      // Schematic cover
      { kind: "cover", rect: { x: 0.72, y: 0.30, w: 0.06, h: 0.06 } },
      { kind: "cover", rect: { x: 0.20, y: 0.29, w: 0.06, h: 0.05 } }
    ],
    zones: [
      {
        id: "B_LONG_ELBOW",
        mapName: "Bind",
        label: "B Long Choke",
        shortLabel: "B Long",
        bounds: { x: 0.08, y: 0.44, w: 0.15, h: 0.28 },
        anchor: { x: 0.15, y: 0.54 },
        defaultSightTarget: { x: 0.15, y: 0.75 },
        stance: "aggressive",
        rationale: "Long-range opening sniper duel line down B Garden"
      },
      {
        id: "B_HOOKAH_WINDOW",
        mapName: "Bind",
        label: "B Hookah / Window",
        shortLabel: "Hookah",
        bounds: { x: 0.26, y: 0.44, w: 0.16, h: 0.22 },
        anchor: { x: 0.34, y: 0.52 },
        defaultSightTarget: { x: 0.33, y: 0.69 },
        stance: "aggressive",
        rationale: "Close-mid contest contesting Hookah entry control"
      },
      {
        id: "B_HALL_BACK",
        mapName: "Bind",
        label: "B Hall / Back Site",
        shortLabel: "B Back",
        bounds: { x: 0.11, y: 0.16, w: 0.22, h: 0.22 },
        anchor: { x: 0.21, y: 0.25 },
        defaultSightTarget: { x: 0.17, y: 0.46 },
        stance: "passive",
        rationale: "Safe deep anchor watching B Long and Hookah drop"
      },
      {
        id: "B_ELBOW_ANCHOR",
        mapName: "Bind",
        label: "B Elbow Anchor",
        shortLabel: "B Elbow",
        bounds: { x: 0.34, y: 0.19, w: 0.12, h: 0.20 },
        anchor: { x: 0.39, y: 0.28 },
        defaultSightTarget: { x: 0.26, y: 0.35 },
        stance: "passive",
        rationale: "Crossfire fallback pocket locking B site plant lanes"
      },
      {
        id: "A_SHORT_CUBBY",
        mapName: "Bind",
        label: "A Short / Cubby",
        shortLabel: "A Short",
        bounds: { x: 0.53, y: 0.45, w: 0.18, h: 0.24 },
        anchor: { x: 0.62, y: 0.54 },
        defaultSightTarget: { x: 0.62, y: 0.74 },
        stance: "aggressive",
        rationale: "Forward A Short barrier line punishing early attacker defaults"
      },
      {
        id: "A_SHOWERS_CHOKE",
        mapName: "Bind",
        label: "A Showers Choke",
        shortLabel: "Showers",
        bounds: { x: 0.77, y: 0.44, w: 0.15, h: 0.26 },
        anchor: { x: 0.84, y: 0.53 },
        defaultSightTarget: { x: 0.84, y: 0.72 },
        stance: "aggressive",
        rationale: "Forward orb-lane duel contesting Showers entrance"
      },
      {
        id: "A_LAMPS_UHALL",
        mapName: "Bind",
        label: "A Lamps / U-Hall",
        shortLabel: "A Lamps",
        bounds: { x: 0.51, y: 0.26, w: 0.13, h: 0.18 },
        anchor: { x: 0.58, y: 0.35 },
        defaultSightTarget: { x: 0.64, y: 0.50 },
        stance: "passive",
        rationale: "Contained U-Hall pivot holding A Short crossfire"
      },
      {
        id: "A_HEAVEN_BACK",
        mapName: "Bind",
        label: "A Back Site / Heaven",
        shortLabel: "A Heaven",
        bounds: { x: 0.65, y: 0.18, w: 0.21, h: 0.22 },
        anchor: { x: 0.75, y: 0.26 },
        defaultSightTarget: { x: 0.66, y: 0.46 },
        stance: "passive",
        rationale: "Elevated fallback anchor watching Truck and Showers exit"
      },
      {
        id: "CT_SPAWN_RETAKE",
        mapName: "Bind",
        label: "CT Link / Retake",
        shortLabel: "CT Retake",
        bounds: { x: 0.34, y: 0.08, w: 0.32, h: 0.13 },
        anchor: { x: 0.50, y: 0.14 },
        defaultSightTarget: { x: 0.68, y: 0.25 },
        stance: "retake",
        rationale: "Late-round cross-site rotation and retake staging lane"
      }
    ]
  },

  Haven: {
    mapName: "Haven",
    subtitle: "3-Site Extended Rotation Schematic",
    gridWorldBounds: { minX: -4800, maxX: 8200, minY: -12000, maxY: 1600 },
    features: [
      { kind: "spawn", label: "DEF SPAWN", rect: { x: 0.38, y: 0.05, w: 0.24, h: 0.08 } },
      { kind: "spawn", label: "ATK SPAWN", rect: { x: 0.35, y: 0.87, w: 0.30, h: 0.08 } },
      // C Site (Left)
      { kind: "site", label: "C SITE", rect: { x: 0.09, y: 0.22, w: 0.18, h: 0.20 } },
      { kind: "corridor", label: "C LONG", rect: { x: 0.09, y: 0.44, w: 0.12, h: 0.34 } },
      { kind: "corridor", label: "GARAGE", rect: { x: 0.26, y: 0.38, w: 0.13, h: 0.24 } },
      // B Site (Center)
      { kind: "site", label: "B SITE", rect: { x: 0.42, y: 0.24, w: 0.16, h: 0.18 } },
      { kind: "corridor", label: "MID WINDOW", rect: { x: 0.42, y: 0.44, w: 0.16, h: 0.26 } },
      // A Site (Right)
      { kind: "site", label: "A SITE", rect: { x: 0.72, y: 0.22, w: 0.19, h: 0.20 } },
      { kind: "corridor", label: "A SHORT", rect: { x: 0.61, y: 0.44, w: 0.13, h: 0.26 } },
      { kind: "corridor", label: "A LONG", rect: { x: 0.78, y: 0.44, w: 0.13, h: 0.34 } },
      { kind: "corridor", label: "CT LINK", rect: { x: 0.22, y: 0.13, w: 0.56, h: 0.07 } },
      // Cover blocks
      { kind: "cover", rect: { x: 0.15, y: 0.30, w: 0.06, h: 0.05 } },
      { kind: "cover", rect: { x: 0.48, y: 0.30, w: 0.04, h: 0.06 } },
      { kind: "cover", rect: { x: 0.79, y: 0.30, w: 0.05, h: 0.05 } }
    ],
    zones: [
      {
        id: "C_LONG_CUBBY",
        mapName: "Haven",
        label: "C Long Cubby",
        shortLabel: "C Long",
        bounds: { x: 0.08, y: 0.44, w: 0.14, h: 0.30 },
        anchor: { x: 0.15, y: 0.54 },
        defaultSightTarget: { x: 0.15, y: 0.76 },
        stance: "aggressive",
        rationale: "Signature long-lane sniper contest on C barrier drop"
      },
      {
        id: "C_GARAGE_DOORS",
        mapName: "Haven",
        label: "Garage / Double Doors",
        shortLabel: "Garage",
        bounds: { x: 0.25, y: 0.37, w: 0.15, h: 0.25 },
        anchor: { x: 0.32, y: 0.47 },
        defaultSightTarget: { x: 0.33, y: 0.65 },
        stance: "passive",
        rationale: "Tight connector hold guarding C-split pressure"
      },
      {
        id: "C_BACK_LOGS",
        mapName: "Haven",
        label: "C Back / Logs",
        shortLabel: "C Back",
        bounds: { x: 0.08, y: 0.18, w: 0.19, h: 0.23 },
        anchor: { x: 0.17, y: 0.27 },
        defaultSightTarget: { x: 0.16, y: 0.48 },
        stance: "passive",
        rationale: "Deep site crossfire fallback off C Long choke"
      },
      {
        id: "MID_WINDOW",
        mapName: "Haven",
        label: "Mid Window",
        shortLabel: "Mid Win",
        bounds: { x: 0.41, y: 0.43, w: 0.18, h: 0.26 },
        anchor: { x: 0.50, y: 0.52 },
        defaultSightTarget: { x: 0.50, y: 0.72 },
        stance: "aggressive",
        rationale: "Early mid-courtyard pick angle punishing Grass/Window defaults"
      },
      {
        id: "B_SITE_PILLAR",
        mapName: "Haven",
        label: "B Site / Gong",
        shortLabel: "B Site",
        bounds: { x: 0.41, y: 0.22, w: 0.18, h: 0.20 },
        anchor: { x: 0.50, y: 0.31 },
        defaultSightTarget: { x: 0.50, y: 0.49 },
        stance: "passive",
        rationale: "Central anchor pivoting rapidly between A and C links"
      },
      {
        id: "A_LONG_RAMP",
        mapName: "Haven",
        label: "A Long Ramp",
        shortLabel: "A Long",
        bounds: { x: 0.77, y: 0.44, w: 0.15, h: 0.30 },
        anchor: { x: 0.84, y: 0.54 },
        defaultSightTarget: { x: 0.84, y: 0.75 },
        stance: "aggressive",
        rationale: "Forward A Long duel angle contesting Lobby barrier"
      },
      {
        id: "A_SHORT_SEWERS",
        mapName: "Haven",
        label: "A Short / Sewers",
        shortLabel: "A Short",
        bounds: { x: 0.60, y: 0.44, w: 0.15, h: 0.24 },
        anchor: { x: 0.67, y: 0.54 },
        defaultSightTarget: { x: 0.67, y: 0.72 },
        stance: "aggressive",
        rationale: "Forward close-mid hold contesting Sewers exit"
      },
      {
        id: "A_HEAVEN_TOWER",
        mapName: "Haven",
        label: "A Heaven / Tower",
        shortLabel: "A Heaven",
        bounds: { x: 0.72, y: 0.15, w: 0.19, h: 0.16 },
        anchor: { x: 0.81, y: 0.22 },
        defaultSightTarget: { x: 0.78, y: 0.45 },
        stance: "passive",
        rationale: "Elevated defensive fallback overlooking A Site plant"
      },
      {
        id: "A_LINK_HELL",
        mapName: "Haven",
        label: "A Link / Hell",
        shortLabel: "A Link",
        bounds: { x: 0.61, y: 0.24, w: 0.12, h: 0.18 },
        anchor: { x: 0.67, y: 0.32 },
        defaultSightTarget: { x: 0.76, y: 0.44 },
        stance: "passive",
        rationale: "Connector fallback holding A Short and site retake angles"
      },
      {
        id: "CT_ROTATE_RETAKE",
        mapName: "Haven",
        label: "CT Spawn / Retake",
        shortLabel: "CT Retake",
        bounds: { x: 0.34, y: 0.08, w: 0.32, h: 0.13 },
        anchor: { x: 0.50, y: 0.14 },
        defaultSightTarget: { x: 0.74, y: 0.24 },
        stance: "retake",
        rationale: "Three-site defender spine used for late-round retakes"
      }
    ]
  }
};

export const ALL_MAPS: MapName[] = ["Ascent", "Bind", "Haven"];

export function getMapBlueprint(mapName: MapName): MapBlueprint {
  return MAP_BLUEPRINTS[mapName];
}

export function getZoneById(mapName: MapName, zoneId: string): ZoneDefinition | undefined {
  return MAP_BLUEPRINTS[mapName].zones.find((z) => z.id === zoneId);
}

/**
 * Deterministically maps a normalized [0, 1] coordinate to the containing zone,
 * or falls back to the nearest zone anchor when on a corridor edge.
 */
export function classifyZoneByPosition(mapName: MapName, pos: NormalizedPoint): ZoneDefinition {
  const zones = MAP_BLUEPRINTS[mapName].zones;
  const cx = Math.min(1, Math.max(0, pos.x));
  const cy = Math.min(1, Math.max(0, pos.y));

  for (const zone of zones) {
    const b = zone.bounds;
    if (cx >= b.x && cx <= b.x + b.w && cy >= b.y && cy <= b.y + b.h) {
      return zone;
    }
  }

  let best = zones[0];
  let bestDist = Infinity;
  for (const zone of zones) {
    const dx = cx - zone.anchor.x;
    const dy = cy - zone.anchor.y;
    const dist = dx * dx + dy * dy;
    if (dist < bestDist) {
      bestDist = dist;
      best = zone;
    }
  }
  return best;
}

export function deriveZoneStance(mapName: MapName, zoneId: string): StanceTag {
  const zone = getZoneById(mapName, zoneId);
  return zone ? zone.stance : "passive";
}

export function normalizeGridCoordinates(
  mapName: MapName,
  rawX: number,
  rawY: number
): NormalizedPoint {
  const { minX, maxX, minY, maxY } = MAP_BLUEPRINTS[mapName].gridWorldBounds;
  const nx = (rawX - minX) / (maxX - minX);
  const ny = (rawY - minY) / (maxY - minY);
  return {
    x: Number(Math.min(0.96, Math.max(0.04, nx)).toFixed(4)),
    y: Number(Math.min(0.96, Math.max(0.04, ny)).toFixed(4))
  };
}
