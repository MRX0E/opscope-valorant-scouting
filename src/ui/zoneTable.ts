import type {
  AnalysisResult,
  TimeBucket,
  ZoneBreakdownRow
} from "../data/types";

export type SortColumn =
  | "mapName"
  | "zoneLabel"
  | "stance"
  | "holds"
  | "sharePct"
  | "avgTimeSec"
  | "openingPickPct"
  | "prePeekUtilityPct";

export interface TableSortState {
  column: SortColumn;
  direction: "asc" | "desc";
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function renderTimelineAndEconomy(
  timelineContainer: HTMLElement,
  econRelayContainer: HTMLElement,
  result: AnalysisResult,
  onToggleTimeBucket: (bucket: TimeBucket) => void
): void {
  const activeBucket = result.filters.timeBucket;
  const totalHolds = result.summary.totalHolds;

  const segClasses = ["seg-early", "seg-mid", "seg-late"];
  const barHtml =
    totalHolds > 0
      ? result.timeline
          .map((b, idx) => {
            if (b.holds === 0) return "";
            const widthPct = Math.max(6, b.sharePct);
            const segLabel =
              b.sharePct >= 20
                ? `${b.bucket} · ${b.sharePct}%`
                : b.sharePct >= 10
                  ? `${b.sharePct}%`
                  : "";
            return `<button
              type="button"
              class="timeline-seg ${segClasses[idx]}"
              style="width: ${widthPct}%"
              data-bucket="${b.bucket}"
              title="${b.bucket}: ${b.holds} holds (${b.sharePct}%), ${b.openingPickPct}% opening pick conversion"
            >${segLabel}</button>`;
          })
          .join("")
      : `<div style="width:100%;display:flex;align-items:center;justify-content:center;color:#64748b;font-size:11px;">No holds in current filter slice</div>`;

  const cardsHtml = result.timeline
    .map(
      (b) => `
      <div class="t-card ${activeBucket === b.bucket ? "active" : ""}" data-bucket="${b.bucket}" role="button" tabindex="0">
        <div class="t-card-head">
          <span>${b.bucket}</span>
          <span>${b.holds} (${b.sharePct}%)</span>
        </div>
        <div class="t-card-metrics">
          <span>Aggro: <strong>${b.aggressivePct}%</strong> · Passive: <strong>${b.passivePct}%</strong></span>
          <span>Opening Pick: <strong>${b.openingPickPct}%</strong> (${b.openingPicks})</span>
          <span>Top: <strong>${escapeHtml(b.topZoneLabel)}</strong></span>
        </div>
      </div>
    `
    )
    .join("");

  timelineContainer.innerHTML = `
    <div class="timeline-bar">${barHtml}</div>
    <div class="timeline-cards">${cardsHtml}</div>
  `;

  timelineContainer.querySelectorAll<HTMLElement>("[data-bucket]").forEach((el) => {
    el.addEventListener("click", () => {
      const bucket = el.dataset.bucket as TimeBucket;
      onToggleTimeBucket(bucket);
    });
  });

  // Compact Economy + Weapon Relay Matrix
  const ec = result.economy;
  const tr = result.transfers;
  const weaponRows = (["Operator", "Outlaw", "Marshal", "Odin"] as const)
    .map(
      (w) => `
      <div class="mini-row">
        <span>${w}</span>
        <strong>${ec.weaponBreakdown[w]} buys</strong>
      </div>
    `
    )
    .join("");

  const transferRows =
    tr.edges.length > 0
      ? tr.edges
          .slice(0, 4)
          .map(
            (e) => `
            <div class="mini-row">
              <span>${escapeHtml(e.fromPlayer)} &rarr; ${escapeHtml(e.toPlayer)} (${e.weapon})</span>
              <strong>${e.count}x</strong>
            </div>
          `
          )
          .join("")
      : `<div class="mini-row"><span>No weapon drops in filter</span><strong>0x</strong></div>`;

  econRelayContainer.innerHTML = `
    <div class="mini-box">
      <h3>Economy &amp; Weapon Mix</h3>
      <div class="mini-list">
        <div class="mini-row">
          <span>First Sniper Warning</span>
          <strong>${ec.firstSniperRoundMin !== null ? `R${ec.firstSniperRoundMin} (avg R${ec.firstSniperRoundAvg})` : "—"}</strong>
        </div>
        <div class="mini-row">
          <span>Force/Semi Sniper Share</span>
          <strong>${ec.forceSemiSniperRatePct}% (${ec.forceSemiSniperRounds}/${ec.forceSemiBuyRounds})</strong>
        </div>
        <div class="mini-row">
          <span>Sniper Survival / Save</span>
          <strong>${ec.sniperSurvivalRatePct}%</strong>
        </div>
        ${weaponRows}
      </div>
    </div>
    <div class="mini-box">
      <h3>Weapon Relay Matrix (${tr.totalTransfers} Drops)</h3>
      <div class="mini-list">
        <div class="mini-row">
          <span>Force/Semi Relays</span>
          <strong>${tr.forceSemiTransfers} / ${tr.totalTransfers}</strong>
        </div>
        ${transferRows}
      </div>
    </div>
  `;
}

export function sortZoneRows(
  rows: ZoneBreakdownRow[],
  sort: TableSortState
): ZoneBreakdownRow[] {
  const dir = sort.direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const col = sort.column;
    const va = a[col];
    const vb = b[col];
    if (typeof va === "number" && typeof vb === "number") {
      return (va - vb) * dir || a.zoneLabel.localeCompare(b.zoneLabel);
    }
    return String(va).localeCompare(String(vb)) * dir;
  });
}

