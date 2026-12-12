import { pagination } from "./dashboard/pagination.ts";
import { Cost, PriceBook } from "./dashboard/cost.ts";
import type { PricingRepository } from "../repositories/pricing.repository.ts";
import { HttpException } from "../exceptions/http.exception.ts";
import type { SessionRepository } from "../repositories/session.repository.ts";
import type { SessionQuery, TimelineQuery, TurnsQuery } from "../types/session.dto.ts";
import { dashboardQuery } from "../types/dashboard.dto.ts";
import { filterHistory, withStatus, type Summary } from "./dashboard/filters.ts";
import { period } from "./dashboard/period.ts";
import { Tokens, type Usage } from "./dashboard/metrics.ts";

function item(row: Summary) {
  return {
    ...row.session,
    models: [...row.models].sort(),
    turns: row.turns.size,
    lastActivityAt: row.last,
    tokens: String(row.tokens.total),
    partial: row.tokens.partial,
  };
}
export class SessionService {
  private readonly repo: SessionRepository;
  private readonly prices: PricingRepository;
  constructor(repo: SessionRepository, prices: PricingRepository) {
    this.prices = prices;
    this.repo = repo;
  }
  list(q: SessionQuery) {
    const now = Date.now(),
      bounds = period(q, now);
    const { history, prices } = this.repo.snapshot(() => ({
      history: this.repo.read(q.agent, bounds),
      prices: this.prices.versions(q.agent),
    }));
    const book = new PriceBook(prices);
    const { rows, coverage, usage } = filterHistory(history, q, bounds, now, q.query);
    const value = (row: Summary) =>
      q.sort === "tokens" ? row.tokens.total : q.sort === "turns" ? row.turns.size : row.last;
    const sorted = [...rows.values()].sort((a, b) => {
      const x = value(a),
        y = value(b);
      if (x === y) return a.session.id.localeCompare(b.session.id);
      if (x === null) return 1;
      if (y === null) return -1;
      return (x < y ? -1 : 1) * (q.order === "asc" ? 1 : -1);
    });
    const { page, limit } = q;
    const start = (page - 1) * limit;
    const selected = sorted.slice(start, start + limit);
    const costs = new Map(selected.map((row) => [row.session.id, new Cost()]));
    for (const event of usage) costs.get(event.sessionId)?.add(event, book);
    return {
      items: selected.map((row) => ({ ...item(row), cost: costs.get(row.session.id)!.summary() })),
      pagination: pagination(q, rows.size),
      coverage,
    };
  }
  private requireSession(id: string) {
    const session = this.repo.session(id);
    if (!session) throw new HttpException(404, "Session not found");
    return session;
  }

  detail(id: string) {
    return this.repo.snapshot(() => {
      const now = Date.now();
      const { agent, directory, parentId, externalParent } = this.requireSession(id);
      const history = this.repo.read(agent, null, id);
      const { rows, sessions } = filterHistory(
        history,
        dashboardQuery.parse({ range: "all" }),
        null,
        now,
      );
      const row = rows.get(id);
      const relatives = withStatus(this.repo.family(agent, id, parentId), now);
      const parent = relatives.find((ref) => ref.id === parentId) ?? unavailable(externalParent);
      const children = relatives.filter((ref) => ref.id !== parentId);
      const branch = this.repo.descendants(id, agent);
      const tree = new Tokens();
      const book = new PriceBook(this.prices.versions(agent));
      const ownCost = new Cost(),
        treeCost = new Cost();
      for (const usage of history.usage) {
        tree.add(usage);
        ownCost.add(usage, book);
        treeCost.add(usage, book);
      }
      for (const usage of branch.usage) {
        tree.add(usage);
        treeCost.add(usage, book);
      }
      return {
        ...sessions[0],
        workingDirectory: directory,
        models: row ? [...row.models].sort() : [],
        turns: history.turns.length,
        toolCalls: row?.toolCalls ?? 0,
        tokens: (row?.tokens ?? new Tokens()).sessionBreakdown(),
        treeTokens: tree.sessionBreakdown(),
        cost: ownCost.summary(),
        treeCost: treeCost.summary(),
        descendantCount: branch.count,
        parent,
        children,
        tools: toolSummary(this.repo.tools(id)),
      };
    });
  }

