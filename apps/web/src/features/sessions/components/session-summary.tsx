import { EstimatedCost, CacheSavings, PricingCoverage, ConfigurePricing } from "@/components/cost";
import { Link, useLocation } from "react-router";
import { DashboardTable, Facts, Panel, StatusBadge } from "@/components/dashboard";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { useDashboard } from "@/hooks/use-dashboard";
import { paths } from "@/config/paths";
import { activityTime, tokenCount } from "@/lib/formatters";
import type { SessionDetail, SessionReference, SessionTokens } from "@/types/session";

const categories = [
  ["input", "Regular input"],
  ["cacheRead", "Cache read"],
  ["cacheWrite", "Cache write"],
  ["output", "Output"],
  ["reasoning", "Reasoning (included in output)"],
] as const;

export function TokenDetails({ tokens }: { tokens: SessionTokens }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs muted">
      {categories.map(([key, title]) => (
        <span key={key}>
          {title} <span className="mono">{tokenCount(tokens[key])}</span>
        </span>
      ))}
    </div>
  );
}

export function Total({ tokens }: { tokens: SessionTokens }) {
  const unavailable = tokens.partial && categories.every(([key]) => tokens[key] === null);
  return (
    <span className="mono">
      {unavailable ? "N/A" : tokenCount(tokens.total)}
      {tokens.partial && <span className="partial"> Partial</span>}
    </span>
  );
}

export function Reference({ session }: { session: SessionReference }) {
  const { link } = useDashboard();
  const { state } = useLocation();
  return session.id ? (
    <Link className="text-link mono break-all" to={link(paths.session(session.id))} state={state}>
      {session.externalId}
    </Link>
  ) : (
    <span className="mono break-all">{session.externalId} · Unavailable</span>
  );
}

function Relative({ session }: { session: SessionReference }) {
  return (
    <div className="flex flex-wrap items-center gap-3 py-2">
      <Reference session={session} />
      {session.status && <StatusBadge status={session.status} />}
      {session.id && (
        <span className="muted ml-auto text-xs">
          Last activity {activityTime(session.lastActivityAt)}
        </span>
      )}
    </div>
  );
}

export function SessionSummary({ session: s }: { session: SessionDetail }) {
  return (
    <>
      <div className="two-columns session-summary">
        <Panel title="Session summary">
          <Facts
            items={[
              ["Project", s.project?.name ?? "Unknown"],
              [
                "Directory",
                <span key="directory" className="mono">
                  {s.workingDirectory ?? s.project?.directory ?? "Unknown"}
                </span>,
              ],
              ["Models", s.models.join(", ") || "Unknown"],
              ["Started", <time key="start">{activityTime(s.startedAt)}</time>],
              ["Last activity", <time key="last">{activityTime(s.lastActivityAt)}</time>],
              ["Turns", s.turns],
              ["Tool calls", s.toolCalls],
              ["Direct children", s.children.length],
              ["All descendants", s.descendantCount],
            ]}
          />
        </Panel>
        <Panel
          table
          title="Token usage and cost"
          description="The branch total includes this session and all its descendants."
        >
          <DashboardTable
            title="Session and branch tokens"
            headers={["Category", "#Own usage", "#Including descendants"]}
          >
            {categories.map(([key, label]) => (
              <TableRow key={key}>
                <TableHead scope="row" className="whitespace-normal">
                  {label}
                </TableHead>
                <TableCell className="numeric mono">{tokenCount(s.tokens[key])}</TableCell>
                <TableCell className="numeric mono">{tokenCount(s.treeTokens[key])}</TableCell>
              </TableRow>
            ))}
            <TableRow className="font-semibold">
              <TableHead scope="row">Total tokens</TableHead>
              <TableCell className="numeric">
                <Total tokens={s.tokens} />
              </TableCell>
              <TableCell className="numeric">
                <Total tokens={s.treeTokens} />
              </TableCell>
            </TableRow>
            {(
              [
                ["Estimated cost", EstimatedCost],
                ["Cache savings", CacheSavings],
                ["Pricing coverage", PricingCoverage],
              ] as const
            ).map(([label, Value]) => (
              <TableRow key={label}>
                <TableHead scope="row">{label}</TableHead>
                <TableCell className="numeric">
                  <Value cost={s.cost} />
                </TableCell>
                <TableCell className="numeric">
                  <Value cost={s.treeCost} />
                </TableCell>
              </TableRow>
            ))}
          </DashboardTable>
          {s.treeCost.missingPricing && (
            <div className="px-6 py-3">
              <ConfigurePricing cost={s.treeCost} />
            </div>
          )}
          {(s.tokens.partial || s.treeTokens.partial) && (
            <p className="panel-footnote px-6 pb-4">
              Partial totals include only known token counts.
            </p>
          )}
        </Panel>
      </div>
      {s.parent && (
        <Panel title="Parent session">
          <Relative session={s.parent} />
        </Panel>
      )}
      {(s.parent || s.children.length > 0) && (
        <Panel title="Child sessions">
          {s.children.length ? (
            <div className="divide-y">
              {s.children.map((child) => (
                <Relative session={child} key={child.id} />
              ))}
            </div>
          ) : (
            <p className="muted">No child sessions.</p>
          )}
        </Panel>
      )}
    </>
  );
}
