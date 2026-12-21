import type { History } from "../../repositories/session.repository.ts";
import { Cost, type PriceBook } from "./cost.ts";
import type { filterHistory } from "./filters.ts";
import { Tokens } from "./metrics.ts";

type Filtered = ReturnType<typeof filterHistory>;
function percent(n: bigint, d: bigint) {
  if (!d) return null;
  const negative = n < 0n !== d < 0n;
  const divisor = d < 0n ? -d : d;
  const numerator = n < 0n ? -n : n;
  return Number((numerator * 1000000n + divisor / 2n) / divisor) / (negative ? -10000 : 10000);
}

function metric(
  value: string | number | null,
  partial = false,
  numerator = BigInt(value ?? 0),
  denominator = 1n,
) {
  return { value, partial, numerator, denominator };
}

export function historical(data: Filtered, turns: History["turns"], book: PriceBook) {
  const total = new Tokens(),
    attributed = new Tokens(),
    cost = new Cost();
  const attributedIds = new Set<string>();
  let input = 0n,
    read = 0n,
    write = 0n,
    eligibleEvents = 0;
  let output = 0n,
    covered = 0n,
    reasoning = 0n,
    reasoningPartial = false,
    outputPartial = false;
  let unattributedEvents = 0;
  for (const row of data.usage) {
    total.add(row);
    cost.add(row, book);
    if (row.turnId) {
      attributed.add(row);
      attributedIds.add(row.turnId);
    } else unattributedEvents++;
    const {
      inputTokens: i,
      cacheReadTokens: r,
      cacheWriteTokens: w,
      outputTokens: o,
      reasoningTokens: t,
    } = row;
    if (i !== null && r !== null && w !== null) {
      eligibleEvents++;
      input += i + r + w;
      read += r;
      write += w;
    }
    if (o !== null) {
      output += o;
      if (t !== null) {
        covered += o;
        reasoning += t;
      } else if (o > 0n) reasoningPartial = true;
    } else outputPartial = true;
  }
  const agents = new Set<string>();
  let turnCount = 0,
    toolCalls = 0,
    durationMs = 0n,
    timedTurns = 0;
  for (const row of data.rows.values()) {
    agents.add(row.session.agentId);
    turnCount += row.turns.size;
    toolCalls += row.toolCalls;
  }
  for (const { sessionId, id, startedAt, endedAt } of turns) {
    if (
      data.rows.get(sessionId)?.turns.has(id) &&
      startedAt !== null &&
      endedAt !== null &&
      endedAt >= startedAt
    ) {
      timedTurns++;
      durationMs += BigInt(endedAt - startedAt);
    }
  }
  const excludedEvents = data.usage.length - eligibleEvents;
  const cache = {
    hitRatio: percent(read, input),
    writeRatio: percent(write, input),
    eligibleEvents,
    excludedEvents,
    partial: excludedEvents > 0,
  };
  const tokens = total.breakdown();
  const summary = cost.summary();
  const divisor = BigInt(attributedIds.size);
  const average = divisor
    ? ((attributed.total * 10000n + divisor / 2n) / divisor)
        .toString()
        .padStart(5, "0")
        .replace(/(\d{4})$/, ".$1")
        .replace(/\.?0+$/, "")
    : null;
  const averagePartial = attributed.partial || unattributedEvents > 0;
  const token = {
    tokens: { ...tokens, reasoning: total.sessionBreakdown().reasoning },
    totalInput:
      tokens.input === null && tokens.cacheRead === null && tokens.cacheWrite === null
        ? null
        : String(total.total - output),
    events: data.usage.length,
    attributedTurns: attributedIds.size,
    unattributedEvents,
    average,
    averagePartial,
    cache,
    categories: (["input", "output", "cacheRead", "cacheWrite"] as const).map((key) => ({
      key,
      tokens: tokens[key],
      share: tokens[key] === null ? null : percent(BigInt(tokens[key]), total.total),
      partial: total.incomplete(key),
    })),
  };
  const model = {
    reasoningRatio: percent(reasoning, covered),
    reasoningCoverage: percent(covered, output),
    reasoningPartial: reasoningPartial || outputPartial,
    outputPartial,
  };
  const activity = {
    turns: turnCount,
    timedTurns,
    durationPartial: timedTurns < turnCount,
    averageDuration: timedTurns ? Number(durationMs) / timedTurns / 1000 : null,
    errors: agents.has("codex") ? data.errors : null,
    errorsPartial: agents.size > 1,
  };
  const metrics = {
    tokens,
    cost: summary,
    sessions: data.rows.size,
    turns: turnCount,
    toolCalls,
    cacheHitRatio: cache.hitRatio,
    cache,
  };
  // Keep exact fractions for relative changes, even when the displayed baseline rounds to zero.
  const values = {
    tokens: metric(total.hasKnownUsage ? tokens.total : null, tokens.partial),
    sessions: metric(metrics.sessions),
    turns: metric(turnCount),
    toolCalls: metric(toolCalls),
    estimatedCost: metric(summary.estimatedCost, summary.costPartial, cost.scaledCost),
    cacheSavings: metric(summary.cacheSavings, summary.savingsPartial, cost.scaledSavings),
    pricingCoverage: metric(
      summary.pricingCoverage,
      summary.usagePartial,
      BigInt(summary.pricedTokens),
      total.total,
    ),
    cacheHitRatio: metric(cache.hitRatio, cache.partial, read, input),
    cacheWriteRatio: metric(cache.writeRatio, cache.partial, write, input),
    average: metric(average, averagePartial, attributed.total, divisor),
    reasoningRatio: metric(model.reasoningRatio, model.reasoningPartial, reasoning, covered),
    reasoningCoverage: metric(model.reasoningCoverage, outputPartial, covered, output),
    errors: metric(activity.errors, activity.errorsPartial),
    averageDuration: metric(
      activity.averageDuration,
      activity.durationPartial,
      durationMs,
      BigInt(timedTurns),
    ),
  };
  return { metrics, token, model, activity, values };
}