  timeline(id: string, q: TimelineQuery) {
    return this.repo.snapshot(() => {
      const { agent } = this.requireSession(id);
      if (q.turnId && !this.repo.ownsTurn(id, q.turnId))
        throw new HttpException(404, "Turn not found");
      const { rows, total } = this.repo.timeline(id, q);
      const external = rows.flatMap((row) => (row.related ? [row.related] : []));
      const refs = new Map(
        withStatus(this.repo.related(agent, external), Date.now()).map((ref) => [
          ref.externalId,
          ref,
        ]),
      );
      const items = rows.map((row) => ({
        id: row.id,
        type: row.type,
        occurredAt: row.occurredAt === null ? null : Number(row.occurredAt),
        turnId: row.turnId,
        externalTurnId: row.externalTurnId,
        model: row.model,
        reasoningEffort: row.reasoningEffort,
        toolName: row.toolName,
        status: row.status,
        tokens: row.type === "token_usage" ? breakdown([row]) : null,
        relatedSession: row.related ? (refs.get(row.related) ?? unavailable(row.related)) : null,
      }));
      return { items, pagination: pagination(q, total) };
    });
  }

  turns(id: string, q: TurnsQuery) {
    return this.repo.snapshot(() => {
      this.requireSession(id);
      const { turns, total, events, usage } = this.repo.turns(id, q);
      const byTurn = groupBy(usage, (row) => row.turnId);
      const activities = groupBy(events, (row) => row.turnId);
      const items = turns.map((turn) => {
        const { startedAt, endedAt } = turn;
        const durationMs =
          startedAt !== null && endedAt !== null && endedAt >= startedAt
            ? endedAt - startedAt
            : null;
        const facts = activities.get(turn.id) ?? [];
        const tokens = byTurn.get(turn.id) ?? [];
        const metadata = [...facts, ...tokens];
        const values = (key: "model" | "effort") =>
          [...new Set(metadata.flatMap((row) => (row[key] === null ? [] : [row[key]])))].sort();
        return {
          ...turn,
          durationMs,
          models: values("model"),
          reasoningEfforts: values("effort"),
          toolCalls: facts.reduce((sum, row) => sum + row.calls, 0),
          tokens: breakdown(tokens),
        };
      });
      return { items, pagination: pagination(q, total) };
    });
  }
}

function unavailable(externalId: string | null) {
  return externalId ? { id: null, externalId, status: null, lastActivityAt: null } : null;
}
function breakdown(rows: Usage[]) {
  const tokens = new Tokens();
  for (const row of rows) tokens.add(row);
  return tokens.sessionBreakdown();
}

type ToolEvent = ReturnType<SessionRepository["tools"]>[number];
function toolSummary(events: ToolEvent[]) {
  const calls = events.filter((row) => row.type === "tool_called");
  const groups = groupBy(events, (row) => row.callId);
  function outcome(call: ToolEvent) {
    if (!call.callId) return call.status ?? "unknown";
    const group = groups.get(call.callId)!;
    const compatible = (a: ToolEvent, b: ToolEvent) =>
      !a.turnId || !b.turnId || a.turnId === b.turnId;
    const matches = group.filter((row) => row.type === "tool_result" && compatible(call, row));
    const statuses = new Set<ToolEvent["status"]>();
    if (call.status) statuses.add(call.status);
    for (const result of matches) {
      // A result without a unique candidate cannot confirm either call.
      if (
        group.some(
          (other) => other !== call && other.type === "tool_called" && compatible(other, result),
        )
      )
        return "unknown";
      if (result.status) statuses.add(result.status);
    }
    return statuses.size === 1 ? [...statuses][0]! : "unknown";
  }
  return [...groupBy(calls, (row) => row.name)]
    .map(([name, rows]) => {
      const counts = { name, calls: rows.length, success: 0, failure: 0, cancelled: 0, unknown: 0 };
      for (const row of rows) counts[outcome(row)]++;
      return counts;
    })
    .sort((a, b) => b.calls - a.calls || (a.name ?? "").localeCompare(b.name ?? ""));
}

function groupBy<T>(rows: T[], key: (row: T) => string | null) {
  const groups = new Map<string | null, T[]>();
  for (const row of rows) {
    const id = key(row);
    const group = groups.get(id);
    if (group) group.push(row);
    else groups.set(id, [row]);
  }
  return groups;
}
