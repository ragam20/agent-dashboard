export const diagnosticLabels = {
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
  diagnostics: Partial<Record<IngestionDiagnostic, number>>;
};
