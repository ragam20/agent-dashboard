import { useState } from "react";
import { Download } from "lucide-react";
import { useLegacyDashboard } from "@/hooks/use-dashboard";
import { downloadCsv, exportsByType, type ExportType } from "@/lib/csv";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export function Export({ initial = "sessions" }: { initial?: ExportType }) {
  const { scope, prices, period } = useLegacyDashboard();
  const [type, setType] = useState(initial);
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>
        <Download />
        Export CSV
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Export data</DialogTitle>
        <DialogDescription>
          Download every matching row across all pages, using the current filters.
        </DialogDescription>
        <label className="field">
          Dataset
          <select value={type} onChange={(e) => setType(e.target.value as ExportType)}>
            {Object.entries(exportsByType).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <Button
          onClick={() => {
            downloadCsv(type, scope, prices, period);
            setOpen(false);
          }}
        >
          Download CSV
        </Button>
      </DialogContent>
    </Dialog>
  );
}
