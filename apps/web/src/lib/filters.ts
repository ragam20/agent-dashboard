import type { Scope, Session } from "@/types/dashboard";
import { inPeriod, type Period } from "./dates";

export const projectFor = (session: Session) => session.project;

export function modelsFor(source: Scope) {
  const sessions = new Map(source.sessions.map(({ id, agentId }) => [id, agentId]));
  const models = new Map<string, string>();
  for (const { modelId, sessionId } of [...source.turns, ...source.usage]) {
    const agentId = sessions.get(sessionId);
    if (modelId && agentId) models.set(modelId, agentId);
  }
  return Array.from(models, ([id, agentId]) => ({ id, agentId }));
}
export const globalKeys = ["agent", "range", "from", "to"];
export function globalParams(params: URLSearchParams) {
  return new URLSearchParams([...params].filter(([key]) => globalKeys.includes(key)));
}
export function slice(source: Scope, sessions: Session[], period: Period | null = null): Scope {
  const ids = new Set(sessions.map((session) => session.id));
  const matches = (row: { sessionId: string; at: number }) =>
    ids.has(row.sessionId) && inPeriod(row.at, period);
  const usage = source.usage.filter(matches);
  const events = source.events.filter(matches);
  const turns = source.turns.filter(matches);
  const active = new Set([...usage, ...events, ...turns].map((row) => row.sessionId));
  return { sessions: sessions.filter((session) => active.has(session.id)), usage, events, turns };
}
export function filtered(source: Scope, params: URLSearchParams, period: Period | null) {
  const agent = params.get("agent");
  const matches = (key: string, value: string | null) => {
    const choices = params.getAll(key);
    return !choices.length || choices.includes(value ?? "unknown");
  };
  const query = params.get("query")?.trim().toLowerCase();
  const sessions = source.sessions.filter(
    (session) =>
      (!agent || session.agentId === agent) &&
      (!query || session.externalId.toLowerCase().includes(query)) &&
      matches("status", session.status) &&
      matches("project", projectFor(session)?.directory ?? null),
  );
  const scope = slice(source, sessions, period);
  if (!["model", "effort", "tool"].some((key) => params.has(key))) return scope;
  // Match a turn once, even when it has several qualifying calls or usage records.
  const tools = new Set(
    scope.events
      .filter((event) => event.type === "tool-call" && matches("tool", event.tool ?? null))
      .map((event) => event.turnId),
  );
  const matchesRecord = (row: Scope["usage"][number] | Scope["turns"][number]) => {
    const turnId = "turnId" in row ? row.turnId : row.id;
    return (
      matches("model", row.modelId) &&
      matches("effort", row.effort) &&
      (!params.has("tool") || (turnId !== null && tools.has(turnId)))
    );
  };
  const usage = scope.usage.filter(matchesRecord);
  const turns = scope.turns.filter(matchesRecord);
  const turnIds = new Set([...turns.map((row) => row.id), ...usage.map((row) => row.turnId)]);
  const events = scope.events.filter((event) => {
    if (!event.turnId)
      return (
        event.type === "usage" &&
        usage.some((row) => row.sessionId === event.sessionId && row.at === event.at)
      );
    if (!turnIds.has(event.turnId)) return false;
    return !event.tool || matches("tool", event.tool);
  });
  return slice({ sessions, usage, turns, events }, sessions);
}
export function descendants(sessions: Session[], id: string): Session[] {
  return sessions
    .filter((row) => row.parentId === id)
    .flatMap((child) => [child, ...descendants(sessions, child.id)]);
}
