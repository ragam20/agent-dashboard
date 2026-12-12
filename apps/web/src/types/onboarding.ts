type AgentId = "codex" | "claude-code";
export type SourceStatus = "detected" | "missing" | "inaccessible" | "not_directory";

export type AgentSource = {
  agentId: AgentId;
  name: string;
  directory: string;
  automaticDirectory: string;
  discoveryType: "automatic" | "manual";
  enabled: boolean;
  status: SourceStatus;
};

export type SourceInput = Pick<AgentSource, "agentId" | "enabled"> &
  ({ discoveryType: "automatic" } | { discoveryType: "manual"; directory: string });

export type OnboardingConfiguration = {
  completed: boolean;
  historyImportPending: boolean;
  sources: AgentSource[];
};
