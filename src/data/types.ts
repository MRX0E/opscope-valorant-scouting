export type Side = "attack" | "defense";
export type BuyTier = "pistol" | "eco" | "semi-buy" | "force" | "full";
export type TimeBucket = "0-20s" | "20-45s" | "45s+";
export type StanceTag = "aggressive" | "passive" | "retake";
export type MapName = "Ascent" | "Bind" | "Haven";
export type PlayerRole = "Duelist" | "Initiator" | "Controller" | "Sentinel";
export type HeavyWeapon = "Operator" | "Odin" | "Marshal" | "Outlaw";
export type UtilityType = "flash" | "recon" | "smoke" | "stun";

export type ScoutingEventType =
  | "weapon_buy"
  | "weapon_transfer"
  | "sniper_hold"
  | "opening_pick"
  | "sniper_death"
  | "setup_utility_cast";

export interface NormalizedPoint {
  x: number; // Normalized [0, 1] on schematic canvas
  y: number; // Normalized [0, 1] on schematic canvas
}

export interface ScoutingEvent {
  eventId: string;
  matchId: string;
  seriesLabel: string;
  mapName: MapName;
  roundNumber: number;           // 1..24+
  roundTimeSec: number;          // 0..100
  teamName: string;
  opponentName: string;
  playerName: string;
  role: PlayerRole;
  agentLabel: string;            // Text only, zero official art
  side: Side;
  buyTier: BuyTier;
  teamLoadoutValue: number;
  eventType: ScoutingEventType;
  weapon?: HeavyWeapon;
  transferToPlayer?: string;     // Populated when eventType === "weapon_transfer"
  utilityType?: UtilityType;     // Populated when eventType === "setup_utility_cast"
  position?: NormalizedPoint;    // Normalized [0, 1] on schematic canvas
  targetPosition?: NormalizedPoint; // Optional sightline vector endpoint for sniper holds/picks
  zoneId: string;                // e.g. "A_MAIN_CHOKE", "MID_ARCH", "B_LONG_ELBOW"
  zoneLabel: string;             // e.g. "A Main Choke"
  stance: StanceTag;             // Derived deterministically from map zone dictionary
  source: "sample" | "grid";
}

export interface MatchMetadata {
  matchId: string;
  seriesLabel: string;
  mapName: MapName;
  totalRounds: number;
  teams: [string, string];
  finalScore: string;
  playedDate: string;
}

export interface ScoutingDataset {
  schemaVersion: "1.0";
  datasetName: string;
  source: "sample" | "grid";
  seed?: number;
  generatedAt: string;
  disclaimer: string;
  matches: MatchMetadata[];
  events: ScoutingEvent[];
}

export interface FilterState {
  team: string;          // "ALL" or teamName
  map: MapName | "ALL";
  player: string;        // "ALL" or playerName
  side: Side | "ALL";
  weapon: HeavyWeapon | "ALL";
  timeBucket: TimeBucket | "ALL";
  buyTier: BuyTier | "ALL";
}

export interface LinkedSetupUtility {
  utilityEvent: ScoutingEvent;
  leadTimeSec: number;   // hold.roundTimeSec - utility.roundTimeSec (0..4s)
  isTeammate: boolean;
}

export interface EnrichedHoldPoint {
  holdEvent: ScoutingEvent;
  timeBucket: TimeBucket;
  hadOpeningPick: boolean;
  hadSniperDeath: boolean;
  linkedUtilities: LinkedSetupUtility[];
}

export interface ZoneBreakdownRow {
  mapName: MapName;
  zoneId: string;
  zoneLabel: string;
  stance: StanceTag;
  holds: number;
  sharePct: number;               // holds / totalHolds * 100
  sniperRoundCoveragePct: number; // unique rounds in zone / total sniper rounds * 100
  uniqueRounds: number;
  avgTimeSec: number;
  openingPicks: number;
  openingPickPct: number;         // openingPicks / holds * 100
  prePeekUtilityHolds: number;
  prePeekUtilityPct: number;      // prePeekUtilityHolds / holds * 100
}

export interface TimeBucketStats {
  bucket: TimeBucket;
  holds: number;
  sharePct: number;
  aggressiveHolds: number;
  aggressivePct: number;
  passiveHolds: number;
  passivePct: number;
  retakeHolds: number;
  openingPicks: number;
  openingPickPct: number;
  topZoneLabel: string;
  topZoneHolds: number;
}

export interface EconomySummary {
  totalBuyEvents: number;
  uniqueBuyRounds: number;
  uniqueFilteredRounds: number;
  firstSniperRoundAvg: number | null;
  firstSniperRoundMin: number | null;
  forceSemiBuyRounds: number;
  forceSemiSniperRounds: number;
  forceSemiSniperRatePct: number;
  fullBuySniperRounds: number;
  sniperDeathEvents: number;
  sniperSurvivalRatePct: number;
  weaponBreakdown: Record<HeavyWeapon, number>;
  avgLoadoutValue: number;
}

export interface UtilityComboPair {
  casterName: string;
  casterRole: PlayerRole;
  utilityType: UtilityType;
  utilityZoneLabel: string;
  sniperZoneLabel: string;
  count: number;
  avgLeadTimeSec: number;
  teammateCount: number;
}

export interface UtilityComboSummary {
  evaluatedHolds: number;         // Always === totalHolds (mapPoints.length)
  holdsWithSetupUtility: number;
  setupUtilityRatePct: number;
  teammateUtilityHolds: number;
  teammateUtilityRatePct: number;
  avgLeadTimeSec: number;
  topCombo: UtilityComboPair | null;
  combos: UtilityComboPair[];
}

export interface TransferEdge {
  fromPlayer: string;
  fromRole: PlayerRole;
  toPlayer: string;
  weapon: HeavyWeapon;
  count: number;
  forceSemiCount: number;
  topMap: MapName;
}

export interface TransferSummary {
  totalTransfers: number;
  uniqueTransferRounds: number;
  forceSemiTransfers: number;
  edges: TransferEdge[];
  topEdge: TransferEdge | null;
}

export interface CoachInsight {
  id: string;
  category: "position" | "timing" | "economy" | "utility_combo" | "transfer";
  title: string;
  headline: string;              // Direct, actionable coach-ready English sentence
  counterCall: string;           // Concrete tactical counter recommendation
  metricPrimary: string;         // e.g. "78.1% (25 / 32 holds)"
  sampleRounds: number;
  lowSample: boolean;            // true when sampleRounds < 20
  confidenceNote: string;
  evidence: { matches: number; rounds: number; events: number };
}

export interface AnalysisSummary {
  packMatches: number;
  packRounds: number;
  packEvents: number;
  filteredMatches: number;
  filteredTotalRounds: number;   // Total rounds across matched maps/matches in current filter
  sniperRounds: number;          // Unique (matchId, roundNumber) in mapHoldEvents
  totalHolds: number;            // mapPoints.length === sum(zoneRows.holds) === sum(timeline.holds)
  totalFilteredEvents: number;   // All event types in current match/team/map scope
  openingPickRatePct: number;
  aggressiveRatePct: number;
}

export interface AnalysisResult {
  filters: FilterState;
  summary: AnalysisSummary;
  mapPoints: EnrichedHoldPoint[];
  zoneRows: ZoneBreakdownRow[];
  timeline: TimeBucketStats[];
  economy: EconomySummary;
  utilityCombo: UtilityComboSummary;
  transfers: TransferSummary;
  insights: CoachInsight[];
}
