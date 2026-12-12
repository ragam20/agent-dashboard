import { Badge } from "@/components/ui/badge";
import type { ReactNode } from "react";
import { ChartNoAxesColumn, ChevronRight, SquareTerminal, type LucideIcon } from "lucide-react";
import { Link } from "react-router";
import {
  Table,
  TableBody,
  TableCaption,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import claude from "@/assets/claude-mark.svg";
import { compact, count, money, percentage, tokenCount } from "@/lib/formatters";
import { categories, keys, percent, type Metrics } from "@/lib/pricing";
import type { Status } from "@/types/dashboard";

export function Panel({
  title,
  description,
  action,
  children,
  table = false,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  table?: boolean;
}) {
  return (
    <section className={table ? "panel panel--table" : "panel"}>
      <div className="panel-head">
        <div>
          <h2>{title}</h2>
          {description && <p className="muted">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
export function More({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="section-link">
      {children}
      <ChevronRight size={14} />
    </Link>
  );
}
export function Stat({
  label,
  value,
  icon: Icon,
  note,
}: {
  label: string;
  value: ReactNode;
  icon: LucideIcon;
  note?: ReactNode;
}) {
  return (
    <article className="stat-card">
      <div className="stat-head">
        <h2>{label}</h2>
        <Icon size={16} />
      </div>
      <div className="stat-value mono">{value}</div>
      {note && <div className="stat-note">{note}</div>}
    </article>
  );
}
export function Empty({
  title = "No activity in this period",
  hint = "Try a different date range or agent profile.",
}: {
  title?: string;
  hint?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <ChartNoAxesColumn size={18} />
      </span>
      <p>
        <strong>{title}</strong>
      </p>
      <p className="muted">{hint}</p>
    </div>
  );
}
export function AgentBadge({ id }: { id: string }) {
  return (
    <Badge variant="outline" className={"h-auto gap-1.5 border-transparent p-0 agent-" + id}>
      <span className="agent-mark">
        {id === "claude-code" ? (
          <img src={claude} alt="" width={14} />
        ) : (
          <SquareTerminal size={14} />
        )}
      </span>
      {id === "claude-code" ? "Claude Code" : id === "codex" ? "Codex" : id}
    </Badge>
  );
}
export function StatusBadge({ status }: { status: Status }) {
  return (
    <Badge
      variant="secondary"
      className={
        "status-badge h-auto gap-1.5 rounded-md px-[7px] py-0.5 " +
        (status === "Running"
          ? "bg-green-50 text-[var(--success)]"
          : status === "Unknown"
            ? "bg-yellow-50 text-[var(--warning)]"
            : "text-[var(--on-surface)]")
      }
    >
      <span aria-hidden />
      {status}
    </Badge>
  );
}
export function Cost({ metrics, savings = false }: { metrics: Metrics; savings?: boolean }) {
  const value = savings ? metrics.savings : metrics.cost;
  const partial = savings ? metrics.savingsPartial : metrics.partial;
  return (
    <>
      {money(value)}{" "}
      {value !== null && partial && (
        <span
          className="partial"
          title={savings ? "Incomplete cache pricing" : percentage(metrics.coverage) + " priced"}
        >
          partial
        </span>
      )}
    </>
  );
}
export function Tokens({ metrics }: { metrics: Metrics }) {
  return (
    <>
      {compact(metrics.tokens)}{" "}
      {metrics.unknown.size > 0 && <span className="partial">partial</span>}
    </>
  );
}
export function Facts({ items }: { items: [ReactNode, ReactNode][] }) {
  return (
    <dl className="key-values">
      {items.map(([name, value], i) => (
        <div key={i}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
export function DashboardTable({
  title,
  headers,
  children,
}: {
  title: string;
  headers: string[];
  children: ReactNode;
}) {
  return (
    <Table
      containerProps={{
        role: "region",
        "aria-label": title,
        tabIndex: 0,
        className: "table-scroll",
      }}
    >
      <TableCaption className="sr-only mt-0">{title}</TableCaption>
      <TableHeader>
        <TableRow>
          {headers.map((label) => (
            <TableHead key={label} scope="col" className={label.startsWith("#") ? "numeric" : ""}>
              {label.replace(/^#/, "")}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>{children}</TableBody>
    </Table>
  );
}
export function Bars({
  items,
}: {
  items: { id?: string; name: string; value: number | string; partial?: boolean; to?: string }[];
}) {
  if (!items.length) return <Empty />;
  const maximum = Math.max(...items.map((item) => Number(item.value)), 1);
  return (
    <ul className="bar-list">
      {items.map((item) => (
        <li key={item.id ?? item.name}>
          <div className="bar-label">
            <span className="break-all">
              {item.to ? (
                <Link className="text-link" to={item.to}>
                  {item.name}
                </Link>
              ) : (
                item.name
              )}
            </span>
            <span className="mono break-all">
              {typeof item.value === "string" ? tokenCount(item.value) : compact(item.value)}
              {item.partial && <span className="partial"> Partial</span>}
            </span>
          </div>
          <div className="bar-track">
            <span style={{ width: (Number(item.value) * 100) / maximum + "%" }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
export function Breakdown({ metrics }: { metrics: Metrics }) {
  return (
    <>
      <div className="stacked-track" aria-hidden>
        {keys.map((key) => (
          <span
            key={key}
            className={"token-" + key}
            style={{ width: (percent(metrics.counts[key], metrics.tokens) ?? 0) + "%" }}
          />
        ))}
      </div>
      <ul className="legend-list">
        {keys.map((key) => (
          <li key={key}>
            <span className={"token-" + key} />
            <strong>{categories[key]}</strong>
            <span className="mono">
              {metrics.unknown.has(key)
                ? metrics.counts[key]
                  ? count(metrics.counts[key]) + "+"
                  : "N/A"
                : count(metrics.counts[key])}
            </span>
            <small>
              {metrics.unknown.size
                ? "N/A"
                : percentage(percent(metrics.counts[key], metrics.tokens))}
            </small>
          </li>
        ))}
      </ul>
    </>
  );
}
