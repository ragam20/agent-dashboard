import { useState } from "react";
import { useIsMutating } from "@tanstack/react-query";
import { IngestionStatus } from "@/features/ingestion/components/ingestion-status";
import { DatabaseBackup } from "lucide-react";
import { Facts, Panel } from "@/components/dashboard";
import { Button } from "@/components/ui/button";
import { Export } from "@/components/export";
import { updateSources } from "@/features/settings/api/update-sources";
import { Sources } from "@/features/settings/components/sources";
import { useDashboard } from "@/hooks/use-dashboard";

export default function Settings() {
  const { configuration, ingestion } = useDashboard();
  const [dirty, setDirty] = useState(false);
  const saving = useIsMutating({ mutationKey: ["save-sources"] }) > 0;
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
            disabled={ingestion.isPending || saving}
            onDirtyChange={setDirty}
            onSaved={() => {
              if (dirty) ingestion.reset();
            }}
          />
        </Panel>
        <Panel
          title="Session history"
          description="Import available session history from all enabled agent sources."
        >
          <Facts
            items={[
              ["Enabled sources", enabled.length],
              ["Available sources", available],
            ]}
          />
          <div className="mt-4 grid gap-3">
            {dirty && !saving && (
              <p className="muted text-sm">Save your source changes before importing.</p>
            )}
            <IngestionStatus
              ingestion={ingestion}
              sources={configuration.sources}
              disabled={saving || dirty}
            />
          </div>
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
