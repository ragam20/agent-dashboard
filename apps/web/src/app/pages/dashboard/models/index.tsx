import { Panel, Empty } from "@/components/dashboard";
import { Button } from "@/components/ui/button";
import { useDashboard } from "@/hooks/use-dashboard";
import { QueryState } from "@/features/dashboard/components/query-state";
import { useModels } from "@/features/models/hooks/use-models";
import { ModelsTable } from "@/features/models/components/models-table";

export default function Models() {
  const { update } = useDashboard();
  const query = useModels();
  const data = query.data;
  const { page, totalPages } = data?.pagination ?? { page: 1, totalPages: 0 };
  return (
    <Panel
      table
      title="Model usage"
      description="Estimates use the USD rates in effect at the time of usage. The date range only affects usage and cost."
    >
      <QueryState query={query} mode="list" />
      {data &&
        (data.items.length ? (
          <ModelsTable items={data.items} />
        ) : page === 1 ? (
          <Empty
            title="No imported models"
            hint="Import session history in Settings or select another agent."
          />
        ) : null)}
      {(page > 1 || totalPages > 1) && (
        <nav
          aria-label="Model pages"
          className="flex flex-wrap justify-end items-center gap-3 border-t p-4"
        >
          <Button
            variant="outline"
            disabled={page === 1}
            onClick={() => update({ page: String(page > totalPages ? 1 : page - 1) })}
          >
            {page > totalPages ? "First page" : "Previous"}
          </Button>
          <span>
            {page} / {totalPages}
          </span>
          <Button
            variant="outline"
            disabled={page >= totalPages}
            onClick={() => update({ page: String(page + 1) })}
          >
            Next
          </Button>
        </nav>
      )}
    </Panel>
  );
}
