import Decimal from "decimal.js-light";
const compactFormat = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});
export const compact = (value: number) => compactFormat.format(value);
export const count = (value: number | null) =>
  value === null ? "N/A" : Math.round(value).toLocaleString("en-US");
export const percentage = (value: number | null) =>
  value === null ? "N/A" : value.toFixed(1) + "%";
export const money = (value: string | number | null) => {
  if (value === null) return "N/A";
  const amount = new Decimal(value);
  return (amount.isNegative() ? "-$" : "$") + amount.abs().toFixed(2);
};
export const duration = (seconds: number | null) => {
  if (seconds === null) return "N/A";
  const rounded = Math.round(seconds);
  return rounded < 60 ? rounded + "s" : Math.floor(rounded / 60) + "m " + (rounded % 60) + "s";
};

export const tokenCount = (value: string | null) =>
  value === null ? "N/A" : BigInt(value).toLocaleString("en-US");
export function averageTokens(value: string | null) {
  if (value === null) return "N/A";
  const [whole, fraction] = value.split(".");
  return tokenCount(whole) + (fraction ? "." + fraction : "");
}
const activityFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export const timeZone = activityFormat.resolvedOptions().timeZone;
export const activityTime = (at: number | null) =>
  at === null ? "Unknown" : activityFormat.format(at);
