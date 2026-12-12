import { useState } from "react";
import { format, parseISO } from "date-fns";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useDashboard } from "@/hooks/use-dashboard";
import { keys, categories } from "@/lib/pricing";

import type { Price } from "@/types/dashboard";

export function PricingDialog({ model }: { model: string }) {
  const { data, save, now } = useDashboard();
  const versions = data.prices[model] ?? [];
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");
  const existing = versions.find((row) => String(row.effective) === selected);
  const initial = existing ?? versions.at(-1);
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        setSelected("");
        setError("");
      }}
    >
      <DialogTrigger render={<Button variant="outline" />}>
        <Pencil />
        Edit pricing
      </DialogTrigger>
      <DialogContent className="max-h-[90svh] overflow-auto p-6 sm:max-w-lg">
        <DialogTitle>Pricing for {model}</DialogTitle>
        <DialogDescription>
          USD per million tokens. Leave unknown rates blank. A zero rate is valid.
        </DialogDescription>
        {!!versions.length && (
          <label className="field">
            Pricing history
            <select
              value={selected}
              onChange={(event) => {
                setSelected(event.target.value);
                setError("");
              }}
            >
              <option value="">Add a new version</option>
              {[...versions].reverse().map((row) => (
                <option key={row.effective} value={row.effective}>
                  {format(row.effective, "MMM d, yyyy, HH:mm:ss.SSS")}
                </option>
              ))}
            </select>
          </label>
        )}
        <form
          key={selected}
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            const effective = existing?.effective ?? +parseISO(String(fields.get("effective")));
            if (!Number.isFinite(effective)) {
              setError("Choose a valid date and time.");
              return;
            }
            if (!existing && versions.some((row) => row.effective === effective)) {
              setError(
                "This timestamp already has a price. Select it in pricing history to edit it.",
              );
              return;
            }
            const version: Price = {
              effective,
              input: null,
              output: null,
              read: null,
              write: null,
            };
            for (const key of keys) {
              const value = String(fields.get(key)).trim();
              if (!value) continue;
              if (!/^\d+(?:\.\d+)?$/.test(value)) {
                setError("Enter non-negative decimal amounts, such as 0.25.");
                return;
              }
              version[key] = value;
            }
            if (keys.every((key) => version[key] === null)) {
              setError("Enter at least one rate.");
              return;
            }
            const next = [...versions.filter((row) => row !== existing), version].sort(
              (a, b) => a.effective - b.effective,
            );
            if (
              save(
                { ...data, prices: { ...data.prices, [model]: next } },
                "Saved pricing for " + model + ".",
              )
            )
              setOpen(false);
            else setError("Unable to save pricing in browser storage.");
          }}
        >
          <label className="field">
            Effective from (local time)
            <input
              name="effective"
              type="datetime-local"
              step="any"
              required
              readOnly={!!existing}
              defaultValue={format(existing?.effective ?? now, "yyyy-MM-dd'T'HH:mm:ss")}
            />
          </label>
          <div className="grid grid-cols-2 gap-4">
            {keys.map((key) => (
              <label key={key} className="field">
                {categories[key]}
                <input
                  name={key}
                  inputMode="decimal"
                  placeholder="Unknown"
                  defaultValue={initial?.[key] ?? ""}
                />
              </label>
            ))}
          </div>
          <p className="text-xs muted">
            Past rates recalculate historical estimates up to the next pricing version. Future rates
            only apply from their effective time.
          </p>
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
          <Button type="submit">Save pricing</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
