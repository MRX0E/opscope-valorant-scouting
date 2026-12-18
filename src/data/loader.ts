import { normalizeGridPayload, type NormalizationResult } from "./gridNormalizer";
import type { ScoutingDataset } from "./types";

export class SnapshotValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SnapshotValidationError";
  }
}

export interface LoadedDatasetState {
  dataset: ScoutingDataset;
  badgeLabel: "FICTIONAL SAMPLE DATA" | "IMPORTED GRID SNAPSHOT";
  warnings: string[];
}

export function getProvenanceBadge(
  source: "sample" | "grid"
): "FICTIONAL SAMPLE DATA" | "IMPORTED GRID SNAPSHOT" {
  return source === "grid" ? "IMPORTED GRID SNAPSHOT" : "FICTIONAL SAMPLE DATA";
}

/**
 * Loads the built-in deterministic sample pack from public/data/sample-scouting-pack.json.
 * Uses relative/BASE_URL resolution so the app works identically on localhost, Cloudflare Pages, and GitHub Pages.
 */
export async function loadSampleDataset(
  fetchImpl: typeof fetch = fetch,
  baseUrl = "./"
): Promise<LoadedDatasetState> {
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  const url = `${normalizedBase}data/sample-scouting-pack.json`;
  const response = await fetchImpl(url);
  if (!response.ok) {
    throw new SnapshotValidationError(
      `Failed to load bundled sample pack (${response.status} ${response.statusText}) from ${url}.`
    );
  }
  const raw = (await response.json()) as unknown;
  const result = normalizeGridPayload(raw, { forceSource: "sample" });
  return {
    dataset: result.dataset,
    badgeLabel: getProvenanceBadge(result.dataset.source),
    warnings: result.warnings
  };
}

/**
 * Pure browser-memory parser for user-selected or dragged-and-dropped GRID JSON / JSONL snapshots.
 * Never makes network calls and never touches any API keys.
 */
export function parseImportedGridSnapshot(
  rawText: string,
  fileName?: string
): LoadedDatasetState {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new SnapshotValidationError("The uploaded file is empty.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    // Support JSONL (newline-delimited GRID event exports)
    const lines = trimmed
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    if (lines.length === 0) {
      throw new SnapshotValidationError("Invalid JSON: file could not be parsed.");
    }
    try {
      parsed = lines.map((line) => JSON.parse(line));
    } catch (jsonlErr) {
      const msg = jsonlErr instanceof Error ? jsonlErr.message : String(jsonlErr);
      throw new SnapshotValidationError(
        `Invalid JSON / JSONL snapshot format: ${msg}`
      );
    }
  }

  let normalized: NormalizationResult;
  try {
    normalized = normalizeGridPayload(parsed, {
      forceSource: "grid",
      datasetName: fileName ? `GRID Snapshot — ${fileName}` : undefined
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new SnapshotValidationError(msg);
  }

  return {
    dataset: normalized.dataset,
    badgeLabel: getProvenanceBadge("grid"),
    warnings: normalized.warnings
  };
}
