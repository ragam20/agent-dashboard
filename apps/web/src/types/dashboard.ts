export type Status = "Running" | "Idle" | "Unknown";
export type Agent = { id: string; name: string; source: string };
export type Project = { id: string; name: string; directory: string };
export type Session = {
  id: string;
  externalId: string;
  agentId: string;
  projectId: string | null;
  status: Status;
  startedAt: number;
  lastActivity: number;
  parentId: string | null;
  missingSource?: boolean;
};
export type Turn = {
  id: string;
  sessionId: string;
  at: number;
  endedAt: number | null;
  modelId: string | null;
  effort: string | null;
};
export type Category = "input" | "output" | "read" | "write";
export type Usage = Record<Category, number | null> & {
  id: string;
  sessionId: string;
  turnId: string | null;
  at: number;
  modelId: string | null;
  effort: string | null;
  reasoning: number | null;
};
export type Activity = {
  sessionId: string;
  turnId: string | null;
  at: number;
  type:
    | "created"
    | "turn-start"
    | "turn-end"
    | "model"
    | "switch"
    | "tool-call"
    | "tool-result"
    | "usage"
    | "error"
    | "compaction"
    | "subagent";
  modelId?: string;
  effort?: string | null;
  tool?: string;
  childId?: string;
};
export type Price = Record<Category, string | null> & { effective: number };
export type Prices = Record<string, Price[]>;
export type Scope = { sessions: Session[]; turns: Turn[]; events: Activity[]; usage: Usage[] };
