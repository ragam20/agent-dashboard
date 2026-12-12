import type { Prices, Scope, Usage } from "@/types/dashboard";
import { usageMetrics } from "./pricing";
import { slice, projectFor } from "./filters";

export function groupBy<T>(items: T[], key: (row: T) => string | null) {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const name = key(item) ?? "Unknown";
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name)!.push(item);
  }
  return Array.from(groups, ([name, rows]) => ({ name, rows }));
}
export function usageBy(rows: Usage[], key: "effort" | "modelId", prices: Prices) {
  return groupBy(rows, (row) => row[key])
    .map(({ name, rows }) => ({ name, ...usageMetrics(rows, prices) }))
    .sort((a, b) => b.tokens - a.tokens);
}
export function activityMetrics(scope: Scope, prices: Prices) {
  const { usage, turns, events } = scope;
  const calls = events.filter((event) => event.type === "tool-call");
  const durations = turns.flatMap((turn) =>
    turn.endedAt === null ? [] : [(turn.endedAt - turn.at) / 1000],
  );
  const turnIds = new Set([
    ...turns.map((row) => row.id),
    ...[...usage, ...events].flatMap((row) => (row.turnId ? [row.turnId] : [])),
  ]);
  return {
    ...usageMetrics(usage, prices),
    sessions: scope.sessions.length,
    turns: turnIds.size,
    calls: calls.length,
    errors: events.filter((row) => row.type === "error").length,
    tools: groupBy(calls, (event) => event.tool!)
      .map(({ name, rows }) => ({ name, value: rows.length }))
      .sort((a, b) => b.value - a.value),
    duration: durations.length
      ? durations.reduce((sum, value) => sum + value, 0) / durations.length
      : null,
    lastActivity: Math.max(...[...usage, ...turns, ...events].map((row) => row.at)),
  };
}
export function projectRows(scope: Scope, prices: Prices) {
  return groupBy(scope.sessions, (session) => projectFor(session)?.directory ?? null)
    .map(({ name, rows }) => ({
      directory: name,
      name: projectFor(rows[0])?.name ?? "Unknown",
      agents: [...new Set(rows.map((row) => row.agentId))],
      ...activityMetrics(slice(scope, rows), prices),
    }))
    .sort((a, b) => b.tokens - a.tokens);
}
