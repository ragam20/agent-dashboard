import { Panel, Empty } from "@/components/dashboard";
import { Button } from "@/components/ui/button";
import { Coverage, QueryState } from "@/features/dashboard/components/query-state";
import { ProjectsTable } from "@/features/projects/components/projects-table";
import { useProjects } from "@/features/projects/hooks/use-projects";
import { useDashboard } from "@/hooks/use-dashboard";
import { count } from "@/lib/formatters";

export default function Projects() {
  const { update } = useDashboard();
  const query = useProjects();
  const { data } = query;
  const pagination = data?.pagination;
  const go = (page: number) => update({ page: page === 1 ? null : String(page) });
  return (
    <Panel
      table
      title="Project usage"
      description="Grouped by working directory."
      action={
        pagination && (
          <span className="muted text-sm">
            {count(pagination.total)} matching {pagination.total === 1 ? "project" : "projects"}
          </span>
        )
      }
    >
      <QueryState query={query} mode="list" />
      {data && <Coverage coverage={data.coverage} projects />}
      {data && data.items.length > 0 && <ProjectsTable items={data.items} />}
      {pagination &&
      pagination.total > 0 &&
      pagination.page > 1 &&
      pagination.page > pagination.totalPages ? (
        <Empty
          title="Page unavailable"
          hint={
            <Button variant="outline" onClick={() => go(1)}>
              First page
            </Button>
          }
        />
      ) : (
        pagination &&
        pagination.totalPages > 1 && (
          <nav
            aria-label="Project pages"
            className="flex flex-wrap justify-end items-center gap-3 border-t p-4"
          >
            <Button
              variant="outline"
              disabled={pagination.page === 1}
              onClick={() => go(pagination.page - 1)}
            >
              Previous
            </Button>
            <span>
              {pagination.page} / {pagination.totalPages}
            </span>
            <Button
              variant="outline"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => go(pagination.page + 1)}
            >
              Next
            </Button>
          </nav>
        )
      )}
    </Panel>
  );
}
