import { on } from "node:events";
import { Worker } from "node:worker_threads";
import type { ModelPricing } from "../db/index.ts";
import { HttpException } from "../exceptions/http.exception.ts";
import type { ExportRepository } from "../repositories/export.repository.ts";
import type { PricingRepository } from "../repositories/pricing.repository.ts";
import type { ExportQuery } from "../types/export.dto.ts";
import { csvLiteral, serializeCsv, serializeCsvRow } from "../utils/csv.ts";
import { getDatabaseErrorResponse } from "../utils/database-error.ts";
import { Cost, PriceBook } from "./dashboard/cost.ts";
import { filterHistory, sortSessionSummaries, type Summary } from "./dashboard/filters.ts";
import { Tokens } from "./dashboard/metrics.ts";
import { period, type Period } from "./dashboard/period.ts";
import type { ActivityExportInput, ActivityExportMessage } from "./export.activity.worker.ts";

const identity = ["Agent", "Session ID", "Directory"];
const usageColumns = [...identity, "Timestamp UTC", "Turn ID", "Model", "Effort"];
const costColumns = ["Estimated USD", "Pricing status", "Coverage %", "Token data"];
const headers = {
  sessions: [
    ...identity,
    "Models",
    "Status",
    "Last activity UTC",
    "Turns",
    "Known tokens",
    ...costColumns,
  ],
  token: [
    ...usageColumns,
    "Input",
    "Output",
    "Cache read",
    "Cache write",
    "Reasoning",
    "Known tokens",
    "Token data",
  ],
  cost: [...usageColumns, ...costColumns],
  activity: [...identity, "Timestamp UTC", "Turn ID", "Event", "Tool", "Model", "Child session"],
  pricing: [
    "Agent",
    "Model",
    "Effective UTC",
    "Input USD/M",
    "Output USD/M",
    "Read USD/M",
    "Write USD/M",
  ],
};

const utc = (at: number | null) => csvLiteral(at === null ? null : new Date(at).toISOString());
const tokenStatus = (partial: boolean) => (partial ? "Incomplete" : "Complete");
const sessionFields = ({ session }: Summary) => [
  session.agentId,
  session.externalId,
  session.directory ?? session.project?.directory,
];
const byTimestamp = (a: { at: number | null; id: string }, b: typeof a) =>
  (a.at ?? Infinity) - (b.at ?? Infinity) || a.id.localeCompare(b.id);

function costFields(cost: Cost, incomplete: boolean) {
  const { estimatedCost, costPartial, pricingCoverage } = cost.summary();
  return [
    csvLiteral(estimatedCost),
    estimatedCost === null ? "Unpriced" : costPartial ? "Partial" : "Complete",
    pricingCoverage,
    tokenStatus(incomplete),
  ];
}

type Selection = ReturnType<typeof filterHistory>;

function* sessionRows(data: Selection, book: PriceBook, q: ExportQuery) {
  const rows = sortSessionSummaries(data.rows.values(), q);
  const costs = new Map(rows.map((row) => [row.session.id, new Cost()]));
  for (const usage of data.usage) costs.get(usage.sessionId)!.add(usage, book);
  for (const row of rows) {
    yield [
      ...sessionFields(row),
      [...row.models].sort().join(", ") || null,
      row.session.status,
      utc(row.last),
      row.turns.size,
      row.tokens.total,
      ...costFields(costs.get(row.session.id)!, row.tokens.sessionBreakdown().partial),
    ];
  }
}

function* usageRows(
  data: Selection,
  book: PriceBook,
  turns: Map<string, string | null>,
  costs: boolean,
) {
  for (const item of data.usage.sort(byTimestamp)) {
    const common = [
      ...sessionFields(data.rows.get(item.sessionId)!),
      utc(item.at),
      item.turnId === null ? null : turns.get(item.turnId),
      item.modelId === null ? null : data.models.get(item.modelId)?.name,
      item.effort,
    ];
    const tokens = new Tokens();
    tokens.add(item);
    if (costs) {
      const cost = new Cost();
      cost.add(item, book);
      yield [...common, ...costFields(cost, tokens.partial)];
    } else {
      yield [
        ...common,
        item.inputTokens,
        item.outputTokens,
        item.cacheReadTokens,
        item.cacheWriteTokens,
        item.reasoningTokens,
        tokens.total,
        tokenStatus(tokens.partial),
      ];
    }
  }
}

