import { addDays, startOfDay } from "date-fns";
import type {
  Activity,
  Agent,
  Prices,
  Project,
  Session,
  Status,
  Turn,
  Usage,
} from "@/types/dashboard";

export const agents: Agent[] = [
  { id: "codex", name: "Codex", source: "~/.codex/sessions" },
  { id: "claude", name: "Claude Code", source: "~/.claude/projects" },
];
export const projects: Project[] = [
  { id: "monitor", name: "agent-monitor", directory: "~/work/agent-monitor" },
  { id: "toolkit", name: "dev-toolkit", directory: "~/work/dev-toolkit" },
  { id: "docs", name: "docs-site", directory: "~/work/docs-site" },
  { id: "archive", name: "docs-site", directory: "~/archive/docs-site" },
];
export const models = [
  { id: "codex-atlas", agentId: "codex" },
  { id: "claude-ember", agentId: "claude" },
  { id: "codex-scout", agentId: "codex" },
];

export function samplePrices(now: number): Prices {
  return {
    "codex-atlas": [
      { effective: +addDays(now, -180), input: "2", output: "9", read: "0.2", write: "2" },
      { effective: +addDays(now, -4), input: "2.5", output: "10", read: "0.25", write: "2.5" },
    ],
    "claude-ember": [
      { effective: +addDays(now, -180), input: "3", output: "15", read: "0.3", write: "3.75" },
    ],
  };
}

type Sample = [
  externalId: string,
  projectId: string | null,
  daysAgo: number,
  status: Status,
  volumes: number[],
  parent?: string,
];
const samples: Sample[] = [
  ["cx-7a21b8", "monitor", 0, "Running", [84, 61, 95]],
  ["cc-4d90f2", "toolkit", 0, "Running", [72, 88]],
  ["cx-0fb62e", "monitor", 1, "Idle", [52, 73], "cx-7a21b8"],
  ["cx-9d137e", "monitor", 1, "Unknown", [33], "cx-0fb62e"],
  ["cc-2fb18a", "docs", 3, "Idle", [92, 72, 56]],
  ["cx-8ce417", "toolkit", 5, "Idle", [45, 83, 67]],
  ["cc-6ab51c", "monitor", 9, "Idle", [120, 82]],
  ["cx-1b772e", "docs", 48, "Idle", [64, 51]],
  ["cx-2354ad", "toolkit", 2, "Idle", [42, 39]],
  ["cc-5ebd31", "monitor", 4, "Idle", [95, 81, 73]],
  ["cc-4b703a", "archive", 6, "Idle", [51, 32]],
  ["cx-993b1a", null, 2, "Unknown", [27]],
  ["cc-fff262", "docs", 6, "Idle", [34, 56]],
  ["cx-e40351", "docs", 3, "Idle", [70, 94]],
  ["cx-aed11b", "monitor", 10, "Idle", [92, 84, 43]],
  ["cc-fd7a24", "toolkit", 11, "Idle", [45, 38]],
  ["cx-854f98", "docs", 13, "Idle", [78, 64]],
  ["cc-56e44e", "archive", 24, "Unknown", [44]],
  ["cc-613fbd", "monitor", 110, "Idle", [42, 72]],
];

// Anchor the fixture once so saved prices always apply to the same events.
export function createData(anchor: number) {
  const sessions: Session[] = [];
  const turns: Turn[] = [];
  const usage: Usage[] = [];
  const events: Activity[] = [];
  samples.forEach(([externalId, projectId, days, status, volumes, parent], index) => {
    const agentId = externalId.startsWith("cx") ? "codex" : "claude";
    const id = agentId + ":" + externalId;
    const session: Session = {
      id,
      externalId,
      agentId,
      projectId,
      status,
      parentId: parent ? agentId + ":" + parent : null,
      startedAt: anchor,
      lastActivity: 0,
      missingSource: externalId === "cx-9d137e",
    };
    sessions.push(session);
    volumes.forEach((volume, i) => {
      const day = +startOfDay(addDays(anchor, -(index === 0 && i === 0 ? 2 : days)));
      const scale = Math.min(1, (anchor - day) / 86400000);
      const hour = index === 3 ? 19 : 8 + ((index * 5) % 12);
      const at = day + Math.floor((hour * 3600 + i * 360 + 840) * 1000 * scale);
      const after = (seconds: number) => at + Math.floor(seconds * 1000 * scale);
      const scout = (index === 0 && i === 1) || index === 3;
      const modelId = agentId === "claude" ? "claude-ember" : scout ? "codex-scout" : "codex-atlas";
      const effort =
        ((index + i) % 4 === 1 && agentId === "claude") || index === 3
          ? null
          : ["High", "Medium", "Low"][(index + i) % 3];
      const tool =
        agentId === "claude"
          ? ["Read", "Grep", "Bash"][(index + i) % 3]
          : scout || i % 2
            ? "apply_patch"
            : "exec_command";
      const turnId = id + ":" + (i + 1);
      const open = status !== "Idle" && i === volumes.length - 1;
      const endedAt = open ? null : after(96 + i * 31);
      turns.push({ id: turnId, sessionId: id, at, endedAt, modelId, effort });
      const log = (seconds: number, type: Activity["type"], fields: Partial<Activity> = {}) => {
        const time = after(seconds);
        events.push({ sessionId: id, turnId, at: time, type, ...fields });
        session.lastActivity = Math.max(session.lastActivity, time);
      };
      if (!i) {
        session.startedAt = at;
        log(0, "created", { turnId: null });
      }
      log(0, "turn-start");
      if (!index && i) log(1, "switch", { modelId });
      log(2, "model", { modelId, effort });
      log(4, "tool-call", { tool });
      if (!open) log(7, index === 4 && i === 1 ? "error" : "tool-result", { tool });
      const attributed = externalId !== "cx-993b1a";
      const record: Usage = {
        id: turnId + ":usage",
        sessionId: id,
        turnId: attributed ? turnId : null,
        at: after(17),
        modelId: attributed ? modelId : null,
        effort: attributed ? effort : null,
        input: volume * 2800,
        output: volume * 460,
        read: volume * (4400 + i * 700),
        write: externalId === "cc-56e44e" ? null : agentId === "claude" ? volume * 480 : 0,
        reasoning: !attributed || !effort ? null : volume * (effort === "High" ? 170 : 92),
      };
      usage.push(record);
      log(17, "usage", { turnId: record.turnId });
      if (i === 1 && days === 5) log(30, "compaction");
      if (endedAt !== null) log(96 + i * 31, "turn-end");
    });
    if (session.parentId) {
      const ancestor = sessions.find((item) => item.id === session.parentId)!;
      const at = session.startedAt - 1000;
      ancestor.lastActivity = Math.max(ancestor.lastActivity, at);
      events.push({ sessionId: ancestor.id, at, turnId: null, type: "subagent", childId: id });
    }
  });
  return { sessions, turns, usage, events };
}
