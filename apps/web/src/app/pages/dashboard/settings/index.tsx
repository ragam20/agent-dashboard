import { useState } from "react";
import { DatabaseBackup, RefreshCw } from "lucide-react";
import { Facts, Panel } from "@/components/dashboard";
import { Button } from "@/components/ui/button";
import { Export } from "@/components/export";
import { Exclusions } from "@/features/settings/components/exclusions";
import { Sources } from "@/features/settings/components/sources";
import { useDashboard } from "@/hooks/use-dashboard";
import { rescan, sourceStatus } from "@/lib/demo";
import { timestamp } from "@/lib/dates";

export default function Settings() {
  const { data, save, source } = useDashboard();
  const [sources, setSources] = useState(data.sources);
  const failures = data.sources.filter(
    (row) => row.enabled && sourceStatus(row) !== "Detected",
  ).length;
  const available = data.sources.filter((row) => sourceStatus(row) === "Detected").length;
  return (
    <>
      <div className="two-columns settings-grid">
        <Panel
          title="Agent sources"
          description="Disabling collection preserves previously imported demo history."
        >
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              save(
                {
                  ...data,
                  sources: sources.map((row) => ({ ...row, directory: row.directory.trim() })),
                },
                "Sources saved. Rescan to import newly enabled sources.",
              );
            }}
          >
            <Sources sources={sources} onChange={setSources} />
            <Button className="justify-self-end" type="submit">
              Save settings
            </Button>
          </form>
        </Panel>
        <Panel
          title="Synchronization"
          description="Rescan uses saved source settings and bundled demo data."
        >
          <Facts
            items={[
              [
                "Source status",
                failures
                  ? available
                    ? "Partial"
                    : "Unavailable"
                  : available
                    ? "Ready"
                    : "Disabled",
              ],
              ["Last successful demo sync", data.synced ? timestamp(data.synced) : "Never"],
              ["Imported sessions", source.sessions.length],
              ["Imported events", source.events.length],
              ["Source failures", failures],
              ["Skipped events", 0],
              ["Unsupported events", 0],
            ]}
          />
          <div className="mt-4 flex justify-end">
            <Button
              variant="outline"
              onClick={() => {
                save(
                  rescan(data),
                  !available
                    ? "No available demo sources."
                    : failures
                      ? "Rescan finished with source failures."
                      : "Demo sources rescanned.",
                );
              }}
            >
              <RefreshCw />
              Rescan sources
            </Button>
          </div>
        </Panel>
      </div>
      <Exclusions />
      <div className="two-columns">
        <Panel
          title="CSV export"
          description="Export demo records using the selected agent and date range. For additional filters, export directly from Sessions or Analytics."
        >
          <Export />
        </Panel>
        <Panel
          title="SQLite backup"
          description="Database backups are unavailable in this browser demo."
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
