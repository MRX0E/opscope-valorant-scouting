import { ALL_MAPS, getMapBlueprint, type MapBlueprint, type ZoneDefinition } from "../data/mapZones";
import type {
  AnalysisResult,
  EnrichedHoldPoint,
  MapName,
  NormalizedPoint,
  StanceTag,
  UtilityType,
  ZoneBreakdownRow
} from "../data/types";

export type MapVisualMode = "heatmap" | "sightlines";

export interface SchematicCanvasCallbacks {
  onSelectZone: (zoneKey: string | null) => void;
  onSelectMap: (mapName: MapName) => void;
}

interface ViewportRect {
  mapName: MapName;
  x: number;
  y: number;
  w: number;
  h: number;
  points: EnrichedHoldPoint[];
}

const STANCE_COLORS: Record<StanceTag, string> = {
  aggressive: "#F59E0B",
  passive: "#38BDF8",
  retake: "#A78BFA"
};

const UTILITY_SHORT: Record<UtilityType, string> = {
  recon: "R",
  flash: "F",
  smoke: "S",
  stun: "Z"
};

/**
 * Colorblind-friendly perceptual ramp (Deep Slate -> Teal -> Cyan -> Amber -> Bright Gold)
 */
function heatColorRGBA(t: number): [number, number, number, number] {
  const clamped = Math.max(0, Math.min(1, t));
  if (clamped < 0.04) return [0, 0, 0, 0];

  const stops: Array<[number, number, number, number]> = [
    [0.04, 12, 74, 110],   // Deep Teal
    [0.32, 6, 182, 212],   // Tactical Cyan
    [0.65, 245, 158, 11],  // High-Contrast Amber
    [0.88, 251, 191, 36],  // Warm Gold
    [1.0, 254, 249, 195]   // Bright Peak Cream
  ];

  let i = 0;
  while (i < stops.length - 2 && clamped > stops[i + 1][0]) {
    i++;
  }
  const [t0, r0, g0, b0] = stops[i];
  const [t1, r1, g1, b1] = stops[i + 1];
  const f = t1 > t0 ? (clamped - t0) / (t1 - t0) : 1;

  const r = Math.round(r0 + (r1 - r0) * f);
  const g = Math.round(g0 + (g1 - g0) * f);
  const b = Math.round(b0 + (b1 - b0) * f);
  const alpha = Math.round(Math.min(225, 35 + Math.pow(clamped, 0.72) * 195));
  return [r, g, b, alpha];
}

export class SchematicMapRenderer {
  private canvas: HTMLCanvasElement;
  private tooltip: HTMLElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: SchematicCanvasCallbacks;

  private result: AnalysisResult | null = null;
  private mode: MapVisualMode = "heatmap";
  private showUtility = true;
  private selectedZoneKey: string | null = null;
  private hoveredZoneKey: string | null = null;
  private viewports: ViewportRect[] = [];
  private zoneStatsLookup = new Map<string, ZoneBreakdownRow>();
  private resizeObserver: ResizeObserver;

  constructor(
    canvas: HTMLCanvasElement,
    tooltip: HTMLElement,
    callbacks: SchematicCanvasCallbacks
  ) {
    this.canvas = canvas;
    this.tooltip = tooltip;
    this.callbacks = callbacks;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas 2D context is unavailable.");
    }
    this.ctx = ctx;

    this.canvas.addEventListener("mousemove", this.handleMouseMove);
    this.canvas.addEventListener("mouseleave", this.handleMouseLeave);
    this.canvas.addEventListener("click", this.handleClick);

