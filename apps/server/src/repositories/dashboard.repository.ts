import { and, eq } from "drizzle-orm";
import {
  activityEvents as e,
  tokenUsages as u,
  projects as p,
  sessions as s,
} from "../db/index.ts";
import { statuses } from "../types/dashboard.dto.ts";
import { SessionRepository } from "./session.repository.ts";

export class DashboardRepository extends SessionRepository {
  options(agent?: string) {
    const db = this.db;
    const projects = db
      .selectDistinct({ id: p.id, name: p.name, directory: p.workingDirectory })
      .from(s)
      .leftJoin(p, eq(s.projectId, p.id))
      .where(agent ? eq(s.agentId, agent) : undefined)
      .orderBy(p.name, p.workingDirectory)
      .all();
    const tools = db
      .selectDistinct({ tool: e.toolName })
      .from(e)
      .where(and(eq(e.eventType, "tool_called"), agent ? eq(e.agentId, agent) : undefined))
      .all()
      .map((row) => row.tool);
    const facts = [e, u].flatMap((table) =>
      db
        .selectDistinct({ effort: table.reasoningEffort, model: table.modelId })
        .from(table)
        .where(agent ? eq(table.agentId, agent) : undefined)
        .all(),
    );
    const sorted = (values: (string | null)[]) =>
      [...new Set(values.filter((v) => v !== null))].sort((a, b) => a.localeCompare(b));
    return {
      projects: projects.filter((p) => p.id !== null),
      models: this.models(agent),
      statuses,
      efforts: sorted(facts.map((f) => f.effort)),
      tools: sorted(tools),
      unknown: {
        project: projects.some((p) => !p.id),
        model: facts.some((f) => !f.model),
        effort: facts.some((f) => !f.effort),
        tool: tools.includes(null),
      },
    };
  }
}
