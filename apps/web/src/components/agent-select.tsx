import { Layers } from "lucide-react";
import { catalog, groups } from "@/types/agent";
import type { AgentSource } from "@/types/onboarding";
import { AgentBadge } from "./dashboard";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "./ui/select";

export function AgentSelect({
  label,
  sources,
  value,
  change,
  all = false,
  disabled,
}: {
  label: string;
  sources: AgentSource[];
  value: string;
  change: (value: string) => void;
  all?: boolean;
  disabled?: boolean;
}) {
  const items = sources.map((s) => ({ label: s.name, value: s.agentId as string }));
  if (all) items.unshift({ label: "All agents", value: "" });
  return (
    <Select
      items={items}
      value={value}
      disabled={disabled}
      onValueChange={(id) => {
        if (id !== null) change(id);
      }}
    >
      <SelectTrigger aria-label={label} className="min-w-36">
        <SelectValue>
          {() =>
            value ? (
              <AgentBadge id={value} />
            ) : (
              <>
                <Layers />
                All agents
              </>
            )
          }
        </SelectValue>
      </SelectTrigger>
      <SelectContent align="start" alignItemWithTrigger={false} className="min-w-56">
        {all && (
          <SelectItem value="">
            <Layers />
            All agents
          </SelectItem>
        )}
        {Object.entries(groups).map(([group, name]) => {
          const agents = sources.filter((s) => catalog[s.agentId].group === group);
          if (!agents.length) return null;
          return (
            <SelectGroup key={group}>
              {all && <SelectSeparator />}
              <SelectLabel className="font-medium tracking-wide uppercase">{name}</SelectLabel>
              {agents.map(({ agentId: id }) => (
                <SelectItem key={id} value={id}>
                  <span className="grid gap-0.5">
                    <AgentBadge id={id} />
                    {catalog[id].detail && (
                      <span className="muted pl-6 text-xs">{catalog[id].detail}</span>
                    )}
                  </span>
                </SelectItem>
              ))}
            </SelectGroup>
          );
        })}
      </SelectContent>
    </Select>
  );
}
