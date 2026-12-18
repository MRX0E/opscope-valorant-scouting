import "./styles.css";
import { exportCoachBriefMarkdown, runScoutingAnalysis } from "../analysis/insights";
import { DEFAULT_FILTERS } from "../analysis/tendency";
import {
  getProvenanceBadge,
  loadSampleDataset,
  parseImportedGridSnapshot,
  type LoadedDatasetState
} from "../data/loader";
import { getMapBlueprint } from "../data/mapZones";
import type { AnalysisResult, FilterState, MapName, TimeBucket } from "../data/types";
import { renderFilterControls } from "./filters";
import { renderInsightCards } from "./insightCards";
import { SchematicMapRenderer, type MapVisualMode } from "./schematicCanvas";
import {
  renderTimelineAndEconomy,
  renderZoneTable,
  type SortColumn,
  type TableSortState
} from "./zoneTable";

interface AppState {
  sampleState: LoadedDatasetState | null;
  activeState: LoadedDatasetState | null;
  filters: FilterState;
  mapMode: MapVisualMode;
  showUtility: boolean;
  selectedZoneKey: string | null;
  sort: TableSortState;
  lastResult: AnalysisResult | null;
  activePreset: string | null;
}

const FLAGSHIP_INITIAL_FILTERS: FilterState = {
  team: "Apex Horizon",
  map: "Ascent",
  player: "ALL",
  side: "defense",
  weapon: "Operator",
  timeBucket: "ALL",
  buyTier: "ALL"
};

const PRESETS: Record<string, FilterState> = {
  "apex-ascent-def": { ...FLAGSHIP_INITIAL_FILTERS },
  "apex-early-peek": {
    team: "Apex Horizon",
    map: "Ascent",
    player: "ALL",
    side: "defense",
    weapon: "Operator",
    timeBucket: "0-20s",
    buyTier: "ALL"
  },
  "vanguard-relay": {
    team: "Vanguard Pulse",
    map: "ALL",
    player: "ALL",
    side: "ALL",
    weapon: "ALL",
    timeBucket: "ALL",
    buyTier: "ALL"
  },
  "low-sample": {
    team: "Apex Horizon",
    map: "Bind",
    player: "ALL",
    side: "attack",
    weapon: "Operator",
    timeBucket: "ALL",
    buyTier: "ALL"
  },
  "full-pack": { ...DEFAULT_FILTERS }
};

function requireEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing required DOM node #${id}`);
  return el as T;
}

function showStatusBanner(
  kind: "info" | "success" | "error",
  message: string
): void {
  const banner = requireEl<HTMLDivElement>("status-banner");
  banner.className = `status-banner ${kind}`;
  banner.innerHTML = "";

  const span = document.createElement("span");
  span.textContent = message;

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "btn btn-ghost";
  closeBtn.textContent = "Dismiss";
  closeBtn.style.padding = "2px 8px";
  closeBtn.addEventListener("click", () => banner.classList.add("hidden"));

  banner.append(span, closeBtn);
}

