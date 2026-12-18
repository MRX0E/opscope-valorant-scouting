import type {
  BuyTier,
  FilterState,
  HeavyWeapon,
  MapName,
  ScoutingDataset,
  Side,
  TimeBucket
} from "../data/types";
import { DEFAULT_FILTERS } from "../analysis/tendency";

export interface FilterOptions {
  teams: string[];
  maps: MapName[];
  players: string[];
}

const WEAPON_OPTIONS: Array<{ value: HeavyWeapon | "ALL"; label: string }> = [
  { value: "ALL", label: "All Heavy / Snipers" },
  { value: "Operator", label: "Operator" },
  { value: "Outlaw", label: "Outlaw" },
  { value: "Marshal", label: "Marshal" },
  { value: "Odin", label: "Odin" }
];

const SIDE_OPTIONS: Array<{ value: Side | "ALL"; label: string }> = [
  { value: "ALL", label: "All Sides" },
  { value: "defense", label: "Defense" },
  { value: "attack", label: "Attack" }
];

const TIME_OPTIONS: Array<{ value: TimeBucket | "ALL"; label: string }> = [
  { value: "ALL", label: "All Windows" },
  { value: "0-20s", label: "0–20s (Early Peek)" },
  { value: "20-45s", label: "20–45s (Mid-Round)" },
  { value: "45s+", label: "45s+ (Late / Retake)" }
];

const BUY_OPTIONS: Array<{ value: BuyTier | "ALL"; label: string }> = [
  { value: "ALL", label: "All Buy Tiers" },
  { value: "full", label: "Full Buy" },
  { value: "semi-buy", label: "Semi-Buy" },
  { value: "force", label: "Force Buy" },
  { value: "eco", label: "Eco" },
  { value: "pistol", label: "Pistol" }
];

export function extractFilterOptions(
  dataset: ScoutingDataset,
  activeTeam: string
): FilterOptions {
  const teamSet = new Set<string>();
  const mapSet = new Set<MapName>();
  const playerSet = new Set<string>();

  for (const m of dataset.matches) {
    mapSet.add(m.mapName);
    for (const t of m.teams) teamSet.add(t);
  }

  for (const ev of dataset.events) {
    teamSet.add(ev.teamName);
    mapSet.add(ev.mapName);
    if (activeTeam === "ALL" || ev.teamName === activeTeam) {
      if (
        ev.eventType === "sniper_hold" ||
        ev.eventType === "weapon_buy" ||
        ev.eventType === "weapon_transfer"
      ) {
        playerSet.add(ev.playerName);
        if (ev.transferToPlayer) playerSet.add(ev.transferToPlayer);
      }
    }
  }

  return {
    teams: Array.from(teamSet).sort(),
    maps: Array.from(mapSet).sort(),
    players: Array.from(playerSet).sort()
  };
}

function createSelectGroup(
  id: string,
  labelText: string,
  options: Array<{ value: string; label: string }>,
  currentValue: string,
  onChange: (value: string) => void
): HTMLElement {
  const group = document.createElement("div");
  group.className = "filter-group";

  const label = document.createElement("label");
  label.htmlFor = id;
  label.textContent = labelText;

  const select = document.createElement("select");
  select.id = id;
  select.className = "filter-select";

  for (const opt of options) {
    const el = document.createElement("option");
    el.value = opt.value;
    el.textContent = opt.label;
    if (opt.value === currentValue) el.selected = true;
    select.appendChild(el);
  }

  select.addEventListener("change", () => onChange(select.value));
  const wrap = document.createElement("div");
  wrap.className = "select-wrap";
  wrap.appendChild(select);
  group.append(label, wrap);
  return group;
}

export function renderFilterControls(
  container: HTMLElement,
  dataset: ScoutingDataset,
  filters: FilterState,
  onUpdate: (next: FilterState) => void
): void {
  const opts = extractFilterOptions(dataset, filters.team);
  container.innerHTML = "";

  const teamOptions = [
    { value: "ALL", label: "All Teams" },
    ...opts.teams.map((t) => ({ value: t, label: t }))
  ];
  const mapOptions = [
    { value: "ALL", label: "All Maps (3-Up)" },
    ...opts.maps.map((m) => ({ value: m, label: m }))
  ];
  const playerOptions = [
    { value: "ALL", label: "All Players" },
    ...opts.players.map((p) => ({ value: p, label: p }))
  ];

  container.append(
    createSelectGroup("filter-team", "Team", teamOptions, filters.team, (team) => {
      // Reset player if the selected player does not belong to the newly chosen team
      const nextPlayers = extractFilterOptions(dataset, team).players;
      const player =
        filters.player !== "ALL" && !nextPlayers.includes(filters.player)
          ? "ALL"
          : filters.player;
      onUpdate({ ...filters, team, player });
    }),
    createSelectGroup("filter-map", "Map", mapOptions, filters.map, (map) => {
      onUpdate({ ...filters, map: map as FilterState["map"] });
    }),
    createSelectGroup("filter-player", "Player", playerOptions, filters.player, (player) => {
      onUpdate({ ...filters, player });
    }),
    createSelectGroup("filter-side", "Side", SIDE_OPTIONS, filters.side, (side) => {
      onUpdate({ ...filters, side: side as FilterState["side"] });
    }),
    createSelectGroup("filter-weapon", "Weapon", WEAPON_OPTIONS, filters.weapon, (weapon) => {
      onUpdate({ ...filters, weapon: weapon as FilterState["weapon"] });
    }),
    createSelectGroup("filter-time", "Time Window", TIME_OPTIONS, filters.timeBucket, (tb) => {
      onUpdate({ ...filters, timeBucket: tb as FilterState["timeBucket"] });
    }),
    createSelectGroup("filter-buy", "Buy Tier", BUY_OPTIONS, filters.buyTier, (buyTier) => {
      onUpdate({ ...filters, buyTier: buyTier as FilterState["buyTier"] });
    })
  );

  const resetWrap = document.createElement("div");
  resetWrap.className = "filter-reset-wrap";
  const resetBtn = document.createElement("button");
  resetBtn.type = "button";
  resetBtn.id = "btn-reset-filters";
  resetBtn.className = "btn btn-ghost";
  resetBtn.textContent = "Reset Filters";
  resetBtn.addEventListener("click", () => onUpdate({ ...DEFAULT_FILTERS }));
  resetWrap.appendChild(resetBtn);
  container.appendChild(resetWrap);
}
