import { AgentBadge, Facts } from "@/components/dashboard";
import { useDashboard } from "@/hooks/use-dashboard";
import { diagnosticLabels } from "@/types/ingestion";
import { describeDiagnostics } from "../hooks/use-ingestion";
import { sourceStatus } from "../hooks/use-sync-status";

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "medium" });
function timestamp(value: number) {
  return <time dateTime={new Date(value).toISOString()}>{dateTime.format(value)}</time>;
}

export function SyncStatus() {
  const { sync } = useDashboard();
  if (sync.loading)
    return (
      <p role="status" className="muted text-sm">
        Checking sync status…
      </p>
    );
  if (sync.failed)
    return (
      <p role="status" className="form-error">
        Couldn’t load sync status. Use Refresh Dashboard to try again.
      </p>
    );
  return (
    <ul className="divide-y">
      {sync.sources.map((source) => {
        const { label, color } = sourceStatus(source);
        const diagnostics = describeDiagnostics(source.diagnostics);
        return (
          <li key={source.sourceId} className="grid gap-2 py-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <AgentBadge id={source.agentId} />
              <span className={color + " text-xs font-medium"}>{label}</span>
            </div>
            <p className="muted text-xs">
              Last successful sync{" "}
              {source.lastSyncedAt === null ? "— Never" : timestamp(source.lastSyncedAt)}
            </p>
            {source.lastErrorCode && !source.syncing && (
              <p className="text-xs text-[var(--error)]">
                Last sync error · {diagnosticLabels[source.lastErrorCode]}
                {source.lastAttemptAt !== null && <> · {timestamp(source.lastAttemptAt)}</>}
              </p>
            )}
            {source.enabled && !source.watching && (
              <p className="muted text-xs">
                Automatic monitoring is unavailable. The server checks again every minute.
              </p>
            )}
            <p className="flex flex-wrap gap-x-4 text-xs muted">
              <span>
                <strong className="mono text-foreground">
                  {source.importedSessions.toLocaleString()}
                </strong>{" "}
                {source.importedSessions === 1 ? "session" : "sessions"} imported
              </span>
              <span>
                <strong className="mono text-foreground">
                  {source.importedEvents.toLocaleString()}
                </strong>{" "}
                {source.importedEvents === 1 ? "activity event" : "activity events"} imported
              </span>
            </p>
            <p className="flex flex-wrap gap-x-4 text-xs muted">
              <span>
                <strong className="mono text-foreground">
                  {source.skippedEvents.toLocaleString()}
                </strong>{" "}
                skipped input events
              </span>
              <span>
                <strong className="mono text-foreground">
                  {source.failedEvents.toLocaleString()}
                </strong>{" "}
                failed input events
              </span>
            </p>
            {diagnostics.length > 0 && (
              <details>
                <summary className="cursor-pointer text-xs font-medium text-[var(--warning)]">
                  View diagnostics
                </summary>
                <Facts
                  items={diagnostics.map((item) => [
                    <span
                      key={item.label}
                      className={item.skipped ? "text-[var(--warning)]" : "text-[var(--error)]"}
                    >
                      {item.label}
                    </span>,
                    item.count,
                  ])}
                />
              </details>
            )}
          </li>
        );
      })}
    </ul>
  );
}
