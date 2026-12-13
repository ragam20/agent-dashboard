export type Status = "Running" | "Idle" | "Unknown";
export type Project = { id: string; name: string; directory: string };
export type Session = {
  id: string;
  externalId: string;
  agentId: string;
  project?: Project;
  status: Status;
  startedAt: number;
  lastActivity: number;
  parentId: string | null;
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
export type Price = Record<Category, string | null> & { effective: number };
export type Prices = Record<string, Price[]>;
