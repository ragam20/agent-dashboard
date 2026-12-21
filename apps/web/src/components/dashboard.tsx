import { Badge } from "@/components/ui/badge";
import type { ReactNode } from "react";
import {
  ChartNoAxesColumn,
  ChevronRight,
  Orbit,
  Sparkle,
  SquareTerminal,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router";
import {
  Table,
  TableBody,
  TableCaption,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { agentName } from "@/types/agent";
import claude from "@/assets/claude-mark.svg";
import { compact, tokenCount } from "@/lib/formatters";
import type { Status } from "@/types/dashboard";

export function Panel({
  title,
  titleClassName,
  description,
  action,
  children,
  table = false,
}: {
  title: string;
  titleClassName?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  table?: boolean;
}) {
  return (
    <section className={table ? "panel panel--table" : "panel"}>
      <div className="panel-head">
        <div>
          <h2 className={titleClassName}>{title}</h2>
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
        ) : id === "grok" ? (
          <Orbit size={15} />
        ) : id === "gemini" ? (
          <Sparkle fill="currentColor" size={15} />
        ) : (
          <SquareTerminal size={14} />
        )}
      </span>
      {agentName(id)}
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
          ? "bg-[var(--info)]/10 text-[var(--info)]"
          : status === "Unknown"
            ? "bg-[var(--warning)]/10 text-[var(--warning)]"
            : "text-[var(--on-surface)]")
      }
    >
      <span aria-hidden />
      {status}
    </Badge>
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
  items: {
    id?: string;
    agentId?: string;
    name: string;
    value: number | string;
    partial?: boolean;
    to?: string;
  }[];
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
            <span
              className={item.agentId}
              style={{ width: (Number(item.value) * 100) / maximum + "%" }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
