export const diagnosticLabels = {
  USAGE_CONFLICT: "Conflicting token snapshots",
  USAGE_INCOMPLETE: "Incomplete token usage",
  FORK_DEFERRED: "Fork history awaiting parent data",
  RELATION_CONFLICT: "Conflicting parent relationships",
  PROJECT_CHANGED: "Working directory changed",
  INVALID_LINE: "Invalid JSONL records",
  UNSUPPORTED_RECORD: "Unsupported records",
  OUTSIDE_SOURCE: "Files outside the allowed directory",
  SOURCE_UNAVAILABLE: "Source unavailable",
  FILE_UNAVAILABLE: "Files could not be read",
  WRITE_FAILED: "Database write failed",
  UNSUPPORTED_AGENT: "Unsupported agent",
  SOURCE_CHANGED: "Source configuration changed",
} as const;

export type IngestionDiagnostic = keyof typeof diagnosticLabels;
export type IngestionResult = {
  sources: number;
  files: number;
  sessions: number;
  events: number;
  failures: number;
  diagnostics: Partial<Record<IngestionDiagnostic, number>>;
};
