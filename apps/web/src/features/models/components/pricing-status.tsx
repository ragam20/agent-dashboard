import type { ModelItem } from "@/types/model";
import { activityTime } from "@/lib/formatters";
const labels = {
  configured: "Configured",
  partial: "Partial",
  not_configured: "Not set",
  scheduled: "Scheduled",
};
export function PricingStatus({ pricing }: { pricing: ModelItem["pricing"] }) {
  if (!pricing) return <span className="muted">Unavailable</span>;
  return (
    <div className="grid gap-1">
      <span>
        {labels[pricing.status]} · {pricing.versionCount}{" "}
        {pricing.versionCount === 1 ? "version" : "versions"}
      </span>
      {pricing.nextEffectiveFrom !== null && (
        <small className="muted">Next · {activityTime(pricing.nextEffectiveFrom)}</small>
      )}
    </div>
  );
}
