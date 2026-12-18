import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { runScoutingAnalysis } from "../src/analysis/insights";
import { DEFAULT_FILTERS } from "../src/analysis/tendency";
import { normalizeGridPayload } from "../src/data/gridNormalizer";
import {
  getProvenanceBadge,
  parseImportedGridSnapshot,
  SnapshotValidationError
} from "../src/data/loader";

const fixturePath = resolve(process.cwd(), "tests/fixtures/mock-grid-snapshot.json");
const fixtureRaw = readFileSync(fixturePath, "utf-8");

describe("GRID snapshot normalizer & browser-memory loader", () => {
  it("imports mock-grid-snapshot.json, switches provenance badge to IMPORTED GRID SNAPSHOT, and runs analysis cleanly", () => {
    const loaded = parseImportedGridSnapshot(fixtureRaw, "mock-grid-snapshot.json");

    expect(loaded.dataset.source).toBe("grid");
    expect(loaded.badgeLabel).toBe("IMPORTED GRID SNAPSHOT");
    expect(getProvenanceBadge("sample")).toBe("FICTIONAL SAMPLE DATA");
    expect(loaded.dataset.matches.length).toBe(2);

    // Malformed events (unsupported map + Classic pistol buy) should generate warnings without throwing
    expect(loaded.warnings.length).toBeGreaterThanOrEqual(2);

    const analysis = runScoutingAnalysis(loaded.dataset, DEFAULT_FILTERS);
    expect(analysis.summary.totalHolds).toBe(4); // 3 explicit sniper_holds + 1 synthesized from kill-only R5 event
    expect(analysis.transfers.topEdge?.fromPlayer).toBe("Orchid");
    expect(analysis.transfers.topEdge?.toPlayer).toBe("Zephyr");
    expect(analysis.utilityCombo.holdsWithSetupUtility).toBe(3);
  });

  it("maps raw GRID world coordinates into clamped [0, 1] schematic space and derives deterministic zones", () => {
    const loaded = parseImportedGridSnapshot(fixtureRaw);
    for (const ev of loaded.dataset.events) {
      expect(ev.source).toBe("grid");
      expect(ev.zoneId.length).toBeGreaterThan(0);
      expect(["aggressive", "passive", "retake"]).toContain(ev.stance);
      if (ev.position) {
        expect(ev.position.x).toBeGreaterThanOrEqual(0);
        expect(ev.position.x).toBeLessThanOrEqual(1);
        expect(ev.position.y).toBeGreaterThanOrEqual(0);
        expect(ev.position.y).toBeLessThanOrEqual(1);
      }
    }
  });

  it("maps raw GRID ability names to standardized utilityType categories", () => {
    const loaded = parseImportedGridSnapshot(fixtureRaw);
    const utils = loaded.dataset.events.filter((e) => e.eventType === "setup_utility_cast");
    const types = new Set(utils.map((u) => u.utilityType));
    expect(types.has("recon")).toBe(true); // Recon Bolt
    expect(types.has("smoke")).toBe(true); // Dark Cover
    expect(types.has("stun")).toBe(true);  // Fault Line
  });

  it("supports newline-delimited JSONL GRID event streams", () => {
    const jsonl = [
      JSON.stringify({
        matchId: "JL-1",
        mapName: "Bind",
        roundNumber: 4,
        roundTimeSec: 11,
        teamName: "Nova",
        playerName: "Ray",
        agentLabel: "Jett",
        side: "defense",
        type: "sniper_hold",
        weapon: "Operator",
        position: { x: 0.15, y: 0.54 }
      }),
      JSON.stringify({
        matchId: "JL-1",
        mapName: "Bind",
        roundNumber: 4,
        roundTimeSec: 9,
        teamName: "Nova",
        playerName: "Sol",
        agentLabel: "Fade",
        side: "defense",
        type: "player-used-ability",
        abilityName: "Haunt",
        position: { x: 0.21, y: 0.25 }
      })
    ].join("\n");

    const loaded = parseImportedGridSnapshot(jsonl, "stream.jsonl");
    expect(loaded.badgeLabel).toBe("IMPORTED GRID SNAPSHOT");
    expect(loaded.dataset.events).toHaveLength(2);
    expect(loaded.dataset.events[0].utilityType).toBe("recon");
  });

  it("rejects empty, invalid JSON, or zero-valid-event payloads with SnapshotValidationError", () => {
    expect(() => parseImportedGridSnapshot("")).toThrow(SnapshotValidationError);
    expect(() => parseImportedGridSnapshot("{not valid json")).toThrow(SnapshotValidationError);
    expect(() => parseImportedGridSnapshot(JSON.stringify({ events: [] }))).toThrow(
      SnapshotValidationError
    );
    expect(() => normalizeGridPayload({ hello: "world" })).toThrow();
  });
});
