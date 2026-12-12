import { agentIds } from "../../types/onboarding.dto.ts";
import type { ProjectItem } from "../../types/project.dto.ts";
import type { filterHistory } from "./filters.ts";
import { Tokens } from "./metrics.ts";
import { Cost, type PriceBook } from "./cost.ts";

type Group = {
  id: string | null;
  name: string;
  directory: string | null;
  agents: Set<string>;
  sessions: number;
  tokens: Tokens;
  cost: Cost;
  lastActivityAt: number | null;
};

export function projectUsage(
  { rows, usage }: ReturnType<typeof filterHistory>,
  book: PriceBook,
): ProjectItem[] {
  const groups = new Map<string | null, Group>();
  for (const { session, last } of rows.values()) {
    const { project, agentId } = session;
    const id = project?.id ?? null;
    let group = groups.get(id);
    if (!group) {
      group = {
        id,
        name: project?.name ?? "Unknown",
        directory: project?.directory ?? null,
        agents: new Set(),
        sessions: 0,
        tokens: new Tokens(),
        cost: new Cost(),
        lastActivityAt: null,
      };
      groups.set(id, group);
    }
    group.agents.add(agentId);
    group.sessions++;
    if (last !== null && (group.lastActivityAt === null || last > group.lastActivityAt))
      group.lastActivityAt = last;
  }
  for (const event of usage) {
    const id = rows.get(event.sessionId)!.session.project?.id ?? null;
    const group = groups.get(id)!;
    group.tokens.add(event);
    group.cost.add(event, book);
  }
  return [...groups.values()]
    .sort((a, b) =>
      a.tokens.total === b.tokens.total
        ? a.name.localeCompare(b.name) || (a.id ?? "unknown").localeCompare(b.id ?? "unknown")
        : a.tokens.total > b.tokens.total
          ? -1
          : 1,
    )
    .map(({ agents, tokens, cost, ...project }) => ({
      ...project,
      agents: agentIds.filter((id) => agents.has(id)),
      tokens: String(tokens.total),
      partial: tokens.partial,
      hasUsage: cost.hasUsage,
      cost: cost.summary(),
    }));
}