    this.resizeObserver = new ResizeObserver(() => this.draw());
    if (this.canvas.parentElement) {
      this.resizeObserver.observe(this.canvas.parentElement);
    }
  }

  public setState(params: {
    result: AnalysisResult;
    mode: MapVisualMode;
    showUtility: boolean;
    selectedZoneKey: string | null;
  }): void {
    this.result = params.result;
    this.mode = params.mode;
    this.showUtility = params.showUtility;
    this.selectedZoneKey = params.selectedZoneKey;

    this.zoneStatsLookup.clear();
    for (const row of params.result.zoneRows) {
      this.zoneStatsLookup.set(`${row.mapName}::${row.zoneId}`, row);
    }
    this.draw();
  }

  public destroy(): void {
    this.canvas.removeEventListener("mousemove", this.handleMouseMove);
    this.canvas.removeEventListener("mouseleave", this.handleMouseLeave);
    this.canvas.removeEventListener("click", this.handleClick);
    this.resizeObserver.disconnect();
  }

  private getCanvasLogicalSize(): { width: number; height: number } {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(320, Math.round(rect.width));
    const height = Math.max(280, Math.round(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (
      this.canvas.width !== Math.round(width * dpr) ||
      this.canvas.height !== Math.round(height * dpr)
    ) {
      this.canvas.width = Math.round(width * dpr);
      this.canvas.height = Math.round(height * dpr);
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { width, height };
  }

  private computeViewports(width: number, height: number): ViewportRect[] {
    if (!this.result) return [];
    const activeMap = this.result.filters.map;
    const points = this.result.mapPoints;

    const topPad = 34;
    const bottomPad = 26;
    const sidePad = 14;
    const availW = width - sidePad * 2;
    const availH = height - topPad - bottomPad;

    if (activeMap !== "ALL") {
      // Reserve clean right gutter for the Heatmap numeric density legend so it never covers zones
      const legendGutter = this.mode === "heatmap" ? 78 : 0;
      const size = Math.min(availW - legendGutter, availH);
      const totalBlockW = size + legendGutter;
      const x = Math.round((width - totalBlockW) / 2);
      const y = Math.round(topPad + (availH - size) / 2);
      return [
        {
          mapName: activeMap,
          x,
          y,
          w: size,
          h: size,
          points: points.filter((p) => p.holdEvent.mapName === activeMap)
        }
      ];
    }

    // 3-Map Tactical Triptych when Map === "ALL" so every single event is rendered on its exact map
    const gap = 12;
    const cellW = Math.floor((availW - gap * 2) / 3);
    const cellSize = Math.min(cellW, availH - 22);
    const totalW = cellSize * 3 + gap * 2;
    const startX = Math.round((width - totalW) / 2);
    const startY = Math.round(topPad + 16 + (availH - 16 - cellSize) / 2);

    return ALL_MAPS.map((mapName, idx) => ({
      mapName,
      x: startX + idx * (cellSize + gap),
      y: startY,
      w: cellSize,
      h: cellSize,
      points: points.filter((p) => p.holdEvent.mapName === mapName)
    }));
  }

  public draw(): void {
    const { width, height } = this.getCanvasLogicalSize();
    const ctx = this.ctx;

    // Background tactical grid
    ctx.fillStyle = "#070B12";
    ctx.fillRect(0, 0, width, height);
    this.drawGlobalBlueprintGrid(ctx, width, height);

    if (!this.result) return;
    this.viewports = this.computeViewports(width, height);

    // Top-left live plotted count parity chip
    const totalPlotted = this.viewports.reduce((sum, vp) => sum + vp.points.length, 0);
    this.drawCanvasBadge(
      ctx,
      12,
      10,
      `PLOTTED HOLDS: ${totalPlotted}  ·  MODE: ${this.mode.toUpperCase()}`,
      "#38BDF8"
    );

    if (this.result.filters.map === "ALL") {
      this.drawCanvasBadge(
        ctx,
        width - 236,
        10,
        "CLICK ANY MAP FRAME TO ZOOM IN",
        "#94A3B8"
      );
    }

    for (const vp of this.viewports) {
      const bp = getMapBlueprint(vp.mapName);
      this.drawMapViewport(ctx, vp, bp, this.viewports.length > 1);
    }

    // Fixed Riot compliance watermark at bottom-left
    ctx.save();
    ctx.font = '600 10px "JetBrains Mono", Consolas, monospace';
    ctx.fillStyle = "rgba(148, 163, 184, 0.72)";
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillText(
      "SCHEMATIC TACTICAL LAYOUT — NOT TO SCALE · NO RIOT GAMES ASSETS USED",
      12,
      height - 7
    );
    ctx.restore();
  }

  private drawGlobalBlueprintGrid(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number
  ): void {
    ctx.save();
    ctx.strokeStyle = "rgba(30, 45, 68, 0.35)";
    ctx.lineWidth = 1;
    const step = 28;
    ctx.beginPath();
    for (let x = step; x < width; x += step) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, height);
    }
    for (let y = step; y < height; y += step) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();
    ctx.restore();
  }

  private drawCanvasBadge(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    text: string,
    accent: string
  ): void {
    ctx.save();
    ctx.font = '700 10.5px "JetBrains Mono", Consolas, monospace';
    const metrics = ctx.measureText(text);
    const padX = 8;
    const h = 19;
    const w = Math.ceil(metrics.width + padX * 2);
    ctx.fillStyle = "rgba(15, 22, 36, 0.92)";
    ctx.strokeStyle = "rgba(45, 66, 99, 0.9)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillText(text, x + padX, y + h / 2 + 0.5);
    ctx.restore();
  }

  private toPixel(vp: ViewportRect, p: NormalizedPoint): { px: number; py: number } {
    return {
      px: vp.x + p.x * vp.w,
      py: vp.y + p.y * vp.h
    };
  }

  private drawMapViewport(
    ctx: CanvasRenderingContext2D,
    vp: ViewportRect,
    bp: MapBlueprint,
    compact: boolean
  ): void {
    ctx.save();

    // Triptych header above frame
    if (compact) {
      ctx.font = '700 11px "JetBrains Mono", Consolas, monospace';
      ctx.fillStyle = "#E2E8F0";
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillText(`${bp.mapName.toUpperCase()}`, vp.x + 2, vp.y - 4);
      ctx.fillStyle = "#38BDF8";
      ctx.textAlign = "right";
      ctx.fillText(`${vp.points.length} holds`, vp.x + vp.w - 2, vp.y - 4);
    }

    // Map blueprint frame
    ctx.fillStyle = "#0A101C";
    ctx.strokeStyle = "#22334D";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(vp.x, vp.y, vp.w, vp.h, 6);
    ctx.fill();
    ctx.stroke();

    // Clip to frame interior
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(vp.x + 1, vp.y + 1, vp.w - 2, vp.h - 2, 5);
    ctx.clip();

    // Subtle internal coordinate grid
    ctx.strokeStyle = "rgba(56, 189, 248, 0.06)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 10; i++) {
      const gx = vp.x + (vp.w * i) / 10;
      const gy = vp.y + (vp.h * i) / 10;
      ctx.beginPath();
      ctx.moveTo(gx, vp.y);
      ctx.lineTo(gx, vp.y + vp.h);
      ctx.moveTo(vp.x, gy);
      ctx.lineTo(vp.x + vp.w, gy);
      ctx.stroke();
    }

    // 1) Schematic corridors, sites, spawns, teleporters, cover blocks
    this.drawBlueprintArchitecture(ctx, vp, bp, compact);

    // 2) Zone outlines & interactive highlight boxes
    this.drawZoneOverlays(ctx, vp, bp, compact);

    // 3) Data visualization layer (Heatmap OR Sightlines & Pins)
    let peakDensity = 0;
    if (this.mode === "heatmap") {
      peakDensity = this.drawHeatmapLayer(ctx, vp);
      if (this.showUtility && vp.points.length > 0) {
        this.drawUtilityOverlay(ctx, vp, true);
      }
    } else {
      if (this.showUtility && vp.points.length > 0) {
        this.drawUtilityOverlay(ctx, vp, false);
      }
      this.drawSightlinesLayer(ctx, vp, compact);
    }

    // 4) Zone count chips (readable on top of heatmap)
    this.drawZoneLabels(ctx, vp, bp, compact);

    // Empty state watermark inside viewport
    if (vp.points.length === 0) {
      ctx.fillStyle = "rgba(15, 23, 42, 0.65)";
      ctx.fillRect(vp.x, vp.y, vp.w, vp.h);
      ctx.font = `600 ${compact ? 10 : 12.5}px "JetBrains Mono", Consolas, monospace`;
      ctx.fillStyle = "#94A3B8";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(
        compact ? "0 holds" : "NO SNIPER HOLDS MATCH ACTIVE FILTERS",
        vp.x + vp.w / 2,
        vp.y + vp.h / 2
      );
    }

    ctx.restore();

    // 5) Numeric heatmap density scale legend rendered cleanly in right gutter outside blueprint frame
    if (this.mode === "heatmap" && !compact) {
      this.drawHeatmapScaleLegend(ctx, vp, peakDensity, vp.points.length);
    }

    ctx.restore();
  }

  private drawBlueprintArchitecture(
    ctx: CanvasRenderingContext2D,
    vp: ViewportRect,
    bp: MapBlueprint,
    compact: boolean
  ): void {
    // Draw corridors first, then sites, spawns, teleporters, cover
    const order = ["corridor", "spawn", "site", "teleporter", "cover"] as const;

    for (const kind of order) {
      for (const feat of bp.features) {
        if (feat.kind !== kind) continue;
        const rx = vp.x + feat.rect.x * vp.w;
        const ry = vp.y + feat.rect.y * vp.h;
        const rw = feat.rect.w * vp.w;
        const rh = feat.rect.h * vp.h;

        if (kind === "corridor") {
          ctx.fillStyle = "rgba(30, 41, 59, 0.56)";
          ctx.strokeStyle = "rgba(71, 85, 105, 0.45)";
          ctx.lineWidth = 1;
          ctx.fillRect(rx, ry, rw, rh);
          ctx.strokeRect(rx, ry, rw, rh);
        } else if (kind === "spawn") {
          ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
          ctx.strokeStyle = "rgba(100, 116, 139, 0.45)";
          ctx.setLineDash([4, 3]);
          ctx.lineWidth = 1;
          ctx.fillRect(rx, ry, rw, rh);
          ctx.strokeRect(rx, ry, rw, rh);
          ctx.setLineDash([]);
          if (feat.label && !compact) {
            ctx.font = '700 9px "JetBrains Mono", Consolas, monospace';
            ctx.fillStyle = "rgba(148, 163, 184, 0.65)";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(feat.label, rx + rw / 2, ry + rh / 2);
          }
        } else if (kind === "site") {
          ctx.fillStyle = "rgba(56, 189, 248, 0.09)";
          ctx.strokeStyle = "rgba(56, 189, 248, 0.48)";
          ctx.lineWidth = 1.4;
          ctx.fillRect(rx, ry, rw, rh);
          ctx.strokeRect(rx, ry, rw, rh);

          // Diagonal CAD site hatch
          ctx.save();
          ctx.beginPath();
          ctx.rect(rx, ry, rw, rh);
          ctx.clip();
          ctx.strokeStyle = "rgba(56, 189, 248, 0.11)";
          ctx.lineWidth = 1;
          for (let d = -rh; d < rw + rh; d += 11) {
            ctx.beginPath();
            ctx.moveTo(rx + d, ry);
            ctx.lineTo(rx + d - rh, ry + rh);
            ctx.stroke();
          }
          ctx.restore();

          if (feat.label) {
            ctx.font = `800 ${compact ? 9.5 : 13}px "JetBrains Mono", Consolas, monospace`;
            ctx.fillStyle = "rgba(186, 230, 253, 0.55)";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(feat.label, rx + rw / 2, ry + rh / 2);
          }
        } else if (kind === "teleporter") {
          ctx.fillStyle = "rgba(167, 139, 250, 0.18)";
          ctx.strokeStyle = "rgba(167, 139, 250, 0.75)";
          ctx.lineWidth = 1.1;
          ctx.fillRect(rx, ry, rw, rh);
          ctx.strokeRect(rx, ry, rw, rh);

          if (feat.linkTo) {
            const dest = this.toPixel(vp, feat.linkTo);
            ctx.save();
            ctx.strokeStyle = "rgba(167, 139, 250, 0.4)";
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.moveTo(rx + rw / 2, ry + rh / 2);
            ctx.lineTo(dest.px, dest.py);
            ctx.stroke();
            ctx.restore();
          }
        } else if (kind === "cover") {
          ctx.fillStyle = "#1E293B";
          ctx.strokeStyle = "#475569";
          ctx.lineWidth = 1;
          ctx.fillRect(rx, ry, rw, rh);
          ctx.strokeRect(rx, ry, rw, rh);
        }
      }
    }
  }

  private drawZoneOverlays(
    ctx: CanvasRenderingContext2D,
    vp: ViewportRect,
    bp: MapBlueprint,
    compact: boolean
  ): void {
    for (const zone of bp.zones) {
      const zKey = `${bp.mapName}::${zone.id}`;
      const isSelected = this.selectedZoneKey === zKey;
      const isHovered = this.hoveredZoneKey === zKey;
      const rx = vp.x + zone.bounds.x * vp.w;
      const ry = vp.y + zone.bounds.y * vp.h;
      const rw = zone.bounds.w * vp.w;
      const rh = zone.bounds.h * vp.h;

      if (isSelected || isHovered) {
        ctx.fillStyle = isSelected
          ? "rgba(56, 189, 248, 0.16)"
          : "rgba(56, 189, 248, 0.08)";
        ctx.strokeStyle = isSelected ? "#38BDF8" : "rgba(186, 230, 253, 0.65)";
        ctx.lineWidth = isSelected ? 2 : 1.2;
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeRect(rx, ry, rw, rh);
      } else if (!compact) {
        ctx.strokeStyle = "rgba(71, 85, 105, 0.28)";
        ctx.lineWidth = 0.8;
        ctx.setLineDash([2, 3]);
        ctx.strokeRect(rx, ry, rw, rh);
        ctx.setLineDash([]);
      }
    }
  }

  private drawHeatmapLayer(ctx: CanvasRenderingContext2D, vp: ViewportRect): number {
    if (vp.points.length === 0) return 0;

    const gridRes = 96;
    const grid = new Float32Array(gridRes * gridRes);
    const sigma = 0.056; // Normalized Gaussian kernel radius
    const twoSigmaSq = 2 * sigma * sigma;

    let maxDensity = 0;

    for (const pt of vp.points) {
      const pos = pt.holdEvent.position;
      if (!pos) continue;
      const gxCenter = Math.floor(pos.x * gridRes);
      const gyCenter = Math.floor(pos.y * gridRes);
      const radiusCells = Math.ceil(sigma * 3.1 * gridRes);

      const minX = Math.max(0, gxCenter - radiusCells);
      const maxX = Math.min(gridRes - 1, gxCenter + radiusCells);
      const minY = Math.max(0, gyCenter - radiusCells);
      const maxY = Math.min(gridRes - 1, gyCenter + radiusCells);

      for (let gy = minY; gy <= maxY; gy++) {
        const ny = (gy + 0.5) / gridRes;
        const dy = ny - pos.y;
        const dySq = dy * dy;
        for (let gx = minX; gx <= maxX; gx++) {
          const nx = (gx + 0.5) / gridRes;
          const dx = nx - pos.x;
          const weight = Math.exp(-(dx * dx + dySq) / twoSigmaSq);
          const idx = gy * gridRes + gx;
          const val = grid[idx] + weight;
          grid[idx] = val;
          if (val > maxDensity) maxDensity = val;
        }
      }
    }

    if (maxDensity <= 0) return 0;

    const offscreen = document.createElement("canvas");
    offscreen.width = gridRes;
    offscreen.height = gridRes;
    const octx = offscreen.getContext("2d");
    if (!octx) return maxDensity;

    const img = octx.createImageData(gridRes, gridRes);
    const data = img.data;
    for (let i = 0; i < grid.length; i++) {
      const norm = grid[i] / maxDensity;
      const [r, g, b, a] = heatColorRGBA(norm);
      const p = i * 4;
      data[p] = r;
      data[p + 1] = g;
      data[p + 2] = b;
      data[p + 3] = a;
    }
    octx.putImageData(img, 0, 0);

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(offscreen, vp.x, vp.y, vp.w, vp.h);
    ctx.restore();

    return maxDensity;
  }

  private drawHeatmapScaleLegend(
    ctx: CanvasRenderingContext2D,
    vp: ViewportRect,
    peakDensity: number,
    totalHolds: number
  ): void {
    if (totalHolds === 0) return;
    const barW = 12;
    const barH = 128;
    const boxW = 66;
    const boxH = barH + 38;
    const bx = vp.x + vp.w + 10;
    const by = vp.y + 4;

    ctx.save();
    ctx.fillStyle = "rgba(11, 15, 23, 0.88)";
    ctx.strokeStyle = "rgba(45, 66, 99, 0.9)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 5);
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 8.5px "JetBrains Mono", Consolas, monospace';
    ctx.fillStyle = "#94A3B8";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText("DENSITY", bx + boxW / 2, by + 5);

    const gradX = bx + 9;
    const gradY = by + 20;
    for (let row = 0; row < barH; row++) {
      const t = 1 - row / (barH - 1);
      const [r, g, b] = heatColorRGBA(Math.max(0.05, t));
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(gradX, gradY + row, barW, 1);
    }
    ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
    ctx.strokeRect(gradX, gradY, barW, barH);

    // Numeric ticks
    const peakLabel = peakDensity >= 10 ? Math.round(peakDensity).toString() : peakDensity.toFixed(1);
    const midLabel = (peakDensity / 2).toFixed(1);
    ctx.font = '600 9px "JetBrains Mono", Consolas, monospace';
    ctx.fillStyle = "#E2E8F0";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText(peakLabel, gradX + barW + 6, gradY - 1);
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#94A3B8";
    ctx.fillText(midLabel, gradX + barW + 6, gradY + barH / 2);
    ctx.textBaseline = "bottom";
    ctx.fillText("0.0", gradX + barW + 6, gradY + barH + 1);
    ctx.restore();
  }

  private drawUtilityOverlay(
    ctx: CanvasRenderingContext2D,
    vp: ViewportRect,
    subtleMode: boolean
  ): void {
    ctx.save();
    for (const pt of vp.points) {
      if (pt.linkedUtilities.length === 0 || !pt.holdEvent.position) continue;
      const zKey = `${pt.holdEvent.mapName}::${pt.holdEvent.zoneId}`;
      const isFocused = !this.selectedZoneKey || this.selectedZoneKey === zKey;
      const alpha = isFocused ? (subtleMode ? 0.55 : 0.85) : 0.14;

      const holdPx = this.toPixel(vp, pt.holdEvent.position);
      const primary = pt.linkedUtilities[0];
      const uPos = primary.utilityEvent.position;
      if (!uPos) continue;
      const utilPx = this.toPixel(vp, uPos);

      // Curved setup-utility tether
      const midX = (utilPx.px + holdPx.px) / 2;
      const midY = (utilPx.py + holdPx.py) / 2 - 14;
      ctx.strokeStyle = `rgba(52, 211, 153, ${alpha})`;
      ctx.lineWidth = subtleMode ? 1.1 : 1.45;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(utilPx.px, utilPx.py);
      ctx.quadraticCurveTo(midX, midY, holdPx.px, holdPx.py);
      ctx.stroke();
      ctx.setLineDash([]);

      // Utility cast diamond marker
      const r = subtleMode ? 4.2 : 5.5;
      ctx.fillStyle = `rgba(16, 185, 129, ${alpha})`;
      ctx.strokeStyle = `rgba(6, 78, 59, ${alpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(utilPx.px, utilPx.py - r);
      ctx.lineTo(utilPx.px + r, utilPx.py);
      ctx.lineTo(utilPx.px, utilPx.py + r);
      ctx.lineTo(utilPx.px - r, utilPx.py);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (!subtleMode && isFocused) {
        const uType = primary.utilityEvent.utilityType ?? "recon";
        ctx.font = '700 7.5px "JetBrains Mono", Consolas, monospace';
        ctx.fillStyle = "#06281E";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(UTILITY_SHORT[uType], utilPx.px, utilPx.py + 0.5);
      }
    }
    ctx.restore();
  }

  private drawSightlinesLayer(
    ctx: CanvasRenderingContext2D,
    vp: ViewportRect,
    compact: boolean
  ): void {
    ctx.save();
    for (const pt of vp.points) {
      const h = pt.holdEvent;
      if (!h.position) continue;
      const zKey = `${h.mapName}::${h.zoneId}`;
      const isFocused = !this.selectedZoneKey || this.selectedZoneKey === zKey;
      const alpha = isFocused ? 0.92 : 0.2;
      const color = STANCE_COLORS[h.stance];

      const p0 = this.toPixel(vp, h.position);

      // Sightline dashed vector + arrow chevron
      if (h.targetPosition) {
        const p1 = this.toPixel(vp, h.targetPosition);
        // Shorten vector slightly in compact triptych mode for legibility
        const dx = p1.px - p0.px;
        const dy = p1.py - p0.py;
        const scale = compact ? 0.52 : 0.72;
        const ex = p0.px + dx * scale;
        const ey = p0.py + dy * scale;

        ctx.strokeStyle = color;
        ctx.globalAlpha = alpha * 0.55;
        ctx.lineWidth = compact ? 1 : 1.3;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(p0.px, p0.py);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.setLineDash([]);

        // Directional chevron
        const angle = Math.atan2(ey - p0.py, ex - p0.px);
        const head = compact ? 4 : 5.5;
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex - head * Math.cos(angle - 0.5), ey - head * Math.sin(angle - 0.5));
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex - head * Math.cos(angle + 0.5), ey - head * Math.sin(angle + 0.5));
        ctx.stroke();
      }

      // Pin dot
      ctx.globalAlpha = alpha;
      const radius = compact ? 3.2 : 4.6;
      ctx.fillStyle = color;
      ctx.strokeStyle = "#070B12";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(p0.px, p0.py, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // White crosshair halo when this hold converted into an opening pick
      if (pt.hadOpeningPick) {
        ctx.strokeStyle = "#F8FAFC";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(p0.px, p0.py, radius + 2.6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawZoneLabels(
    ctx: CanvasRenderingContext2D,
    vp: ViewportRect,
    bp: MapBlueprint,
    compact: boolean
  ): void {
    // In compact 3-map triptych mode, cap labels to top 3 populated zones per map to avoid pill crowding
    const topCompactIds = new Set<string>();
    if (compact) {
      const ranked = bp.zones
        .map((z) => ({
          id: z.id,
          holds: this.zoneStatsLookup.get(`${bp.mapName}::${z.id}`)?.holds ?? 0
        }))
        .filter((z) => z.holds > 0)
        .sort((a, b) => b.holds - a.holds)
        .slice(0, 3);
      for (const r of ranked) topCompactIds.add(r.id);
    }

    ctx.save();
    for (const zone of bp.zones) {
      const zKey = `${bp.mapName}::${zone.id}`;
      const stats = this.zoneStatsLookup.get(zKey);
      const holds = stats?.holds ?? 0;

      if (
        compact &&
        !topCompactIds.has(zone.id) &&
        this.hoveredZoneKey !== zKey &&
        this.selectedZoneKey !== zKey
      ) {
        continue;
      }

      const rawPx = vp.x + (zone.bounds.x + zone.bounds.w / 2) * vp.w;
      const rawPy = vp.y + zone.bounds.y * vp.h + (compact ? 10 : 12);
      const label = holds > 0 ? `${zone.shortLabel} (${holds})` : zone.shortLabel;

      ctx.font = `${holds > 0 ? 700 : 500} ${compact ? 8.5 : 10}px "JetBrains Mono", Consolas, monospace`;
      const tw = ctx.measureText(label).width;
      const pad = 4;
      const boxW = tw + pad * 2;
      const halfBoxW = boxW / 2;
      const boxH = compact ? 13 : 15;
      const halfBoxH = boxH / 2;
      const edgePad = compact ? 5 : 6;

      // Clamp label pill strictly inside viewport frame so narrow 3-Map Triptych edge zones
      // (e.g. "B Long", "C Long", "A Long") never get clipped by frame borders.
      const minX = vp.x + edgePad + halfBoxW;
      const maxX = vp.x + vp.w - edgePad - halfBoxW;
      const px = minX <= maxX ? Math.min(maxX, Math.max(minX, rawPx)) : vp.x + vp.w / 2;

      const minY = vp.y + edgePad + halfBoxH;
      const maxY = vp.y + vp.h - edgePad - halfBoxH;
      const py = minY <= maxY ? Math.min(maxY, Math.max(minY, rawPy)) : vp.y + vp.h / 2;

      ctx.fillStyle =
        this.selectedZoneKey === zKey
          ? "rgba(56, 189, 248, 0.92)"
          : holds > 0
            ? "rgba(11, 15, 23, 0.84)"
            : "rgba(11, 15, 23, 0.56)";
      ctx.beginPath();
      ctx.roundRect(px - halfBoxW, py - halfBoxH, boxW, boxH, 3);
      ctx.fill();

      ctx.fillStyle =
        this.selectedZoneKey === zKey
          ? "#070B12"
          : holds > 0
            ? "#F8FAFC"
            : "rgba(148, 163, 184, 0.75)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, px, py + 0.5);
    }
    ctx.restore();
  }

  private hitTest(clientX: number, clientY: number): {
    vp: ViewportRect | null;
    zone: ZoneDefinition | null;
    localX: number;
    localY: number;
  } {
    const rect = this.canvas.getBoundingClientRect();
    const mx = clientX - rect.left;
    const my = clientY - rect.top;

    for (const vp of this.viewports) {
      if (mx >= vp.x && mx <= vp.x + vp.w && my >= vp.y && my <= vp.y + vp.h) {
        const nx = (mx - vp.x) / vp.w;
        const ny = (my - vp.y) / vp.h;
        const bp = getMapBlueprint(vp.mapName);

        // Prefer exact bounding box hit
        let matched: ZoneDefinition | null = null;
        for (const z of bp.zones) {
          if (
            nx >= z.bounds.x &&
            nx <= z.bounds.x + z.bounds.w &&
            ny >= z.bounds.y &&
            ny <= z.bounds.y + z.bounds.h
          ) {
            matched = z;
            break;
          }
        }
        return { vp, zone: matched, localX: mx, localY: my };
      }
    }
    return { vp: null, zone: null, localX: mx, localY: my };
  }

  private handleMouseMove = (ev: MouseEvent): void => {
    const hit = this.hitTest(ev.clientX, ev.clientY);
    const nextHover = hit.vp && hit.zone ? `${hit.vp.mapName}::${hit.zone.id}` : null;

    if (nextHover !== this.hoveredZoneKey) {
      this.hoveredZoneKey = nextHover;
      this.draw();
    }

    if (hit.vp && hit.zone) {
      this.renderTooltip(hit.vp, hit.zone, hit.localX, hit.localY);
    } else {
      this.tooltip.classList.add("hidden");
    }
  };

  private handleMouseLeave = (): void => {
    if (this.hoveredZoneKey !== null) {
      this.hoveredZoneKey = null;
      this.draw();
    }
    this.tooltip.classList.add("hidden");
  };

  private handleClick = (ev: MouseEvent): void => {
    if (!this.result) return;
    const hit = this.hitTest(ev.clientX, ev.clientY);
    if (!hit.vp) {
      this.callbacks.onSelectZone(null);
      return;
    }

    // In 3-map triptych mode, clicking a map frame without a populated zone zooms into that map
    if (this.result.filters.map === "ALL" && !hit.zone) {
      this.callbacks.onSelectMap(hit.vp.mapName);
      return;
    }

    if (hit.zone) {
      const zKey = `${hit.vp.mapName}::${hit.zone.id}`;
      const next = this.selectedZoneKey === zKey ? null : zKey;
      this.callbacks.onSelectZone(next);
    }
  };

  private renderTooltip(
    vp: ViewportRect,
    zone: ZoneDefinition,
    localX: number,
    localY: number
  ): void {
    const zKey = `${vp.mapName}::${zone.id}`;
    const stats = this.zoneStatsLookup.get(zKey);

    const holds = stats?.holds ?? 0;
    const share = stats ? `${stats.sharePct}%` : "0.0%";
    const coverage = stats ? `${stats.sniperRoundCoveragePct}%` : "0.0%";
    const avgTime = stats ? `${stats.avgTimeSec}s` : "—";
    const pickPct = stats ? `${stats.openingPickPct}% (${stats.openingPicks})` : "0.0%";
    const utilPct = stats ? `${stats.prePeekUtilityPct}% (${stats.prePeekUtilityHolds})` : "0.0%";

    this.tooltip.innerHTML = `
      <div class="tooltip-head">
        <span>${zone.label}</span>
        <span class="stance-chip stance-${zone.stance}">${zone.stance}</span>
      </div>
      <div class="tooltip-grid">
        <span>Map</span><span>${vp.mapName}</span>
        <span>Holds</span><span>${holds}</span>
        <span>Share of Holds</span><span>${share}</span>
        <span>Sniper Rd Coverage</span><span>${coverage}</span>
        <span>Avg Hold Time</span><span>${avgTime}</span>
        <span>Opening Pick %</span><span>${pickPct}</span>
        <span>Pre-Peek Utility %</span><span>${utilPct}</span>
      </div>
      <div class="tooltip-rationale">${zone.rationale}</div>
    `;

    this.tooltip.classList.remove("hidden");
    const stageRect = this.canvas.getBoundingClientRect();
    const tipW = this.tooltip.offsetWidth || 235;
    const tipH = this.tooltip.offsetHeight || 165;
    const left = localX + 16 + tipW > stageRect.width ? Math.max(8, localX - tipW - 14) : localX + 16;
    const top = localY + 14 + tipH > stageRect.height ? Math.max(8, localY - tipH - 12) : localY + 14;
    this.tooltip.style.left = `${Math.round(left)}px`;
    this.tooltip.style.top = `${Math.round(top)}px`;
  }
}
