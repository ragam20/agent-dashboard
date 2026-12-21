import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { agentName } from "@/types/agent";
import { useDashboard } from "@/hooks/use-dashboard";
import { useEffect, useMemo, useRef, useState } from "react";
import { useDashboardFilters } from "@/features/dashboard/hooks/use-dashboard-filters";
import { cleared } from "@/features/dashboard/hooks/query";

function Search({ initial }: { initial: string }) {
  const { update } = useDashboard();
  const [value, setValue] = useState(initial);
  const [previous, setPrevious] = useState(initial);
  if (initial !== previous) {
    setPrevious(initial);
    setValue(initial);
  }
  useEffect(() => {
    if (value === initial) return;
    const timer = setTimeout(() => update({ query: value }, true), 300);
    return () => clearTimeout(timer);
  }, [value, initial, update]);
  return (
    <label className="field">
      Search sessions
      <input
        type="search"
        value={value}
        placeholder="Session ID"
        onChange={(event) => setValue(event.target.value)}
      />
    </label>
  );
}

export function Filters({ search = false }: { search?: boolean }) {
  const { params, update } = useDashboard();
  const agent = params.get("agent");
  const previousAgent = useRef(agent);
  const query = useDashboardFilters(agent);
  const data = query.data;
  const { labels, options } = useMemo(() => {
    const labels: Record<string, string> = { unknown: "Unknown" };
    for (const model of data?.models ?? [])
      labels[model.id] = model.name + " · " + agentName(model.agentId);
    for (const project of data?.projects ?? [])
      labels[project.id] = project.name + " · " + project.directory;
    const options: Record<string, [string, string[]]> = {
      model: ["Model", data?.models.map((m) => m.id) ?? []],
      project: ["Project", data?.projects.map((p) => p.id) ?? []],
      status: ["Status", data?.statuses ?? []],
      effort: ["Reasoning effort", [...(data?.efforts ?? [])]],
      tool: ["Tool", [...(data?.tools ?? [])]],
    };
    if (data)
      for (const [key, unknown] of Object.entries(data.unknown))
        if (unknown && !options[key][1].includes("unknown")) options[key][1].push("unknown");
    return { labels, options };
  }, [data]);
  useEffect(() => {
    if (previousAgent.current === agent || !data) return;
    previousAgent.current = agent;
    const changes: Record<string, string[]> = {};
    for (const [key, [, values]] of Object.entries(options)) {
      const selected = params.getAll(key);
      const valid = selected.filter((value) => values.includes(value));
      if (valid.length !== selected.length) changes[key] = valid;
    }
    if (Object.keys(changes).length) update(changes, true);
  }, [agent, params, options, update, data]);
  const initial = params.get("query") ?? "";
  const count = Object.keys(options).reduce((n, key) => n + params.getAll(key).length, 0);
  const fields = (
    <>
      {query.isError && (
        <p role="alert" className="form-error">
          Couldn’t refresh filter options.{" "}
          <Button variant="ghost" onClick={() => void query.refetch()}>
            Retry filters
          </Button>
        </p>
      )}
      {Object.entries(options).map(([key, [title, values]]) => {
        const selected = params.getAll(key);
        const choices = (
          <>
            {values.map((value) => (
              <label key={value} className="filter-option">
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
                <span className="min-w-0 wrap-anywhere">
                  {Object.hasOwn(labels, value) ? labels[value] : value}
                </span>
              </label>
            ))}
            {!values.length && <p>{query.isPending ? "Loading…" : "No options available"}</p>}
          </>
        );
        const value = selected.length
          ? selected.length + " selected"
          : query.isPending
            ? "Loading…"
            : "All";
        return search ? (
          <div key={key} className="field">
            <span>{title}</span>
            <Popover>
              <PopoverTrigger aria-label={title + " filter"} className="filter-trigger">
                {value}
                <ChevronDown size={14} />
              </PopoverTrigger>
              <PopoverContent
                align="start"
                className="max-h-[min(16rem,var(--available-height))] w-max min-w-44 max-w-[calc(100vw-1rem)] gap-1 overflow-y-auto"
              >
                {choices}
              </PopoverContent>
            </Popover>
          </div>
        ) : (
          <details key={key} className="filter-group">
            <summary>
              {title}
              <span className="muted ml-2 font-normal">{value}</span>
            </summary>
            {choices}
          </details>
        );
      })}
      <Button variant="ghost" onClick={() => update({ ...cleared, query: null })}>
        Clear filters
      </Button>
    </>
  );
  if (search)
    return (
      <div className="table-filters">
        <Search initial={initial} />
        {fields}
      </div>
    );
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" />}>
        <SlidersHorizontal /> Filters{count > 0 && " (" + count + ")"}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="max-h-[min(28rem,var(--available-height))] w-80 max-w-[calc(100vw-2rem)] gap-0 overflow-y-auto px-4 py-2"
      >
        {fields}
      </PopoverContent>
    </Popover>
  );
}
