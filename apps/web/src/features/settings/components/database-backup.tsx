import { DatabaseBackup as BackupIcon } from "lucide-react";
import { Panel } from "@/components/dashboard";
import { Button } from "@/components/ui/button";
import { useBackup } from "../hooks/use-backup";

export function DatabaseBackup() {
  const backup = useBackup();
  return (
    <Panel
      title="SQLite backup"
      description="Create a complete snapshot of your local database. Dashboard filters do not affect backups."
    >
      <div className="grid min-w-0 justify-items-start gap-3">
        <Button variant="outline" disabled={backup.running} onClick={backup.create}>
          <BackupIcon />
          Create backup
        </Button>
        <div className="grid w-full min-w-0 gap-2 empty:hidden" role="status">
          {backup.running && <p>Creating backup…</p>}
          {!backup.running && backup.data && (
            <>
              <p className="font-medium text-[var(--success)]">Backup created successfully</p>
              <p className="muted text-sm">Saved to</p>
              <p className="mono select-all break-all text-sm">{backup.data.path}</p>
            </>
          )}
        </div>
        {!backup.running && backup.isError && (
          <p className="form-error" role="alert">
            {backup.error.message}
          </p>
        )}
      </div>
    </Panel>
  );
}
