import { DatabaseBackup } from "lucide-react";
import { Facts, Panel } from "@/components/dashboard";
import { Button } from "@/components/ui/button";
import { Export } from "@/components/export";
import { updateSources } from "@/features/settings/api/update-sources";
import { Sources } from "@/features/settings/components/sources";
import { useDashboard } from "@/hooks/use-dashboard";

export default function Settings() {
  const { configuration, source } = useDashboard();
  const enabled = configuration.sources.filter((row) => row.enabled);
  const available = enabled.filter(({ status }) => status === "detected").length;
  return (
    <>
      <div className="two-columns settings-grid">
        <Panel
          title="Agent sources"
          description="Manage the directories where your agents store session history."
        >
          <Sources
            sources={configuration.sources}
            save={updateSources}
            submitLabel="Save settings"
          />
        </Panel>
        <Panel title="Session history" description="Historical import is not available yet.">
          <Facts
            items={[
              ["Enabled sources", enabled.length],
              ["Available sources", available],
              ["Imported sessions", source.sessions.length],
            ]}
          />
        </Panel>
      </div>
      <div className="two-columns">
        <Panel
          title="CSV export"
          description="Export records using the selected agent and date range."
        >
          <Export />
        </Panel>
        <Panel
          title="SQLite backup"
          description="Database backups aren’t available from Settings yet."
        >
          <Button disabled variant="outline">
            <DatabaseBackup />
            Create backup
          </Button>
        </Panel>
      </div>
    </>
  );
}
