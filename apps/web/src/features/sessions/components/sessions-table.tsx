import { DeleteSessionDialog } from "@/features/sessions/components/delete-session-dialog";
import { EstimatedCost, PricingCoverage } from "@/components/cost";
import { Link, useLocation } from "react-router";
import { ArrowUpDown } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AgentBadge, StatusBadge } from "@/components/dashboard";
import { useDashboard } from "@/hooks/use-dashboard";
import { paths } from "@/config/paths";
import type { SessionList } from "@/types/session";
import { activityTime, timeZone, tokenCount } from "@/lib/formatters";
const sortable = {
  lastActivity: "Last activity (" + timeZone + ")",
  turns: "Turns",
  tokens: "Tokens",
};

export function SessionsTable({
  items,
  recent = false,
}: {
  items: SessionList["items"];
  recent?: boolean;
}) {
  const { params, update, link, listPosition } = useDashboard();
  const location = useLocation();
  const positionKey = location.state?.listKey ?? location.key;
  const key = params.get("sort") ?? "lastActivity";
  const sort = (Object.hasOwn(sortable, key) ? key : "lastActivity") as keyof typeof sortable;
  const ascending = params.get("order") === "asc";
  return (
    <div className="session-rows" data-recent={recent}>
      {!recent && (
        <label className="compact-sort field">
          Sort sessions
          <select
            value={sort + ":" + (ascending ? "asc" : "desc")}
            onChange={(e) => {
              const [sort, order] = e.target.value.split(":");
              update({ sort, order });
            }}
          >
            {Object.entries(sortable).flatMap(([key, label]) =>
              ["desc", "asc"].map((order) => (
                <option key={key + order} value={key + ":" + order}>
                  {label} {order === "desc" ? "↓" : "↑"}
                </option>
              )),
            )}
          </select>
        </label>
      )}
      <Table
        containerProps={{
          role: "region",
          "aria-label": recent ? "Recent sessions" : "Matching sessions",
          tabIndex: 0,
          className: "table-scroll session-table",
        }}
      >
        <TableHeader>
          <TableRow>
            {["Project", "Agent", "Model", "Status"].map((label) => (
              <TableHead
                key={label}
                scope="col"
                className={label === "Project" ? "" : "session-extra"}
              >
                {label}
              </TableHead>
            ))}
            {Object.entries(sortable).map(([field, label]) => {
              if (recent && field === "turns") return null;
              return (
                <TableHead
                  key={field}
                  scope="col"
                  className={
                    field === "lastActivity"
                      ? "session-extra"
                      : field === "turns"
                        ? "numeric session-extra"
                        : "numeric"
                  }
                  aria-sort={
                    recent
                      ? undefined
                      : field !== sort
                        ? "none"
                        : ascending
                          ? "ascending"
                          : "descending"
                  }
                >
                  {recent ? (
                    label
                  ) : (
                    <button
                      className="inline-flex items-center gap-1"
                      onClick={() =>
                        update({
                          sort: field,
                          order: field === sort && !ascending ? "asc" : "desc",
                        })
                      }
                    >
                      {label}
                      <ArrowUpDown size={13} />
                    </button>
                  )}
                </TableHead>
              );
            })}
            <TableHead scope="col" className="numeric">
              <span className="session-extra">Estimated cost</span>
              <span className="session-mobile">Est. cost</span>
            </TableHead>
            {!recent && (
              <TableHead scope="col" className="session-extra">
                Actions
              </TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((row) => (
            <TableRow key={row.id}>
              <TableHead scope="row" className="session-project">
                <Link
                  aria-label={
                    recent
                      ? "Open " + (row.project?.name ?? "project") + " session " + row.externalId
                      : undefined
                  }
                  className="text-link"
                  title={row.externalId}
                  state={
                    recent
                      ? { from: paths.overview, search: location.search }
                      : { search: location.search, listKey: positionKey }
                  }
                  onClick={(event) => {
                    if (!recent)
                      listPosition.current = {
                        key: positionKey,
                        top: window.scrollY,
                        left: event.currentTarget.closest(".table-scroll")?.scrollLeft ?? 0,
                      };
                  }}
                  to={link(paths.session(row.id))}
                >
                  {row.project?.name ?? "Unknown project"}
                  {!recent && (
                    <span className="mono muted block font-normal session-id">
                      {row.externalId}
                    </span>
                  )}
                </Link>
                <span className="session-mobile">
                  <AgentBadge id={row.agentId} />
                </span>
              </TableHead>
              <TableCell className="session-extra">
                <AgentBadge id={row.agentId} />
              </TableCell>
              <TableCell className="mono session-extra">
                {(row.models.length ? row.models : ["Unknown"]).map((model) => (
                  <div key={model}>{model}</div>
                ))}
              </TableCell>
              <TableCell className="session-extra">
                <StatusBadge status={row.status} />
              </TableCell>
              <TableCell className="session-extra mono muted">
                {activityTime(row.lastActivityAt)}
              </TableCell>
              {!recent && <TableCell className="numeric mono session-extra">{row.turns}</TableCell>}
              <TableCell className="numeric mono">
                {row.hasUsage ? tokenCount(row.tokens) : "N/A"}
                {row.partial && <span className="partial"> Partial</span>}
              </TableCell>
              <TableCell className="numeric">
                <EstimatedCost cost={row.cost} />
                {!recent && (
                  <div className="text-xs muted">
                    <PricingCoverage cost={row.cost} />
                  </div>
                )}
              </TableCell>
              {!recent && (
                <TableCell className="session-actions">
                  <div className="session-mobile muted">
                    <StatusBadge status={row.status} /> {row.models.join(", ")} · {row.turns}{" "}
                    {row.turns === 1 ? "turn" : "turns"}
                    <div className="mono">
                      {activityTime(row.lastActivityAt)} ({timeZone})
                    </div>
                  </div>
                  <DeleteSessionDialog session={row} />
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
