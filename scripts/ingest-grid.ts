import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { normalizeGridPayload } from "../src/data/gridNormalizer";

/**
 * Local Node-only GRID Open Access ingestion CLI.
 *
 * Security boundary:
 * - Reads `process.env.GRID_API_KEY` strictly inside this local Node CLI (or optional `.env` file).
 * - NEVER imported or bundled by the Vite static frontend.
 * - Exports a clean, keyless JSON snapshot that coaches drag-and-drop into the OpScope web UI.
 *
 * Usage:
 *   # Offline transform of a local GRID JSON / JSONL export (no API key needed):
 *   npm run grid:ingest -- --input path/to/grid-events.jsonl --out snapshots/series.json
 *
 *   # Live GRID Open Access Series State fetch (requires local GRID_API_KEY):
 *   npm run grid:ingest -- --series 2654321 --out snapshots/series-2654321.json
 */

const GRID_SERIES_STATE_ENDPOINT =
  "https://api-op.grid.gg/live-data-feed/series-state/graphql";

const SERIES_STATE_QUERY = `
query OpScopeSeriesState($seriesId: ID!) {
  seriesState(id: $seriesId) {
    id
    started
    finished
    teams {
      id
      name
    }
    games {
      id
      map {
        name
      }
      segments {
        id
        type
        sequenceNumber
        teams {
          id
          name
          side
          loadoutValue
          players {
            id
            name
            character {
              name
            }
            position {
              x
              y
            }
            inventory {
              items {
                name
              }
            }
          }
        }
      }
    }
  }
}
`;

function loadDotEnvIfPresent(): void {
  const envPath = resolve(process.cwd(), ".env");
  if (!existsSync(envPath)) return;
  const content = readFileSync(envPath, "utf-8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
    if (key && !(key in process.env)) {
      process.env[key] = val;
    }
  }
}

function parseArgs(argv: string[]): {
  input?: string;
  series?: string;
  out: string;
  help: boolean;
} {
  let input: string | undefined;
  let series: string | undefined;
  let out = "snapshots/grid-scouting-snapshot.json";
  let help = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg === "--input" && argv[i + 1]) {
      input = argv[++i];
    } else if (arg === "--series" && argv[i + 1]) {
      series = argv[++i];
    } else if (arg === "--out" && argv[i + 1]) {
      out = argv[++i];
    }
  }
  return { input, series, out, help };
}

function parseJsonOrJsonl(rawText: string): unknown {
  const trimmed = rawText.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    return trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => JSON.parse(l));
  }
}

