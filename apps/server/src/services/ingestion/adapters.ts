import type { Cursor } from "./resume.ts";
import type { ParserState, Parser, Report, Row } from "../../types/ingestion.ts";
import { ClaudeIndex } from "./claude.ts";
import { CodexIndex } from "./codex.ts";

export interface SourceIndex {
  observe(path: string, row: Row): void;
  parser(path: string, report: Report, state?: ParserState | null, cursor?: Cursor): Parser;
}

export const adapters: ReadonlyMap<string, new () => SourceIndex> = new Map<
  string,
  new () => SourceIndex
>([
  ["codex", CodexIndex],
  ["claude-code", ClaudeIndex],
]);
