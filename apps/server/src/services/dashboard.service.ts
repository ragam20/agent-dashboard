import type { DashboardRepository } from "../repositories/dashboard.repository.ts";
import type { DashboardQuery } from "../types/dashboard.dto.ts";
import { filterHistory } from "./dashboard/filters.ts";
import { calendar, period } from "./dashboard/period.ts";
import { Tokens, type Usage } from "./dashboard/metrics.ts";

function rankings<T extends { id: string; name: string }>(metadata: Map<string, T>) {
  const groups = new Map<string, Tokens>();
  return {
    add(key: string | null, row: Usage) {
      const id = key ?? "unknown";
      const group = groups.get(id) ?? new Tokens();
      group.add(row);
      groups.set(id, group);
    },
    top() {
      return [...groups]
        .map(([id, value]) => ({
          ...metadata.get(id),
          id,
          name: metadata.get(id)?.name ?? "Unknown",
          tokens: String(value.total),
          partial: value.partial,
        }))
        .sort((a, b) =>
          a.tokens === b.tokens
            ? a.name.localeCompare(b.name) || a.id.localeCompare(b.id)
            : BigInt(a.tokens) > BigInt(b.tokens)
              ? -1
              : 1,
        )
        .slice(0, 5);
    },
  };
}
export class DashboardService {
  private readonly repo: DashboardRepository;
  constructor(repo: DashboardRepository) {
    this.repo = repo;
  }
  filters(agent?: string) {
    return this.repo.snapshot(() => this.repo.options(agent));
  }
  overview(q: DashboardQuery) {
    const asOf = Date.now();
    const bounds = period(q, asOf);
    const history = this.repo.snapshot(() => this.repo.read(q.agent, bounds));
    const { rows, models, running, coverage, usage, first, last } = filterHistory(
      history,
      q,
      bounds,
      asOf,
    );
    const { period: window, starts } = calendar(bounds, q.timezone, first, last);
    const projects = new Map(
      history.sessions.flatMap(({ project }) => (project ? [[project.id, project] as const] : [])),
    );
    const modelRank = rankings(models),
      projectRank = rankings(projects);
    const totals = new Tokens();
    let turns = 0,
      toolCalls = 0;
    for (const row of rows.values()) {
      turns += row.turns.size;
      toolCalls += row.toolCalls;
    }
    const buckets = starts.map(() => new Tokens());
    let timed = false;
    for (const item of usage) {
      totals.add(item);
      modelRank.add(item.modelId, item);
      projectRank.add(rows.get(item.sessionId)!.session.project?.id ?? null, item);
      if (item.at === null) continue;
      timed = true;
      let low = 0,
        high = starts.length;
      while (low + 1 < high) {
        const middle = Math.floor((low + high) / 2);
        if (starts[middle] <= item.at) low = middle;
        else high = middle;
      }
      buckets[low].add(item);
    }
    return {
      asOf,
      period: window,
      metrics: {
        tokens: totals.breakdown(),
        sessions: rows.size,
        turns,
        toolCalls,
        cacheHitRatio: totals.ratio(),
        runningSessions: running.length,
      },
      trend: timed
        ? starts.map((at, index) => ({
            at,
            tokens: String(buckets[index].total),
            partial: buckets[index].partial,
          }))
        : [],
      running: running.slice(0, 10),
      topModels: modelRank.top(),
      topProjects: projectRank.top(),
      coverage,
    };
  }
}
