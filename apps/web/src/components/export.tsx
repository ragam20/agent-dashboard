import { useState } from "react";
import { Download } from "lucide-react";
import { useDashboard } from "@/hooks/use-dashboard";
import { filters } from "@/features/dashboard/hooks/query";
import { exportLabels, type ExportDataset } from "@/features/export/api/export-csv";
import { useExportCsv } from "@/features/export/hooks/use-export-csv";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export function Export({
  initial = "sessions",
  scope = "global",
}: {
  initial?: ExportDataset;
  scope?: "sessions" | "analytics" | "global";
}) {
  const { params, global, incomplete } = useDashboard();
  const mutation = useExportCsv();
  const [dataset, setDataset] = useState(initial);
  const [open, setOpen] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (mutation.isPending) return;
        if (next) {
          setDataset(initial);
          mutation.reset();
        }
        setOpen(next);
      }}
    >
      <DialogTrigger render={<Button variant="outline" />}>
        <Download />
        Export CSV
      </DialogTrigger>
      <DialogContent showCloseButton={!mutation.isPending}>
        <DialogTitle>Export data</DialogTitle>
        <DialogDescription>
          Download every matching row across all pages, using the current filters.
        </DialogDescription>
        <label className="field">
          Dataset
          <select
            value={dataset}
            disabled={mutation.isPending}
            onChange={(e) => setDataset(e.target.value as ExportDataset)}
          >
            {Object.entries(exportLabels).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {incomplete && <p className="muted">Select both dates before downloading.</p>}
        {mutation.isError && (
          <p className="form-error" role="alert">
            {mutation.error.message}
          </p>
        )}
        <Button
          disabled={mutation.isPending || incomplete}
          onClick={() => {
            if (mutation.isPending || incomplete) return;
            const query = new URLSearchParams(
              filters(scope === "global" ? global : params, scope === "sessions"),
            );
            query.delete("page");
            query.delete("limit");
            mutation.mutate({ dataset, filters: query }, { onSuccess: () => setOpen(false) });
          }}
        >
          <span aria-live="polite">{mutation.isPending ? "Preparing CSV…" : "Download CSV"}</span>
        </Button>
      </DialogContent>
    </Dialog>
  );
}
