import type { History } from "../../repositories/session.repository.ts";
import type { DashboardQuery } from "../../types/dashboard.dto.ts";
import type { SessionQuery } from "../../types/session.dto.ts";
import { sessionStatus, type Lifecycle } from "./session-status.ts";
import { Tokens } from "./metrics.ts";
import type { Period } from "./period.ts";

const matches = (values: string[], value: string | null) =>
  !values.length || values.includes(value ?? "unknown");

export function matchesSession(
  session: { externalId: string; projectId: string | null; status: string | null },
  q: DashboardQuery,
  search: string,
) {
  return (
    matches(q.status, session.status) &&
    matches(q.project, session.projectId) &&
    session.externalId.toLowerCase().includes(search)
  );
}

type EventFact = Omit<History["events"][number], "at" | "first"> & {
  at: number | null;
  first: number | null;
};
export function filterHistory<Event extends EventFact>(
  history: Omit<History, "events"> & { events: Event[] },
  q: DashboardQuery,
  bounds: Period,
  now: number,
  query = "",
  onEvent?: (event: Event) => void,
) {
  const sessions = withStatus(history, now);
  const running = sessions
    .filter((s) => s.status === "Running")
    .sort((a, b) => (b.lastActivityAt ?? 0) - (a.lastActivityAt ?? 0) || a.id.localeCompare(b.id));
  const search = query.toLowerCase();
  const candidates = new Map(
    sessions
      .filter((s) => matchesSession({ ...s, projectId: s.project?.id ?? null }, q, search))
      .map((s) => [s.id, s]),
  );
  const models = new Map(history.models.map((model) => [model.id, model]));
  const coverage = {
    hasHistory: history.hasHistory,
    hasMatchingData: false,
    hasUnplacedRecords: false,
  };
  function inPeriod(at: number | null) {
    if (at === null) {
      coverage.hasUnplacedRecords = true;
      return !bounds;
    }
    return !bounds || (at >= bounds.start && at < bounds.end);
  }
  const tools = new Map<string | null, number>();
  let errors = 0;
  const selected = new Set<string>();
  if (q.tool.length)
    for (const event of history.events) {
      if (
        event.turnId &&
        event.calls > 0 &&
        candidates.has(event.sessionId) &&
        matches(q.tool, event.tool) &&
        inPeriod(event.at)
      )
        selected.add(event.turnId);
    }
  function summary(session: (typeof sessions)[number]) {
    return {
      session,
      turns: new Set<string>(),
      models: new Set<string>(),
      tokens: new Tokens(),
      toolCalls: 0,
      last: null as number | null,
    };
  }
  const rows = new Map<string, ReturnType<typeof summary>>();
  let first: number | null = null,
    last: number | null = null;
  function include(sessionId: string, turnId: string | null, at: number | null) {
    const session = candidates.get(sessionId);
    if (!session || (q.tool.length && (!turnId || !selected.has(turnId))) || !inPeriod(at)) return;
    const row = rows.get(sessionId) ?? summary(session);
    rows.set(sessionId, row);
    if (turnId) row.turns.add(turnId);
    if (at !== null) {
      first = Math.min(first ?? at, at);
      last = Math.max(last ?? at, at);
      row.last = Math.max(row.last ?? at, at);
    }
    return row;
  }
  if (!q.model.length && !q.effort.length)
    for (const turn of history.turns) {
      if (turn.startedAt !== null || turn.endedAt === null)
        include(turn.sessionId, turn.id, turn.startedAt);
      if (turn.endedAt !== null) include(turn.sessionId, turn.id, turn.endedAt);
    }
  function fact(record: EventFact | History["usage"][number]) {
    if (!matches(q.model, record.modelId) || !matches(q.effort, record.effort)) return;
    const row = include(record.sessionId, record.turnId, record.at);
    if (row && record.modelId) row.models.add(models.get(record.modelId)?.name ?? "Unknown");
    return row;
  }
  for (const event of history.events) {
    const row = fact(event);
    if (row) {
      onEvent?.(event);
      row.toolCalls += event.calls;
      if (event.calls) tools.set(event.tool, (tools.get(event.tool) ?? 0) + event.calls);
      if (row.session.agentId === "codex") errors += event.errors;
      if (event.first !== null) first = Math.min(first ?? event.first, event.first);
    }
  }
  const usage = history.usage.filter((item) => {
    const row = fact(item);
    if (!row) return false;
    row.tokens.add(item);
    return true;
  });
  coverage.hasMatchingData = rows.size > 0;
  return { sessions, rows, models, running, coverage, usage, first, last, tools, errors };
}
export type Summary =
  ReturnType<typeof filterHistory>["rows"] extends Map<string, infer R> ? R : never;

export function sortSessionSummaries(
  rows: Iterable<Summary>,
  q: Pick<SessionQuery, "sort" | "order">,
) {
  const value = (row: Summary) =>
    q.sort === "tokens" ? row.tokens.total : q.sort === "turns" ? row.turns.size : row.last;
  return [...rows].sort((a, b) => {
    const x = value(a),
      y = value(b);
    if (x === y) return a.session.id.localeCompare(b.session.id);
    if (x === null) return 1;
    if (y === null) return -1;
    return (x < y ? -1 : 1) * (q.order === "asc" ? 1 : -1);
  });
}

export function withStatus<T extends { id: string; lastActivityAt: number | null }>(
  history: {
    sessions: T[];
    turns: Pick<
      History["turns"][number],
      "sessionId" | "startedAt" | "endedAt" | "event" | "usage" | "outcome"
    >[];
  },
  now: number,
) {
  const lifecycle = new Map<string, Lifecycle[]>();
  for (const turn of history.turns) {
    const rows = lifecycle.get(turn.sessionId) ?? [];
    rows.push({ ...turn, activity: Math.max(turn.event ?? 0, turn.usage ?? 0) });
    lifecycle.set(turn.sessionId, rows);
  }
  return history.sessions.map((session) => {
    const turns = lifecycle.get(session.id) ?? [];
    const status = sessionStatus(turns, now);
    let last = session.lastActivityAt;
    for (const t of turns)
      for (const at of [t.startedAt, t.endedAt, t.activity])
        if (at !== null && at > 0) last = Math.max(last ?? at, at);
    return { ...session, lastActivityAt: last, status };
  });
}
