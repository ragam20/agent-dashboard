import { Facts } from "@/components/dashboard";
import type { Ingestion } from "../hooks/use-ingestion";

export function IngestionSummary({
  result,
  diagnostics,
}: Pick<Ingestion, "result" | "diagnostics">) {
  if (!result) return null;
  return (
    <>
      <Facts
        items={[
          ["Sources checked", result.sources],
          ["Files checked", result.files],
          ["New sessions", result.sessions],
          ["New events", result.events],
          ["Import failures", result.failures],
          ["Invalid records", result.diagnostics.INVALID_LINE ?? 0],
          ["Unsupported records", result.diagnostics.UNSUPPORTED_RECORD ?? 0],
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
