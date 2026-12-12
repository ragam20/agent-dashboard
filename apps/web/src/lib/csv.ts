import type { Prices, Scope } from "@/types/dashboard";
import { activityMetrics } from "./analytics";
import { projectFor, slice } from "./filters";
import { usageMetrics, type Metrics } from "./pricing";
import { inPeriod, type Period } from "./dates";
import { models } from "./dummy";

export const exportsByType = {
  sessions: "Session summaries",
  token: "Token usage",
  cost: "Estimated costs",
  activity: "Activity metadata",
  pricing: "Model pricing",
};
export type ExportType = keyof typeof exportsByType;
type Cell = number | string | null | undefined;
function escapeCell(value: Cell) {
  let text = String(value ?? "Unknown");
  if (typeof value === "string" && /^([\t\r\n]|\s*[=+@-])/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
function pricing(metrics: Metrics) {
  return [
    metrics.cost,
    metrics.cost === null ? "Unpriced" : metrics.partial ? "Partial" : "Complete",
    metrics.coverage,
    metrics.unknown.size ? "Incomplete" : "Complete",
  ];
}
const costHeaders = ["Estimated USD", "Pricing status", "Coverage %", "Token data"];
const iso = (at: number) => new Date(at).toISOString();
export function downloadCsv(type: ExportType, scope: Scope, prices: Prices, period: Period | null) {
  const rows: Cell[][] = [];
  const identity = ["Agent", "Session ID", "Directory"];
  for (const session of scope.sessions) {
    const details = slice(scope, [session]);
    const columns = [session.agentId, session.externalId, projectFor(session)?.directory];
    if (type === "sessions") {
      const metrics = activityMetrics(details, prices);
      rows.push([
        ...columns,
        [
          ...new Set([...details.usage, ...details.turns].map((row) => row.modelId ?? "Unknown")),
        ].join(", "),
        session.status,
        iso(metrics.lastActivity),
        metrics.turns,
        metrics.tokens,
        ...pricing(metrics),
      ]);
    }
    if (type === "token" || type === "cost") {
      for (const row of details.usage) {
        const metrics = usageMetrics([row], prices);
        const fields =
          type === "token"
            ? [
                row.input,
                row.output,
                row.read,
                row.write,
                row.reasoning,
                metrics.tokens,
                metrics.unknown.size ? "Incomplete" : "Complete",
              ]
            : pricing(metrics);
        rows.push([...columns, iso(row.at), row.turnId, row.modelId, row.effort, ...fields]);
      }
    }
    if (type === "activity") {
      for (const event of details.events)
        rows.push([
          ...columns,
          iso(event.at),
          event.turnId,
          event.type,
          event.tool,
          event.modelId,
          event.childId,
        ]);
    }
  }
  if (type === "pricing") {
    for (const model of models) {
      const usage = scope.usage.filter((row) => row.modelId === model.id);
      if (!usage.length && !scope.turns.some((turn) => turn.modelId === model.id)) continue;
      const versions = prices[model.id] ?? [];
      const applicable = new Set(
        usage.map((row) => versions.findLast((rate) => rate.effective <= row.at)),
      );
      if (!versions.length || applicable.has(undefined)) {
        rows.push([model.agentId, model.id, "Price not configured", null, null, null, null]);
      }
      for (const version of versions) {
        if (!inPeriod(version.effective, period) && !applicable.has(version)) continue;
        rows.push([
          model.agentId,
          model.id,
          iso(version.effective),
          version.input,
          version.output,
          version.read,
          version.write,
        ]);
      }
    }
  }
  const usageHeaders = [...identity, "Timestamp UTC", "Turn ID", "Model", "Effort"];
  const headers = {
    sessions: [
      ...identity,
      "Models",
      "Status",
      "Last activity UTC",
      "Turns",
      "Known tokens",
      ...costHeaders,
    ],
    token: [
      ...usageHeaders,
      "Input",
      "Output",
      "Cache read",
      "Cache write",
      "Reasoning",
      "Known tokens",
      "Token data",
    ],
    activity: [...identity, "Timestamp UTC", "Turn ID", "Event", "Tool", "Model", "Child session"],
    cost: [...usageHeaders, ...costHeaders],
    pricing: [
      "Agent",
      "Model",
      "Effective UTC",
      "Input USD/M",
      "Output USD/M",
      "Read USD/M",
      "Write USD/M",
    ],
  };
  const csv = [headers[type], ...rows].map((row) => row.map(escapeCell).join(",")).join("\r\n");
  const href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = "demo-" + type + ".csv";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
