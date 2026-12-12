import { createHash } from "node:crypto";
import type { ParsedRecord, Parser, Row } from "../../types/ingestion.ts";
import { identifier, object } from "./metadata.ts";

function key(session: string, id: string) {
  return createHash("sha256")
    .update(JSON.stringify([session, id]))
    .digest("hex");
}

// Reconstruct v1 identities from observed rows, including inherited records
// deliberately omitted by the new parser. Never infer coverage from a session ID alone.
export class LegacyFacts {
  readonly events = new Map<string, number | null>();
  readonly usages = new Map<string, number | null>();
  private codexSession?: string;

  observe(agent: string, row: Row, offset: bigint, records: ParsedRecord[], parser: Parser) {
    if (agent === "codex") {
      // v1 switched identity on every copied session header.
      if (row.type === "session_meta") this.codexSession = identifier(object(row.payload).id);
      if (!this.codexSession || parser.deferred !== undefined) return;
      // v1 used byte offsets. Another file in this thread can reuse an offset.
      const at = typeof row.timestamp === "string" ? Date.parse(row.timestamp) : NaN;
      if (!Number.isFinite(at) || at < 0) return;
      const old = key(this.codexSession, String(offset));
      this.events.set(old, at);
      if (row.type === "event_msg" && object(row.payload).type === "token_count")
        this.usages.set(old, at);
      return;
    }

    const session = identifier(row.sessionId);
    if (!session || !records.length) return;
    const event = key(session, identifier(row.uuid) ?? String(offset));
    this.events.set(event, null);
    if (row.type !== "assistant") return;
    const message = identifier(object(row.message).id);
    const request = identifier(row.requestId);
    const conflict =
      message &&
      request &&
      parser.conflictingRequests?.has(JSON.stringify(["usage", message, request]));
    if (records.some((record) => record.usage) || conflict)
      this.usages.set(message ? key(session, message) : event, null);
  }
}
