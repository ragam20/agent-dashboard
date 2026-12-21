import type { Cursor } from "./resume.ts";
import type { ParserState, Parser, Report, Row } from "../../types/ingestion.ts";
import { GrokIndex } from "./grok.ts";
import { GeminiIndex } from "./gemini.ts";
import { ClaudeIndex } from "./claude.ts";
import { CodexIndex } from "./codex.ts";

export type SourceIndex = JsonIndex | GeminiIndex;
interface JsonIndex {
  observe?(path: string, row: Row): void;
  parser(path: string, report: Report, state?: ParserState | null, cursor?: Cursor): Parser;
}

export const adapters: ReadonlyMap<string, new () => SourceIndex> = new Map<
  string,
  new () => SourceIndex
>([
  ["codex", CodexIndex],
  ["claude-code", ClaudeIndex],
  ["grok", GrokIndex],
  ["gemini", GeminiIndex],
]);
