import type { DashboardDatabase } from "./client.ts";
import { agents, appSettings } from "./schema/index.ts";

export function seedDatabase(db: DashboardDatabase) {
  db.transaction((tx) => {
    tx.insert(agents)
      .values([
        { id: "codex", name: "Codex" },
        { id: "claude-code", name: "Claude Code" },
      ])
      .onConflictDoNothing({ target: agents.id })
      .run();
    tx.insert(appSettings).values({ id: 1n }).onConflictDoNothing({ target: appSettings.id }).run();
  });
}
