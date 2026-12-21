import { Link } from "react-router";
import { AgentBadge, DashboardTable } from "@/components/dashboard";
import { TableCell, TableHead, TableRow } from "@/components/ui/table";
import { EstimatedCost, PricingCoverage } from "@/components/cost";
import { paths } from "@/config/paths";
import { useDashboard } from "@/hooks/use-dashboard";
import { tokenCount } from "@/lib/formatters";
import type { ModelItem } from "@/types/model";
import { PricingStatus } from "./pricing-status";
import { PricingHistory } from "./pricing-history";

export function ModelsTable({ items }: { items: ModelItem[] }) {
  const { link } = useDashboard();
  return (
    <div className="model-rows">
      <DashboardTable
        title="Models and pricing"
        headers={[
          "Model",
          "Agent",
          "#Tokens",
          "#Estimated cost",
          "#Coverage",
          "Current pricing",
          "Actions",
        ]}
      >
        {items.map((row) => (
          <TableRow key={row.id ?? row.agentId}>
            <TableHead scope="row" className="mono">
              <Link
                className="text-link"
                to={link(paths.sessions, { agent: row.agentId, model: row.id ?? "unknown" })}
              >
                {row.name}
              </Link>
              <span className="model-mobile font-sans">
                <AgentBadge id={row.agentId} />
              </span>
            </TableHead>
            <TableCell>
              <AgentBadge id={row.agentId} />
            </TableCell>
            <TableCell className="numeric mono">
              {row.hasUsage ? tokenCount(row.tokens.total) : "No usage"}
              {row.tokens.partial && <span className="partial"> Partial</span>}
            </TableCell>
            <TableCell className="numeric">
              {row.hasUsage ? <EstimatedCost cost={row.cost} unknown={!row.id} /> : "N/A"}
            </TableCell>
            <TableCell className="numeric">
              <PricingCoverage cost={row.cost} />
            </TableCell>
            <TableCell>
              <PricingStatus pricing={row.pricing} />
            </TableCell>
            <TableCell>
              {row.id ? <PricingHistory id={row.id} name={row.name} agent={row.agentId} /> : "—"}
            </TableCell>
          </TableRow>
        ))}
      </DashboardTable>
    </div>
  );
}
