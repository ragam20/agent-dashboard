import { Activity, ArrowLeftRight, Database, Layers, SquareTerminal, Wrench } from "lucide-react";
import { Stat } from "@/components/dashboard";
import { count, percentage, tokenCount } from "@/lib/formatters";
import type { OverviewData } from "@/types/overview";

export function OverviewMetrics({ metrics: m }: { metrics: OverviewData["metrics"] }) {
  return (
    <div className="stat-grid stat-grid--three">
      <Stat
        label="Total tokens"
        value={<span className="break-all">{tokenCount(m.tokens.total)}</span>}
        icon={Layers}
        note={m.tokens.partial && <span className="partial">Partial</span>}
      />
      <Stat label="Total sessions" value={count(m.sessions)} icon={SquareTerminal} />
      <Stat label="Total turns" value={count(m.turns)} icon={ArrowLeftRight} />
      <Stat label="Tool calls" value={count(m.toolCalls)} icon={Wrench} />
      <Stat label="Cache hit ratio" value={percentage(m.cacheHitRatio)} icon={Database} />
      <Stat
        label="Running sessions"
        value={count(m.runningSessions)}
        icon={Activity}
        note="Across all dates"
      />
    </div>
  );
}
