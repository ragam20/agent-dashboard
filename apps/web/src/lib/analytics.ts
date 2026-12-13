import type { Prices, Usage } from "@/types/dashboard";
import { usageMetrics } from "./pricing";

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
