import { agentIds, catalog } from "../types/agent-catalog.ts";
import type { DashboardDatabase } from "./client.ts";
import { agents, appSettings } from "./schema/index.ts";

export function seedDatabase(db: DashboardDatabase) {
  db.transaction((tx) => {
    const disabledAt = tx
      .select()
      .from(agents)
      .all()
      .find((agent) => agent.profileDisabledAt !== null)?.profileDisabledAt;
    tx.insert(agents)
      .values(agentIds.map((id) => ({ id, name: catalog[id].name, profileDisabledAt: disabledAt })))
      .onConflictDoNothing({ target: agents.id })
      .run();
    tx.insert(appSettings).values({ id: 1n }).onConflictDoNothing({ target: appSettings.id }).run();
  });
}