function downloadMarkdown(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

async function bootstrap(): Promise<void> {
  const state: AppState = {
    sampleState: null,
    activeState: null,
    filters: { ...FLAGSHIP_INITIAL_FILTERS },
    mapMode: "heatmap",
    showUtility: true,
    selectedZoneKey: null,
    sort: { column: "holds", direction: "desc" },
    lastResult: null,
    activePreset: "apex-ascent-def"
  };

  const canvas = requireEl<HTMLCanvasElement>("tactical-canvas");
  const tooltip = requireEl<HTMLDivElement>("canvas-tooltip");

  const mapRenderer = new SchematicMapRenderer(canvas, tooltip, {
    onSelectZone: (zoneKey) => {
      state.selectedZoneKey = zoneKey;
      renderAll();
    },
    onSelectMap: (mapName: MapName) => {
      state.filters = { ...state.filters, map: mapName };
      state.activePreset = null;
      state.selectedZoneKey = null;
      renderAll();
    }
  });

  function updateProvenanceChrome(): void {
    if (!state.activeState) return;
    const ds = state.activeState.dataset;
    const badgeEl = requireEl<HTMLSpanElement>("provenance-badge");
    const backBtn = requireEl<HTMLButtonElement>("btn-back-sample");
    const subtitleEl = requireEl<HTMLDivElement>("dataset-subtitle");

    const badge = getProvenanceBadge(ds.source);
    badgeEl.textContent = badge;
    badgeEl.className = `provenance-badge ${ds.source === "grid" ? "badge-grid" : "badge-sample"}`;
    backBtn.classList.toggle("hidden", ds.source !== "grid");
    subtitleEl.textContent = ds.datasetName;
  }

  function renderAll(): void {
    if (!state.activeState) return;
    const dataset = state.activeState.dataset;
    const t0 = performance.now();
    const result = runScoutingAnalysis(dataset, state.filters);
    const elapsedMs = performance.now() - t0;
    state.lastResult = result;

    // Validate 3-way numeric parity on every single render
    const mapCount = result.mapPoints.length;
    const tableSum = result.zoneRows.reduce((s, r) => s + r.holds, 0);
    const timelineSum = result.timeline.reduce((s, b) => s + b.holds, 0);
    const posDenom = result.insights[0]?.evidence.events ?? 0;
    const parityOk =
      mapCount === tableSum && mapCount === timelineSum && mapCount === posDenom;

    // Header Evidence Pill
    const s = result.summary;
    const evidencePill = requireEl<HTMLDivElement>("evidence-pill");
    evidencePill.innerHTML = `
      <span>Matches: <strong>${s.filteredMatches}</strong></span>
      <span class="pill-dot"></span>
      <span>Sniper Rounds: <strong>${s.sniperRounds}</strong> · Filtered Rounds: <strong>${s.filteredTotalRounds}</strong></span>
      <span class="pill-dot"></span>
      <span>Plotted Holds: <strong>${s.totalHolds}</strong></span>
      <span class="pill-dot"></span>
      <span class="pill-pack">Pack: ${s.packMatches}m / ${s.packRounds}r / ${s.packEvents} ev</span>
    `;

    // Parity badge & compute latency
    const parityEl = requireEl<HTMLSpanElement>("parity-badge");
    parityEl.textContent = parityOk
      ? `✓ 3-Way Parity (${mapCount} = ${tableSum} = ${posDenom})`
      : `⚠ Parity Mismatch (${mapCount}/${tableSum}/${posDenom})`;

    requireEl<HTMLSpanElement>("compute-latency").textContent = `${elapsedMs.toFixed(2)} ms`;
    requireEl<HTMLSpanElement>("timeline-total-label").textContent = `Total: ${timelineSum} holds`;
    requireEl<HTMLSpanElement>("table-total-label").textContent = `Sum: ${tableSum} holds`;

    // Map subtitle
    const mapSub = requireEl<HTMLSpanElement>("map-subtitle");
    if (state.filters.map === "ALL") {
      mapSub.textContent = "All Maps · 3-Map Tactical Triptych (Click any map to drill down)";
    } else {
      const bp = getMapBlueprint(state.filters.map);
      mapSub.textContent = `${bp.mapName} · ${bp.subtitle}`;
    }

    // Selected zone chip
    const selPill = requireEl<HTMLDivElement>("selected-zone-pill");
    const selText = requireEl<HTMLSpanElement>("selected-zone-text");
    if (state.selectedZoneKey) {
      const row = result.zoneRows.find(
        (r) => `${r.mapName}::${r.zoneId}` === state.selectedZoneKey
      );
      if (row) {
        selPill.classList.remove("hidden");
        selText.textContent = `Focused: ${row.mapName} · ${row.zoneLabel} (${row.holds} holds)`;
      } else {
        state.selectedZoneKey = null;
        selPill.classList.add("hidden");
      }
    } else {
      selPill.classList.add("hidden");
    }

    // Preset active state
    document.querySelectorAll<HTMLButtonElement>(".preset-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.preset === state.activePreset);
    });

    // Render all panels
    renderFilterControls(
      requireEl<HTMLDivElement>("filter-controls"),
      dataset,
      state.filters,
      (nextFilters) => {
        state.filters = nextFilters;
        state.activePreset = null;
        state.selectedZoneKey = null;
        renderAll();
      }
    );

    mapRenderer.setState({
      result,
      mode: state.mapMode,
      showUtility: state.showUtility,
      selectedZoneKey: state.selectedZoneKey
    });

    renderInsightCards(requireEl<HTMLDivElement>("insight-cards-root"), result.insights);

    renderTimelineAndEconomy(
      requireEl<HTMLDivElement>("timeline-root"),
      requireEl<HTMLDivElement>("econ-relay-root"),
      result,
      (bucket: TimeBucket) => {
        const nextBucket = state.filters.timeBucket === bucket ? "ALL" : bucket;
        state.filters = { ...state.filters, timeBucket: nextBucket };
        state.activePreset = null;
        renderAll();
      }
    );

    renderZoneTable(
      requireEl<HTMLDivElement>("zone-table-root"),
      result,
      state.sort,
      state.selectedZoneKey,
      (col: SortColumn) => {
        if (state.sort.column === col) {
          state.sort = {
            column: col,
            direction: state.sort.direction === "desc" ? "asc" : "desc"
          };
        } else {
          state.sort = { column: col, direction: "desc" };
        }
        renderAll();
      },
      (zoneKey: string) => {
        state.selectedZoneKey = state.selectedZoneKey === zoneKey ? null : zoneKey;
        renderAll();
      }
    );
  }

  // Wire Map Mode toggles
  const btnHeatmap = requireEl<HTMLButtonElement>("mode-heatmap");
  const btnSightlines = requireEl<HTMLButtonElement>("mode-sightlines");
  const chkUtility = requireEl<HTMLInputElement>("toggle-utility");

  btnHeatmap.addEventListener("click", () => {
    state.mapMode = "heatmap";
    btnHeatmap.classList.add("active");
    btnSightlines.classList.remove("active");
    renderAll();
  });

  btnSightlines.addEventListener("click", () => {
    state.mapMode = "sightlines";
    btnSightlines.classList.add("active");
    btnHeatmap.classList.remove("active");
    renderAll();
  });

  chkUtility.addEventListener("change", () => {
    state.showUtility = chkUtility.checked;
    renderAll();
  });

  requireEl<HTMLButtonElement>("btn-clear-zone").addEventListener("click", () => {
    state.selectedZoneKey = null;
    renderAll();
  });

  // Wire Quick Scout Presets
  document.querySelectorAll<HTMLButtonElement>(".preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.preset;
      if (!key || !(key in PRESETS)) return;
      state.filters = { ...PRESETS[key] };
      state.activePreset = key;
      state.selectedZoneKey = null;
      if (key === "apex-early-peek") {
        state.mapMode = "sightlines";
        state.showUtility = true;
        btnSightlines.classList.add("active");
        btnHeatmap.classList.remove("active");
        chkUtility.checked = true;
      }
      renderAll();
    });
  });

  // Wire Export Coach Brief (.md)
  requireEl<HTMLButtonElement>("btn-export-brief").addEventListener("click", () => {
    if (!state.activeState || !state.lastResult) return;
    const md = exportCoachBriefMarkdown(state.lastResult, state.activeState.dataset);
    const slugTeam = state.filters.team.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const slugMap = state.filters.map.toLowerCase();
    downloadMarkdown(`opscope-brief-${slugTeam}-${slugMap}.md`, md);
    showStatusBanner("success", `Exported pre-match Coach Brief (.md) for ${state.filters.team} / ${state.filters.map}.`);
  });

  // Wire Local Browser-Memory GRID Snapshot Importer (Button + Drag-and-Drop)
  async function handleImportedFile(file: File): Promise<void> {
    try {
      const rawText = await file.text();
      const loaded = parseImportedGridSnapshot(rawText, file.name);
      state.activeState = loaded;
      state.filters = { ...DEFAULT_FILTERS };
      state.activePreset = null;
      state.selectedZoneKey = null;
      updateProvenanceChrome();
      renderAll();
      const warnSuffix =
        loaded.warnings.length > 0
          ? ` (${loaded.warnings.length} non-critical records skipped)`
          : "";
      showStatusBanner(
        "success",
        `Imported "${file.name}" in browser memory: ${loaded.dataset.matches.length} match(es), ${loaded.dataset.events.length} normalized events${warnSuffix}.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      showStatusBanner("error", `GRID Snapshot import rejected: ${msg}`);
    }
  }

  const fileInput = requireEl<HTMLInputElement>("grid-file-input");
  requireEl<HTMLButtonElement>("btn-import-grid").addEventListener("click", () => {
    fileInput.value = "";
    fileInput.click();
  });

  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];
    if (file) void handleImportedFile(file);
  });

  requireEl<HTMLButtonElement>("btn-back-sample").addEventListener("click", () => {
    if (!state.sampleState) return;
    state.activeState = state.sampleState;
    state.filters = { ...FLAGSHIP_INITIAL_FILTERS };
    state.activePreset = "apex-ascent-def";
    state.selectedZoneKey = null;
    updateProvenanceChrome();
    renderAll();
    showStatusBanner("info", "Switched back to built-in 9-match / 204-round fictional sample pack.");
  });

  // Full-window drag-and-drop
  const dropOverlay = requireEl<HTMLDivElement>("drop-overlay");
  let dragDepth = 0;

  window.addEventListener("dragenter", (e) => {
    e.preventDefault();
    dragDepth++;
    dropOverlay.classList.remove("hidden");
  });

  window.addEventListener("dragover", (e) => {
    e.preventDefault();
  });

  window.addEventListener("dragleave", (e) => {
    e.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) dropOverlay.classList.add("hidden");
  });

  window.addEventListener("drop", (e) => {
    e.preventDefault();
    dragDepth = 0;
    dropOverlay.classList.add("hidden");
    const file = e.dataTransfer?.files?.[0];
    if (file) void handleImportedFile(file);
  });

  // Load bundled deterministic sample pack
  try {
    const baseUrl = import.meta.env.BASE_URL ?? "./";
    const loaded = await loadSampleDataset(fetch, baseUrl);
    state.sampleState = loaded;
    state.activeState = loaded;
    updateProvenanceChrome();
    renderAll();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    showStatusBanner("error", `Failed to initialize OpScope dataset: ${msg}`);
  }
}

void bootstrap();
