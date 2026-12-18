import type { CoachInsight } from "../data/types";

const CATEGORY_META: Record<
  CoachInsight["category"],
  { tag: string; css: string }
> = {
  position: { tag: "POSITION", css: "" },
  timing: { tag: "TIMING SHIFT", css: "" },
  economy: { tag: "ECONOMY", css: "cat-economy" },
  utility_combo: { tag: "UTILITY TELL", css: "cat-utility" },
  transfer: { tag: "WEAPON RELAY", css: "cat-transfer" }
};

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function renderInsightCards(
  container: HTMLElement,
  insights: CoachInsight[]
): void {
  container.innerHTML = insights
    .map((ins) => {
      const meta = CATEGORY_META[ins.category];
      const confClass = ins.lowSample ? "conf-low" : "conf-ok";
      const confBadge = ins.lowSample
        ? `⚠ LOW SAMPLE (n = ${ins.sampleRounds} < 20) — Treat as early tendency`
        : `✓ HIGH CONFIDENCE (n = ${ins.sampleRounds} rounds)`;

      return `
        <article class="insight-card ${ins.lowSample ? "is-low-sample" : ""}" data-insight-id="${escapeHtml(ins.id)}">
          <div class="insight-card-top">
            <div class="insight-category">
              <span class="cat-tag ${meta.css}">${meta.tag}</span>
              <span>${escapeHtml(ins.title)}</span>
            </div>
            <span class="metric-pill">${escapeHtml(ins.metricPrimary)}</span>
          </div>
          <p class="insight-headline">${escapeHtml(ins.headline)}</p>
          <div class="insight-counter">
            <strong>Counter-Call:</strong> ${escapeHtml(ins.counterCall)}
          </div>
          <div class="insight-foot">
            <span class="conf-badge ${confClass}">${escapeHtml(confBadge)}</span>
            <span class="evidence-mini">
              Matches: ${ins.evidence.matches} · Rounds: ${ins.evidence.rounds} · Events: ${ins.evidence.events}
            </span>
          </div>
        </article>
      `;
    })
    .join("");
}