type Values = ReturnType<typeof historical>["values"];
export function compare(current: Values, previous: Values) {
  return Object.fromEntries(
    (Object.keys(current) as (keyof Values)[]).map((key) => {
      const a = current[key],
        b = previous[key];
      const partial = a.partial || b.partial;
      const baseline = b.numerator * a.denominator;
      const changePercent =
        partial || a.value === null || b.value === null
          ? null
          : percent(a.numerator * b.denominator - baseline, baseline);
      return [key, { previous: b.value, changePercent, partial }];
    }),
  );
}

export function trends({ usage, rows }: Filtered, starts: number[], book: PriceBook) {
  const totals = () => ({ tokens: new Tokens(), cost: new Cost() });
  const buckets = starts.map((at) => ({
    at,
    ...totals(),
    agents: new Map<string, ReturnType<typeof totals>>(),
  }));
  let timed = false;
  for (const row of usage) {
    if (row.at === null) continue;
    timed = true;
    let low = 0,
      high = starts.length;
    while (low + 1 < high) {
      const mid = Math.floor((low + high) / 2);
      if (starts[mid] <= row.at) low = mid;
      else high = mid;
    }
    const bucket = buckets[low];
    const id = rows.get(row.sessionId)!.session.agentId;
    const agent = bucket.agents.get(id) ?? totals();
    bucket.agents.set(id, agent);
    bucket.tokens.add(row);
    bucket.cost.add(row, book);
    agent.tokens.add(row);
    agent.cost.add(row, book);
  }
  return {
    token: timed
      ? buckets.map(({ at, tokens, agents }) => ({
          at,
          tokens: String(tokens.total),
          partial: tokens.partial,
          byAgent: Object.fromEntries(
            [...agents].map(([id, { tokens }]) => [
              id,
              {
                value: tokens.hasKnownUsage ? String(tokens.total) : null,
                partial: tokens.partial,
              },
            ]),
          ),
        }))
      : [],
    cost: timed
      ? buckets.map(({ at, cost, agents }) => {
          const summary = cost.summary();
          return {
            at,
            estimatedCost: cost.hasUsage ? summary.estimatedCost : "0",
            partial: summary.costPartial,
            byAgent: Object.fromEntries(
              [...agents].map(([id, { cost, tokens }]) => {
                const { estimatedCost, costPartial } = cost.summary();
                return [
                  id,
                  { value: tokens.hasKnownUsage ? estimatedCost : null, partial: costPartial },
                ];
              }),
            ),
          };
        })
      : [],
  };
}

export function groups(data: Filtered, book: PriceBook) {
  const models = new Map<
    string,
    { id: string | null; agentId: string; name: string; tokens: Tokens; cost: Cost }
  >();
  const efforts = new Map<string | null, Tokens>();
  for (const row of data.usage) {
    const agentId = data.rows.get(row.sessionId)!.session.agentId;
    const id = row.modelId;
    const key = id ?? agentId;
    const group = models.get(key) ?? {
      id,
      agentId,
      name: id ? (data.models.get(id)?.name ?? "Unknown") : "Unknown",
      tokens: new Tokens(),
      cost: new Cost(),
    };
    group.tokens.add(row);
    group.cost.add(row, book);
    models.set(key, group);
    const effort = efforts.get(row.effort) ?? new Tokens();
    effort.add(row);
    efforts.set(row.effort, effort);
  }
  type Rank = { id: string | null; name: string; tokens: Tokens; agentId?: string };
  const sort = (a: Rank, b: Rank) =>
    a.tokens.total === b.tokens.total
      ? a.name.localeCompare(b.name) ||
        (a.id ?? a.agentId ?? "").localeCompare(b.id ?? b.agentId ?? "")
      : a.tokens.total > b.tokens.total
        ? -1
        : 1;
  return {
    models: [...models.values()].sort(sort).map(({ tokens, cost, ...identity }) => ({
      ...identity,
      tokens: tokens.breakdown(),
      cost: cost.summary(),
    })),
    efforts: [...efforts]
      .map(([id, tokens]) => ({ id, name: id ?? "Unknown", tokens }))
      .sort(sort)
      .map(({ tokens, ...identity }) => ({ ...identity, tokens: tokens.breakdown() })),
  };
}
