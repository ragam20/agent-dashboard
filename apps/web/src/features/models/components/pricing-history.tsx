import { useState } from "react";
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetTitle,
  SheetHeader,
  SheetDescription,
} from "@/components/ui/sheet";
import { Toaster } from "@/components/ui/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AgentBadge, Empty, Facts } from "@/components/dashboard";
import { QueryState } from "@/features/dashboard/components/query-state";
import { priceFields, type ModelItem, type PricingVersion } from "@/types/model";
import { activityTime } from "@/lib/formatters";
import { useModelPricing } from "../hooks/use-model-pricing";
import { PricingForm } from "./pricing-form";

type Props = { id: string; name: string; agent: ModelItem["agentId"] };
export function PricingHistory({ id, name, agent }: Props) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  return (
    <Sheet
      open={open}
      onOpenChange={(value) => {
        if (!saving) setOpen(value);
      }}
    >
      <SheetTrigger render={<Button variant="outline" size="sm" />}>Manage pricing</SheetTrigger>
      <SheetContent
        className="data-[side=right]:w-full! data-[side=right]:sm:max-w-lg! overflow-y-auto p-5 gap-6"
        showCloseButton={!saving}
      >
        <SheetHeader className="p-0 pr-8 gap-2">
          <SheetTitle>Model pricing</SheetTitle>
          <div className="flex gap-2 items-center">
            <AgentBadge id={agent} />
            <strong className="mono break-all">{name}</strong>
          </div>
          <SheetDescription>USD per 1 million tokens</SheetDescription>
        </SheetHeader>
        {open && (
          <Toaster>
            <History id={id} setSaving={setSaving} />
          </Toaster>
        )}
      </SheetContent>
    </Sheet>
  );
}

function History({ id, setSaving }: { id: string; setSaving: (value: boolean) => void }) {
  const query = useModelPricing(id);
  const versions = query.data;
  const current = versions?.find((v) => v.status === "active");
  const [editing, setEditing] = useState<PricingVersion | "new" | null>(null);
  if (editing && versions)
    return (
      <PricingForm
        id={id}
        version={editing === "new" ? null : editing}
        versions={versions}
        close={() => setEditing(null)}
        setSaving={setSaving}
      />
    );
  return (
    <>
      <QueryState query={query} mode="history" />
      {versions && (
        <>
          <section className="rounded-lg border p-4">
            <h2>Current pricing</h2>
            <Facts
              items={priceFields.map(([key, label]) => [
                label,
                current?.[key] != null ? "$" + current[key] : "Not configured",
              ])}
            />
            {current && (
              <p className="muted text-xs mt-3">
                Effective since {activityTime(current.effectiveFrom)}
              </p>
            )}
          </section>
          <section>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2>Pricing history</h2>
              <Button onClick={() => setEditing("new")}>Add price</Button>
            </div>
            {!versions.length && (
              <Empty title="No prices yet" hint="Add a rate to estimate costs for this model." />
            )}
            <ul className="divide-y">
              {versions.map((v) => (
                <li key={v.id} className="py-4">
                  <div className="flex justify-between items-center gap-2">
                    <Badge
                      variant={v.status === "active" ? "default" : "secondary"}
                      className="capitalize"
                    >
                      {v.status}
                    </Badge>
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={"Edit pricing from " + activityTime(v.effectiveFrom)}
                      onClick={() => setEditing(v)}
                    >
                      Edit
                    </Button>
                  </div>
                  <p className="my-2">
                    From {activityTime(v.effectiveFrom)}
                    <br />
                    {v.effectiveUntil === null
                      ? "No end date"
                      : "Until " + activityTime(v.effectiveUntil)}
                  </p>
                  <div className="grid gap-1 text-xs muted">
                    {priceFields.map(([key, label]) => (
                      <div className="flex flex-wrap justify-between gap-1" key={key}>
                        {label}
                        <span className="mono">
                          {v[key] === null ? "Not configured" : "$" + v[key]}
                        </span>
                      </div>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </>
  );
}