async function fetchGridSeriesState(seriesId: string, apiKey: string): Promise<unknown> {
  const response = await fetch(GRID_SERIES_STATE_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey
    },
    body: JSON.stringify({
      query: SERIES_STATE_QUERY,
      variables: { seriesId }
    })
  });

  if (!response.ok) {
    throw new Error(`GRID GraphQL request failed: ${response.status} ${response.statusText}`);
  }

  const body = (await response.json()) as {
    data?: { seriesState?: unknown };
    errors?: Array<{ message: string }>;
  };

  if (body.errors && body.errors.length > 0) {
    throw new Error(`GRID GraphQL errors: ${body.errors.map((e) => e.message).join("; ")}`);
  }
  if (!body.data?.seriesState) {
    throw new Error(`GRID returned no seriesState for seriesId=${seriesId}.`);
  }

  // Transform segment snapshots into event records if raw event list wasn't provided
  const ss = body.data.seriesState as {
    id: string;
    games?: Array<{
      id: string;
      map?: { name?: string };
      segments?: Array<{
        sequenceNumber?: number;
        teams?: Array<{
          name?: string;
          side?: string;
          loadoutValue?: number;
          players?: Array<{
            name?: string;
            character?: { name?: string };
            position?: { x: number; y: number };
            inventory?: { items?: Array<{ name?: string }> };
          }>;
        }>;
      }>;
    }>;
  };

  const extractedEvents: Record<string, unknown>[] = [];
  for (const game of ss.games ?? []) {
    const mapName = game.map?.name ?? "Ascent";
    const matchId = `GRID-${ss.id}-${game.id}`;
    for (const seg of game.segments ?? []) {
      const roundNumber = seg.sequenceNumber ?? 1;
      const teams = seg.teams ?? [];
      for (const team of teams) {
        const opp = teams.find((t) => t.name !== team.name);
        for (const player of team.players ?? []) {
          const items = player.inventory?.items ?? [];
          const heavy = items.find((it) =>
            /operator|outlaw|marshal|odin/i.test(it.name ?? "")
          );
          if (!heavy?.name) continue;
          extractedEvents.push({
            matchId,
            seriesLabel: `GRID-${ss.id}`,
            mapName,
            roundNumber,
            roundTimeSec: 0,
            teamName: team.name ?? "Team",
            opponentName: opp?.name ?? "Opponent",
            playerName: player.name ?? "Player",
            agentLabel: player.character?.name ?? "Agent",
            side: team.side ?? "defense",
            teamLoadoutValue: team.loadoutValue ?? 20000,
            eventType: "weapon_buy",
            weapon: heavy.name
          });
          if (player.position) {
            extractedEvents.push({
              matchId,
              seriesLabel: `GRID-${ss.id}`,
              mapName,
              roundNumber,
              roundTimeSec: 12,
              teamName: team.name ?? "Team",
              opponentName: opp?.name ?? "Opponent",
              playerName: player.name ?? "Player",
              agentLabel: player.character?.name ?? "Agent",
              side: team.side ?? "defense",
              teamLoadoutValue: team.loadoutValue ?? 20000,
              eventType: "sniper_hold",
              weapon: heavy.name,
              position: player.position
            });
          }
        }
      }
    }
  }

  return {
    seriesId: ss.id,
    datasetName: `GRID Series ${ss.id}`,
    events: extractedEvents
  };
}

async function main(): Promise<void> {
  loadDotEnvIfPresent();
  const args = parseArgs(process.argv.slice(2));

  if (args.help || (!args.input && !args.series)) {
    console.log(
      [
        "OpScope Local GRID Ingestion CLI (Zero Frontend API Key Exposure)",
        "",
        "Usage:",
        "  npm run grid:ingest -- --input <path/to/grid.json|jsonl> --out <snapshot.json>",
        "  npm run grid:ingest -- --series <GRID_SERIES_ID> --out <snapshot.json>",
        "",
        "Environment (required ONLY for --series live fetch):",
        "  GRID_API_KEY=<your local GRID Open Access key>"
      ].join("\n")
    );
    process.exit(args.help ? 0 : 1);
  }

  let rawPayload: unknown;
  if (args.input) {
    const absInput = resolve(process.cwd(), args.input);
    const rawText = readFileSync(absInput, "utf-8");
    rawPayload = parseJsonOrJsonl(rawText);
  } else if (args.series) {
    const apiKey = process.env.GRID_API_KEY;
    if (!apiKey || apiKey === "your_grid_open_access_key_here") {
      console.error(
        "[OpScope] Error: GRID_API_KEY is not set in local environment or .env.\n" +
          "For offline conversion, pass --input <path/to/grid-export.json>."
      );
      process.exit(1);
    }
    rawPayload = await fetchGridSeriesState(args.series, apiKey);
  }

  const { dataset, warnings } = normalizeGridPayload(rawPayload, {
    forceSource: "grid"
  });

  const absOut = resolve(process.cwd(), args.out);
  mkdirSync(dirname(absOut), { recursive: true });
  writeFileSync(absOut, `${JSON.stringify(dataset, null, 2)}\n`, "utf-8");

  console.log(
    `[OpScope] Normalized GRID snapshot written to ${absOut}\n` +
      `  Matches: ${dataset.matches.length} | Events: ${dataset.events.length} | Warnings: ${warnings.length}`
  );
  if (warnings.length > 0) {
    for (const w of warnings.slice(0, 10)) {
      console.warn(`  - ${w}`);
    }
  }
}

main().catch((err) => {
  console.error("[OpScope] GRID ingestion failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
