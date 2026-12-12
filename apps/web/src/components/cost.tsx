import { Link } from "react-router";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { paths } from "@/config/paths";
import { useDashboard } from "@/hooks/use-dashboard";
import type { CostSummary } from "@/types/cost";

export function Money({ value }: { value: string | null }) {
  if (value === null) return <>N/A</>;
  const sign = value.startsWith("-") ? "-" : "";
  const [whole, fraction = ""] = value.slice(sign.length).split(".");
  const digits = fraction.padEnd(3, "0");
  const small = whole === "0" && digits.startsWith("00") && /[1-9]/.test(fraction);
  const cents = BigInt(whole + digits.slice(0, 2)) + (digits[2] >= "5" ? 1n : 0n);
  const text = small
    ? sign + "<$0.01"
    : sign +
      "$" +
      (cents / 100n).toLocaleString("en-US") +
      "." +
      (cents % 100n).toString().padStart(2, "0");
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            className="mono cursor-help break-all"
            aria-label={value + " USD"}
          />
        }
      >
        {text}
      </TooltipTrigger>
      <TooltipContent className="break-all">{value} USD</TooltipContent>
    </Tooltip>
  );
}

type Props = { cost: CostSummary };
export function EstimatedCost({ cost, unknown = false }: Props & { unknown?: boolean }) {
  const label =
    cost.estimatedCost === null
      ? cost.missingPricing
        ? unknown
          ? "Model unavailable"
          : "Price not configured"
        : "No usage"
      : cost.costPartial
        ? "Partial"
        : null;
  return (
    <span className="inline-flex flex-col gap-1">
      <Money value={cost.estimatedCost} />
      {label && <span className="muted text-xs font-normal tracking-normal">{label}</span>}
      {cost.usagePartial && (
        <span className="partial text-xs font-normal tracking-normal">Incomplete usage</span>
      )}
    </span>
  );
}
export function CacheSavings({ cost }: Props) {
  return (
    <span className="inline-flex flex-col gap-1">
      <Money value={cost.cacheSavings} />
      {cost.savingsPartial && (
        <span className="partial text-xs font-normal tracking-normal">Partial</span>
      )}
    </span>
  );
}
export function PricingCoverage({ cost }: Props) {
  return <span>{cost.pricingCoverage === null ? "N/A" : cost.pricingCoverage + "% priced"}</span>;
}
export function ConfigurePricing({ cost }: Props) {
  const { link } = useDashboard();
  return cost.missingPricing ? (
    <Link to={link(paths.models)} className="text-link text-xs">
      Configure pricing
    </Link>
  ) : null;
}