function* pricingRows(
  data: Selection,
  versions: ModelPricing[],
  book: PriceBook,
  bounds: Period,
  activity: Map<string, number | null>,
) {
  const used = new Map<string, Set<number | null>>();
  for (const { modelId, at } of data.usage) {
    if (modelId === null) continue;
    const effective = at === null ? null : book.status(modelId, at).currentEffectiveFrom;
    const rates = used.get(modelId) ?? new Set<number | null>();
    rates.add(effective);
    used.set(modelId, rates);
  }
  const byModel = new Map<string, ModelPricing[]>();
  for (const version of versions) {
    const list = byModel.get(version.modelId) ?? [];
    list.push(version);
    byModel.set(version.modelId, list);
  }
  for (const [id, model] of data.models) {
    if (!used.has(id) && !activity.has(id)) continue;
    const rates = used.get(id) ?? new Set<number | null>();
    const first = activity.get(id);
    if (!used.has(id) && (first == null || book.status(id, first).currentEffectiveFrom === null)) {
      rates.add(null);
    }
    const baseline = bounds && book.status(id, bounds.start).currentEffectiveFrom;
    const matching = (byModel.get(id) ?? []).filter(
      ({ effectiveFrom }) =>
        !bounds ||
        effectiveFrom === baseline ||
        rates.has(effectiveFrom) ||
        (effectiveFrom >= bounds.start && effectiveFrom < bounds.end),
    );
    if (!matching.length || rates.has(null)) {
      yield [model.agentId, model.name, "Price not configured", null, null, null, null];
    }
    for (const rate of matching) {
      yield [
        model.agentId,
        model.name,
        utc(rate.effectiveFrom),
        csvLiteral(rate.inputPrice),
        csvLiteral(rate.outputPrice),
        csvLiteral(rate.cacheReadPrice),
        csvLiteral(rate.cacheWritePrice),
      ];
    }
  }
}

export class ExportService {
  private readonly repository: ExportRepository;
  private readonly prices: PricingRepository;

  constructor(repository: ExportRepository, prices: PricingRepository) {
    this.repository = repository;
    this.prices = prices;
  }

  async *activity(query: ExportQuery, signal: AbortSignal) {
    const extension = import.meta.url.endsWith(".ts") ? "ts" : "js";
    let worker: Worker | undefined;
    try {
      worker = new Worker(new URL(`./export.activity.worker.${extension}`, import.meta.url), {
        workerData: {
          path: this.repository.databasePath,
          query,
          now: Date.now(),
        } satisfies ActivityExportInput,
      });
      const batches = on(worker, "message", { signal, close: ["exit"] });
      worker.postMessage(null);
      let first = true;
      for await (const [message] of batches as AsyncIterable<[ActivityExportMessage]>) {
        if ("error" in message) {
          if (message.error === "DATABASE_BUSY") {
            throw new HttpException(503, "Database is busy", "DATABASE_BUSY");
          }
          break;
        }
        if (first) {
          first = false;
          yield serializeCsvRow(headers.activity);
        }
        yield* message.rows;
        if (message.done) return;
        worker.postMessage(null);
      }
      throw new HttpException(500, "Could not create CSV export", "EXPORT_FAILED");
    } catch (error) {
      if (error instanceof HttpException || signal.aborted) throw error;
      throw new HttpException(500, "Could not create CSV export", "EXPORT_FAILED");
    } finally {
      await worker?.terminate();
    }
  }

  csv(q: ExportQuery & { dataset: Exclude<ExportQuery["dataset"], "activity"> }) {
    try {
      const now = Date.now();
      const bounds = period(q, now);
      const { history, versions } = this.repository.snapshot(() => ({
        history: this.repository.readHistory(q.agent, bounds),
        versions: q.dataset === "token" ? [] : this.prices.versions(q.agent),
      }));
      const activity = new Map<string, number | null>();
      const data = filterHistory(
        history,
        q,
        bounds,
        now,
        q.query,
        q.dataset === "pricing"
          ? ({ modelId, first }) => {
              if (modelId === null) return;
              const current = activity.get(modelId);
              activity.set(
                modelId,
                first === null ? (current ?? null) : Math.min(current ?? first, first),
              );
            }
          : undefined,
      );
      const book = new PriceBook(versions);
      if (q.dataset === "sessions")
        return serializeCsv(headers.sessions, sessionRows(data, book, q));
      if (q.dataset === "pricing") {
        return serializeCsv(headers.pricing, pricingRows(data, versions, book, bounds, activity));
      }
      const turns = new Map(history.turns.map(({ id, externalId }) => [id, externalId]));
      return serializeCsv(headers[q.dataset], usageRows(data, book, turns, q.dataset === "cost"));
    } catch (error) {
      if (getDatabaseErrorResponse(error)?.errorInfo.code === "DATABASE_BUSY") throw error;
      throw new HttpException(500, "Could not create CSV export", "EXPORT_FAILED");
    }
  }
}
