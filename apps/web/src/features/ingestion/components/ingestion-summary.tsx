import { Facts } from "@/components/dashboard";
import type { Ingestion } from "../hooks/use-ingestion";

export function IngestionSummary({
  result,
  diagnostics,
}: Pick<Ingestion, "result" | "diagnostics">) {
  if (!result) return null;
  return (
    <>
      <p className="muted text-xs">
        Counts from this run. Each skipped or failed input event is one source record. A valid
        record can produce multiple activity events.
      </p>
      <Facts
        items={[
          ["Sources checked", result.sources],
          ["Files checked", result.files],
          ["New sessions", result.sessions],
          ["New activity events", result.events],
          ["Skipped input events", result.skippedEvents],
          ["Failed input events", result.failedEvents],
          ["Operational failures", result.failures],
        ]}
      />
      {diagnostics.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer font-medium text-primary">View diagnostics</summary>
          {[true, false].map((skipped) => {
            const items = diagnostics.filter((item) => item.skipped === skipped);
            if (!items.length) return null;
            return (
              <div key={String(skipped)} className="mt-3">
                <p className={skipped ? "text-[var(--warning)]" : "text-[var(--error)]"}>
                  {skipped ? "Import warnings" : "Import errors"}
                </p>
                <Facts items={items.map(({ label, count }) => [label, count])} />
              </div>
            );
          })}
        </details>
      )}
    </>
  );
}
