import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useDashboard } from "@/hooks/use-dashboard";
import { modelsFor, projectFor } from "@/lib/filters";

export function Filters({ search = false }: { search?: boolean }) {
  const { source, params, update } = useDashboard();
  const options: Record<string, [string, string[]]> = {
    model: [
      "Model",
      [
        ...modelsFor(source).map((model) => model.id),
        ...(source.turns.some(({ modelId }) => modelId === null) ||
        source.usage.some(({ modelId }) => modelId === null)
          ? ["unknown"]
          : []),
      ],
    ],
    project: [
      "Project",
      [...new Set(source.sessions.map((session) => projectFor(session)?.directory ?? "unknown"))],
    ],
    status: ["Status", ["Running", "Idle", "Unknown"]],
    effort: [
      "Reasoning effort",
      [...new Set(source.turns.map((turn) => turn.effort ?? "unknown"))],
    ],
    tool: [
      "Tool",
      [
        ...new Set(
          source.events.flatMap((event) => (event.type === "tool-call" ? [event.tool!] : [])),
        ),
      ],
    ],
  };
  return (
    <div className="table-filters">
      {search && (
        <label className="field">
          Search sessions
          <input
            type="search"
            value={params.get("query") ?? ""}
            placeholder="Session ID"
            onChange={(e) => update({ query: e.target.value }, true)}
          />
        </label>
      )}
      {Object.entries(options).map(([key, [title, values]]) => {
        const selected = params.getAll(key);
        return (
          <div key={key} className="field">
            <span>{title}</span>
            <Popover>
              <PopoverTrigger
                aria-label={title + " filter"}
                className="flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-lg border bg-card px-2.5 text-left font-normal outline-none transition-colors hover:bg-muted/50 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 aria-expanded:bg-muted/50"
              >
                <span className="truncate">
                  {selected.length > 1 ? selected.length + " selected" : (selected[0] ?? "All")}
                </span>
                <ChevronDown size={14} />
              </PopoverTrigger>
              <PopoverContent
                align="start"
                className="grid h-auto max-h-[min(16rem,var(--available-height))] w-max min-w-44 max-w-[calc(100vw-1rem)] gap-1 overflow-x-hidden overflow-y-auto border bg-card p-2 ring-0"
              >
                {values.map((value) => (
                  <label
                    key={value}
                    className="flex min-w-0 cursor-pointer items-start gap-2 rounded px-2 py-1 text-left hover:bg-muted"
                  >
                    <input
                      type="checkbox"
                      checked={selected.includes(value)}
                      onChange={(e) =>
                        update({
                          [key]: e.target.checked
                            ? [...selected, value]
                            : selected.filter((item) => item !== value),
                        })
                      }
                    />
                    <span className="min-w-0 break-words">
                      {value === "unknown" ? "Unknown" : value}
                    </span>
                  </label>
                ))}
                {!values.length && <p>No options available</p>}
              </PopoverContent>
            </Popover>
          </div>
        );
      })}
      <Button
        variant="ghost"
        onClick={() =>
          update({
            query: null,
            model: null,
            project: null,
            status: null,
            effort: null,
            tool: null,
          })
        }
      >
        Clear filters
      </Button>
    </div>
  );
}
