import { projectUsage } from "./dashboard/projects.ts";
import { pagination } from "./dashboard/pagination.ts";
import type { ProjectQuery, ProjectsResponse } from "../types/project.dto.ts";
import { dashboardQuery } from "../types/dashboard.dto.ts";
import { historical, compare, groups, trends } from "./dashboard/analytics.ts";
import { PriceBook } from "./dashboard/cost.ts";
import type { PricingRepository } from "../repositories/pricing.repository.ts";
import type { DashboardRepository } from "../repositories/dashboard.repository.ts";
import type { DashboardQuery } from "../types/dashboard.dto.ts";
import { filterHistory } from "./dashboard/filters.ts";
import { calendar, period, previousPeriod } from "./dashboard/period.ts";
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
  private readonly prices: PricingRepository;
  constructor(repo: DashboardRepository, prices: PricingRepository) {
    this.prices = prices;
    this.repo = repo;
  }
  filters(agent?: string) {
    return this.repo.snapshot(() => this.repo.options(agent));
  }
  projects(query: ProjectQuery): ProjectsResponse {
    const asOf = Date.now();
    const { agent, page, limit, ...periodQuery } = query;
    const q = dashboardQuery.parse({ agent, ...periodQuery });
    const bounds = period(q, asOf);
    const { history, prices } = this.repo.snapshot(() => ({
      history: this.repo.read(agent, bounds),
      prices: this.prices.versions(agent),
    }));
    const data = filterHistory(history, q, bounds, asOf);
    const projects = projectUsage(data, new PriceBook(prices));
    return {
      asOf,
      items: projects.slice((page - 1) * limit, page * limit),
      pagination: pagination(query, projects.length),
      coverage: data.coverage,
    };
  }

  private report(q: DashboardQuery) {
    const asOf = Date.now();
    const bounds = period(q, asOf);
    const prior = previousPeriod(bounds, q.timezone);
    const { history, previous, prices } = this.repo.snapshot(() => ({
      history: this.repo.read(q.agent, bounds),
      previous: prior ? this.repo.facts(q.agent, prior) : null,
      prices: this.prices.versions(q.agent),
    }));
    const book = new PriceBook(prices);
    const data = filterHistory(history, q, bounds, asOf);
    const active = historical(data, history.turns, book);
    const comparison = previous
      ? {
          period: calendar(prior, q.timezone, null, null).period,
          metrics: compare(
            active.values,
            historical(
              filterHistory({ ...history, ...previous }, q, prior, asOf),
              history.turns,
              book,
            ).values,
          ),
        }
      : null;
    const { period: window, starts } = calendar(bounds, q.timezone, data.first, data.last);
    return {
      base: { asOf, period: window, comparison, coverage: data.coverage },
      active,
      data,
      book,
      trend: trends(data.usage, starts, book),
    };
  }

  analytics(q: DashboardQuery) {
    const { base, active, data, book, trend } = this.report(q);
    const tools = [...data.tools]
      .map(([name, calls]) => ({ name, calls }))
      .sort((a, b) => b.calls - a.calls || (a.name ?? "").localeCompare(b.name ?? ""));
    return {
      ...base,
      token: { ...active.token, trend: trend.token },
      model: { ...active.model, ...groups(data, book) },
      cost: { summary: active.metrics.cost, trend: trend.cost },
      activity: { ...active.activity, tools },
    };
  }

  overview(q: DashboardQuery) {
    const { base, active, data, trend } = this.report(q);
    const projects = new Map(
      data.sessions.flatMap(({ project }) => (project ? [[project.id, project] as const] : [])),
    );
    const modelRank = rankings(data.models),
      projectRank = rankings(projects);
    for (const item of data.usage) {
      modelRank.add(item.modelId, item);
      projectRank.add(data.rows.get(item.sessionId)!.session.project?.id ?? null, item);
    }
    return {
      ...base,
      metrics: { ...active.metrics, runningSessions: data.running.length },
      trend: trend.token,
      running: data.running.slice(0, 10),
      topModels: modelRank.top(),
      topProjects: projectRank.top(),
    };
  }
}
