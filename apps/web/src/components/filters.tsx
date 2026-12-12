import { Popover } from "@base-ui/react/popover";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDashboard } from "@/hooks/use-dashboard";
import { models, projects } from "@/lib/dummy";

export function Filters({ search = false }: { search?: boolean }) {
  const { source, params, update } = useDashboard();
  const options: Record<string, [string, string[]]> = {
    model: ["Model", [...models.map((model) => model.id), "unknown"]],
    project: ["Project", [...projects.map((project) => project.directory), "unknown"]],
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
            <Popover.Root>
              <Popover.Trigger
                aria-label={title + " filter"}
                className="flex h-9 min-w-0 items-center justify-between rounded-lg border bg-card px-2.5 font-normal"
              >
                <span className="truncate">
                  {selected.length > 1 ? selected.length + " selected" : (selected[0] ?? "All")}
                </span>
                <ChevronDown size={14} />
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Positioner sideOffset={4} align="start" className="z-30">
                  <Popover.Popup className="grid max-h-64 min-w-44 max-w-[90vw] gap-1 overflow-auto rounded-lg border bg-card p-2 shadow-md">
                    {values.map((value) => (
                      <label
                        key={value}
                        className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 hover:bg-muted"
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
                        {value === "unknown" ? "Unknown" : value}
                      </label>
                    ))}
                    {!values.length && <p>No options available</p>}
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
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
