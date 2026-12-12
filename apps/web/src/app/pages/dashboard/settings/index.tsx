import { ExcludedSessionsTable } from "@/features/settings/components/excluded-sessions-table";
import { ReimportSessionForm } from "@/features/settings/components/reimport-session-form";
import { ReimportResult } from "@/features/settings/components/reimport-result";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useIsMutating } from "@tanstack/react-query";
import { SyncStatus } from "@/features/ingestion/components/sync-status";
import { IngestionStatus } from "@/features/ingestion/components/ingestion-status";
import { DatabaseBackup } from "lucide-react";
import { Facts, Panel } from "@/components/dashboard";
import { Button } from "@/components/ui/button";
import { Export } from "@/components/export";
import { updateSources } from "@/features/settings/api/update-sources";
import { Sources } from "@/features/settings/components/sources";
import { useDashboard } from "@/hooks/use-dashboard";

export default function Settings() {
  const { configuration, ingestion, sync, reimport: mutation } = useDashboard();
  const [dirty, setDirty] = useState(false);
  const saving = useIsMutating({ mutationKey: ["save-sources"] }) > 0;
  const client = useQueryClient();

  const managing = useIsMutating({ mutationKey: ["sessions"] }) > 0;
  const disabled = managing || saving || dirty || ingestion.isPending;
  const enabled = configuration.sources.filter((row) => row.enabled);
  const available = enabled.filter(({ status }) => status === "detected").length;
  return (
    <>
      <div id="agent-sources" className="two-columns settings-grid">
        <Panel
          title="Agent sources"
          description="Manage the directories where your agents store session history."
        >
          <Sources
            sources={configuration.sources}
            save={updateSources}
            disabled={ingestion.isPending || saving || managing}
            onDirtyChange={setDirty}
            onSaved={() => {
              if (dirty) ingestion.reset();
              void client.invalidateQueries({ queryKey: ["sessions", "excluded"] });
            }}
          />
        </Panel>
        <Panel
          title="Session history"
          description="The local server watches enabled directories even when your browser is closed."
        >
          <Facts
            items={[
              ["Enabled sources", enabled.length],
              ["Available sources", available],
            ]}
          />
          <SyncStatus />
          <div className="grid gap-3 border-t pt-4">
            {dirty && !saving && (
              <p className="muted text-sm">Save your source changes before rescanning.</p>
            )}
            {sync.busy && !ingestion.isPending && (
              <p role="status" className="text-sm text-primary">
                Syncing history… You can rescan when it finishes.
              </p>
            )}
            <IngestionStatus
              ingestion={ingestion}
              sources={configuration.sources}
              disabled={saving || dirty || sync.busy || managing}
            />
          </div>
        </Panel>
      </div>
      {dirty && <p role="status">Save your source changes before reimporting sessions.</p>}
      <ExcludedSessionsTable mutation={mutation} disabled={disabled} />
      <Panel
        title="Reimport session"
        description="Restore a session from its original local history files."
      >
        <ReimportSessionForm mutation={mutation} disabled={disabled} />
        <ReimportResult mutation={mutation} disabled={disabled} />
      </Panel>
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