export function renderZoneTable(
  container: HTMLElement,
  result: AnalysisResult,
  sort: TableSortState,
  selectedZoneKey: string | null,
  onSort: (col: SortColumn) => void,
  onSelectZone: (zoneKey: string) => void
): void {
  const sorted = sortZoneRows(result.zoneRows, sort);
  const sumHolds = sorted.reduce((acc, r) => acc + r.holds, 0);
  const sumShare = sumHolds > 0 ? "100.0%" : "0.0%";
  const overallPickPct = result.summary.openingPickRatePct;
  const overallUtilPct = result.utilityCombo.setupUtilityRatePct;

  const arrow = (col: SortColumn) =>
    sort.column === col ? (sort.direction === "desc" ? " ↓" : " ↑") : "";

  const bodyHtml =
    sorted.length > 0
      ? sorted
          .map((row) => {
            const zKey = `${row.mapName}::${row.zoneId}`;
            const selectedClass = selectedZoneKey === zKey ? "is-selected" : "";
            return `
              <tr class="${selectedClass}" data-zone-key="${escapeHtml(zKey)}">
                <td>${row.mapName}</td>
                <td><strong>${escapeHtml(row.zoneLabel)}</strong></td>
                <td><span class="stance-chip stance-${row.stance}">${row.stance}</span></td>
                <td class="num">${row.holds}</td>
                <td class="num">${row.sharePct.toFixed(1)}%</td>
                <td class="num">${row.avgTimeSec.toFixed(1)}s</td>
                <td class="num">${row.openingPickPct.toFixed(1)}%</td>
                <td class="num">${row.prePeekUtilityPct.toFixed(1)}%</td>
              </tr>
            `;
          })
          .join("")
      : `<tr><td colspan="8" class="empty-cell">No holds match current filters. Click "Reset Filters" to broaden scope.</td></tr>`;

  container.innerHTML = `
    <table class="zone-table">
      <thead>
        <tr>
          <th data-col="mapName">Map${arrow("mapName")}</th>
          <th data-col="zoneLabel">Zone${arrow("zoneLabel")}</th>
          <th data-col="stance">Aggro Tag${arrow("stance")}</th>
          <th class="num" data-col="holds">Holds${arrow("holds")}</th>
          <th class="num" data-col="sharePct">Share %${arrow("sharePct")}</th>
          <th class="num" data-col="avgTimeSec">Avg Time${arrow("avgTimeSec")}</th>
          <th class="num" data-col="openingPickPct">Pick %${arrow("openingPickPct")}</th>
          <th class="num" data-col="prePeekUtilityPct">Pre-Peek Util %${arrow("prePeekUtilityPct")}</th>
        </tr>
      </thead>
      <tbody>${bodyHtml}</tbody>
      <tfoot>
        <tr>
          <td colspan="3">TOTAL (${sorted.length} active zones · ${result.summary.sniperRounds} sniper rds)</td>
          <td class="num">${sumHolds}</td>
          <td class="num">${sumShare}</td>
          <td class="num">—</td>
          <td class="num">${overallPickPct.toFixed(1)}%</td>
          <td class="num">${overallUtilPct.toFixed(1)}%</td>
        </tr>
      </tfoot>
    </table>
  `;

  container.querySelectorAll<HTMLTableCellElement>("th[data-col]").forEach((th) => {
    th.addEventListener("click", () => {
      onSort(th.dataset.col as SortColumn);
    });
  });

  container.querySelectorAll<HTMLTableRowElement>("tbody tr[data-zone-key]").forEach((tr) => {
    tr.addEventListener("click", () => {
      const key = tr.dataset.zoneKey;
      if (key) onSelectZone(key);
    });
  });
}
