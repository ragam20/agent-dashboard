import { AgentBadge } from "@/components/dashboard";
import { agents } from "@/lib/dummy";
import { sourceStatus, type Source } from "@/lib/demo";

export function Sources({
  sources,
  onChange,
}: {
  sources: Source[];
  onChange: (sources: Source[]) => void;
}) {
  return (
    <div className="grid gap-4">
      {sources.map((source) => {
        const agent = agents.find((item) => item.id === source.id)!;
        function change(fields: Partial<Source>) {
          onChange(sources.map((item) => (item === source ? { ...item, ...fields } : item)));
        }
        const status = sourceStatus(source);
        return (
          <fieldset key={source.id} className="grid gap-3 border-t pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <AgentBadge id={source.id} />
              <span
                className={
                  status === "Detected" ? "text-xs text-green-700" : "text-xs text-amber-800"
                }
              >
                {status}
              </span>
              <label className="ml-auto flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={source.enabled}
                  onChange={(e) => change({ enabled: e.target.checked })}
                  aria-label={"Enable " + agent.name}
                />
                Enabled
              </label>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="field">
                Discovery
                <select
                  value={source.automatic ? "auto" : "custom"}
                  onChange={(e) =>
                    change({ automatic: e.target.value === "auto", directory: agent.source })
                  }
                >
                  <option value="auto">Automatic</option>
                  <option value="custom">Custom</option>
                </select>
              </label>
              <label className="field flex-1 basis-44">
                Sample directory
                <input
                  className="mono read-only:bg-muted"
                  value={source.directory}
                  readOnly={source.automatic}
                  required
                  pattern=".*\S.*"
                  onChange={(e) => change({ directory: e.target.value })}
                />
              </label>
            </div>
          </fieldset>
        );
      })}
      <p className="text-xs text-muted-foreground">
        Demo paths only. Use “missing” or “inaccessible” in a custom path to preview discovery
        errors.
      </p>
    </div>
  );
}
