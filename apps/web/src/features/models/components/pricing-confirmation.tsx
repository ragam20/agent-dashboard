import { useState } from "react";
import { Button } from "@/components/ui/button";
import { priceFields, type PricingVersion, type PricingBody } from "@/types/model";
import { DashboardTable } from "@/components/dashboard";
import { TableHead, TableCell, TableRow } from "@/components/ui/table";

function impact(versions: PricingVersion[], version: PricingVersion | null, body: PricingBody) {
  const after = [...versions.filter((v) => v.id !== version?.id), body].sort(
    (a, b) => b.effectiveFrom - a.effectiveFrom,
  );
  const edges = [...new Set([...versions, body].map((v) => v.effectiveFrom))].sort((a, b) => a - b);
  return edges.flatMap((from, i) => {
    const previous = versions.find((v) => v.effectiveFrom <= from);
    const next = after.find((v) => v.effectiveFrom <= from);
    if (previous === next) return [];
    if (
      previous &&
      previous.id === version?.id &&
      next === body &&
      priceFields.every(([key]) => previous[key] === next[key])
    )
      return [];
    return [{ from, until: edges[i + 1], previous, next }];
  });
}
function price(value: string | null | undefined) {
  return value == null ? "—" : "$" + value;
}
function date(value: number) {
  return new Date(value).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    fractionalSecondDigits: 3,
    timeZoneName: "short",
  });
}
type Props = {
  versions: PricingVersion[];
  version: PricingVersion | null;
  body: PricingBody;
  save: () => void;
  back: () => void;
  pending: boolean;
};
export function PricingConfirmation({ versions, version, body, save, back, pending }: Props) {
  const intervals = impact(versions, version, body);
  const [now] = useState(Date.now);
  return (
    <section className="grid grid-cols-1 gap-4 min-w-0">
      <h2>Review pricing changes</h2>
      <div>
        {version && (
          <p className="muted">Previously effective from {date(version.effectiveFrom)}</p>
        )}
        <p>Effective from {date(body.effectiveFrom)}</p>
      </div>
      {intervals.some((row) => row.from <= now) && (
        <p className="rounded-md border p-3">
          <strong>Historical estimates may change</strong>
          <br />
          Costs and cache savings will be recalculated for the periods below.
        </p>
      )}
      {body.effectiveFrom > now && (
        <p>Scheduled rates apply to usage starting {date(body.effectiveFrom)}.</p>
      )}
      <p className="muted">
        Pricing changes leave token counts unchanged. An empty rate means the price is unknown.
      </p>
      {!intervals.length && <p>No rate changes for existing usage intervals.</p>}
      {intervals.map(({ from, until, previous, next }) => (
        <div className="min-w-0 grid grid-cols-1 gap-2" key={from}>
          <p className="text-sm">
            From {date(from)} {until !== undefined ? "until " + date(until) : "onward"}
          </p>
          <DashboardTable
            title="Rates in USD per million tokens"
            headers={["Category", "#Previous", "#New"]}
          >
            {priceFields.map(([key, label]) => (
              <TableRow key={key}>
                <TableHead scope="row">{label}</TableHead>
                <TableCell className="numeric mono">{price(previous?.[key])}</TableCell>
                <TableCell className="numeric mono">{price(next?.[key])}</TableCell>
              </TableRow>
            ))}
          </DashboardTable>
        </div>
      ))}
      <div className="flex flex-wrap gap-2 justify-end">
        <Button disabled={pending} variant="outline" onClick={back}>
          Back
        </Button>
        <Button disabled={pending} onClick={save}>
          {pending ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </section>
  );
}
