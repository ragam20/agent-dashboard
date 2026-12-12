import { Link } from "react-router";
import { Filters } from "@/components/filters";
import { useDashboard } from "@/hooks/use-dashboard";
import { useAnalytics } from "@/features/analytics/hooks/use-analytics";
import { AnalyticsGroup } from "@/features/analytics/components/analytics-group";
import { Coverage, QueryState } from "@/features/dashboard/components/query-state";

const groups = { token: "Token", model: "Model", cost: "Cost", activity: "Activity" };
export default function Analytics() {
  const { params } = useDashboard();
  const query = useAnalytics();
  const tab = params.get("group") ?? "token";
  const group = Object.hasOwn(groups, tab) ? tab : "token";
  return (
    <>
      <nav className="section-tabs w-fit" aria-label="Analytics groups">
        {Object.entries(groups).map(([key, title]) => {
          const next = new URLSearchParams(params);
          next.set("group", key);
          return (
            <Link key={key} aria-current={key === group ? "page" : undefined} to={"?" + next}>
              {title}
            </Link>
          );
        })}
      </nav>
      <Filters />
      <QueryState query={query} mode="analytics" group={group} />
      {query.data && (
        <>
          <Coverage coverage={query.data.coverage} />
          {query.data.coverage.hasMatchingData && (
            <AnalyticsGroup group={group} data={query.data} />
          )}
        </>
      )}
    </>
  );
}
