import { Link } from "react-router";
import { AgentBadge, Cost, Empty, Panel, Table, Tokens } from "@/components/dashboard";
import { Export } from "@/components/export";
import { PricingDialog } from "@/features/models/components/pricing-dialog";
import { useDashboard } from "@/hooks/use-dashboard";
import { paths } from "@/config/paths";
import { models } from "@/lib/dummy";
import { percentage } from "@/lib/formatters";
import { keys, usageMetrics } from "@/lib/pricing";

export default function Models() {
  const { scope, source, prices, global, link, now } = useDashboard();
  const unknown = usageMetrics(
    scope.usage.filter((row) => row.modelId === null),
    prices,
  );
  const rows = models
    .filter(
      (model) =>
        (!global.has("agent") || model.agentId === global.get("agent")) &&
        source.turns.some((turn) => turn.modelId === model.id),
    )
    .map((model) => {
      const metrics = usageMetrics(
        scope.usage.filter((row) => row.modelId === model.id),
        prices,
      );
      const versions = prices[model.id] ?? [];
      const current = versions.findLast((row) => row.effective <= now);
      const status = !current
        ? "Price not configured"
        : keys.every((key) => current[key] !== null)
          ? "Configured"
          : "Partial pricing";
      return { ...model, metrics, status, versions };
    })
    .sort((a, b) => b.metrics.tokens - a.metrics.tokens);
  return (
    <Panel
      title="Models and pricing"
      description="Illustrative demo rates in USD per million tokens. Estimates use the rates in effect at the time of usage."
      table
      action={<Export initial="pricing" />}
    >
      {rows.length || unknown.tokens ? (
        <Table
          title="Model pricing"
          headers={[
            "Model",
            "Agent",
            "#Tokens",
            "#Estimated cost",
            "#Pricing coverage",
            "Current pricing",
            "Actions",
          ]}
        >
          {rows.map((row) => (
            <tr key={row.id}>
              <th scope="row" className="mono">
                <Link className="text-link" to={link(paths.sessions, { model: row.id })}>
                  {row.id}
                </Link>
              </th>
              <td>
                <AgentBadge id={row.agentId} />
              </td>
              <td className="numeric mono">
                <Tokens metrics={row.metrics} />
              </td>
              <td className="numeric mono">
                <Cost metrics={row.metrics} />
              </td>
              <td className="numeric mono">{percentage(row.metrics.coverage)}</td>
              <td>
                <span
                  className={
                    "price-badge " +
                    (row.status === "Configured"
                      ? "price-badge--configured"
                      : "price-badge--unpriced")
                  }
                >
                  {row.status}
                </span>
                <div className="text-xs muted mt-1">
                  {row.versions.length} {row.versions.length === 1 ? "version" : "versions"}
                </div>
              </td>
              <td>
                <PricingDialog model={row.id} />
              </td>
            </tr>
          ))}
          {unknown.tokens > 0 && (
            <tr>
              <th scope="row">
                <Link className="text-link mono" to={link(paths.sessions, { model: "unknown" })}>
                  Unknown
                </Link>
              </th>
              <td>
                {[
                  ...new Set(
                    scope.sessions
                      .filter((session) =>
                        scope.usage.some(
                          (row) => row.sessionId === session.id && row.modelId === null,
                        ),
                      )
                      .map((session) => session.agentId),
                  ),
                ].map((id) => (
                  <AgentBadge key={id} id={id} />
                ))}
              </td>
              <td className="numeric mono">
                <Tokens metrics={unknown} />
              </td>
              <td className="numeric mono">N/A</td>
              <td className="numeric mono">{percentage(unknown.coverage)}</td>
              <td colSpan={2}>Model ID unavailable</td>
            </tr>
          )}
        </Table>
      ) : (
        <Empty
          title="No models for this profile"
          hint="Import sample sessions in Settings or choose another profile."
        />
      )}
    </Panel>
  );
}
