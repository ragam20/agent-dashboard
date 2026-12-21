import { homedir } from "node:os";
import { createInterface } from "node:readline";
import { execa } from "execa";
import { z } from "zod";
import type { AgentId, AgentProfile, ConnectedProfile } from "../types/agent.dto.ts";

const cli = execa({
  cwd: homedir(),
  killSignal: "SIGKILL",
  stderr: "ignore",
  verbose: "none",
  maxBuffer: 1024 * 1024,
  reject: false,
});

function connected(email?: string | null, plan?: string | null): ConnectedProfile {
  return {
    status: "connected",
    email: email ?? null,
    plan: plan ?? null,
    usage: "unavailable",
    limits: [],
    credits: null,
  };
}

function addLimit(profile: ConnectedProfile, label: string, used: number, resetsAt?: number) {
  profile.limits.push({
    label,
    remainingPercent: Math.max(0, 100 - used),
    resetsAt: resetsAt && Number.isFinite(new Date(resetsAt).getTime()) ? resetsAt : null,
  });
  profile.usage = "available";
}

const codexWindow = z
  .object({
    usedPercent: z.number().nonnegative(),
    windowDurationMins: z.int().positive().nullish(),
    resetsAt: z.number().nullish(),
  })
  .nullish()
  .catch(null);

const bucket = z.object({
  limitId: z.string().nullish(),
  limitName: z.string().nullish(),
  planType: z.string().nullish(),
  primary: codexWindow,
  secondary: codexWindow,
  credits: z
    .object({
      unlimited: z.boolean().optional(),
      balance: z.string().nullish(),
    })
    .nullish()
    .catch(null),
});

function windowLabel(minutes?: number | null) {
  if (!minutes) return "Usage limit";
  if (minutes === 300) return "Session (5h)";
  if (minutes === 10080) return "Weekly";
  return minutes % 60 === 0 ? minutes / 60 + "h" : minutes + "m";
}

function readCodexLimits(profile: ConnectedProfile, result: unknown) {
  const { rateLimits, rateLimitsByLimitId } = z
    .object({
      rateLimits: bucket.nullish(),
      rateLimitsByLimitId: z.record(z.string(), bucket).nullish(),
    })
    .parse(result);
  const buckets = new Map<string, z.infer<typeof bucket>>();
  if (rateLimits) buckets.set(rateLimits.limitId ?? "codex", rateLimits);
  for (const [id, item] of Object.entries(rateLimitsByLimitId ?? {})) buckets.set(id, item);
  profile.plan ??= buckets.get("codex")?.planType ?? rateLimits?.planType ?? null;
  const credits = buckets.get("codex")?.credits ?? rateLimits?.credits;
  profile.credits = credits?.unlimited ? "Unlimited" : (credits?.balance ?? null);
  for (const [id, item] of buckets) {
    const scope = id === "codex" ? "" : (item.limitName || id) + " · ";
    for (const window of [item.primary, item.secondary]) {
      if (!window) continue;
      const label = windowLabel(window.windowDurationMins);
      addLimit(profile, scope + label, window.usedPercent, (window.resetsAt ?? 0) * 1000);
    }
  }
}

const codexReply = z.object({
  id: z.int(),
  result: z.unknown().optional(),
  error: z.object({ message: z.string() }).nullish(),
});
const codexAccount = z.object({
  account: z
    .object({
      type: z.string(),
      email: z.string().nullish(),
      planType: z.string().nullish(),
    })
    .nullable(),
});

function needsLogin(message: string) {
  return /\b401\b|unauthorized|sign in again|not logged in|login required/i.test(message);
}

async function codexProfile(signal: AbortSignal): Promise<AgentProfile> {
  const child = cli("codex", ["app-server", "--listen", "stdio://"], { cancelSignal: signal });
  if (!child.pid) {
    const exit = await child;
    return { status: exit.failed && exit.code === "ENOENT" ? "not_installed" : "error" };
  }
  const send = (message: object) => child.stdin.write(JSON.stringify(message) + "\n");
  let profile: ConnectedProfile | undefined;
  try {
    const lines = createInterface({ input: child.stdout, signal });
    send({
      id: 0,
      method: "initialize",
      params: { clientInfo: { name: "agent_monitor", title: "Agent Monitor", version: "0.1.0" } },
    });
    for await (const line of lines) {
      const reply = codexReply.safeParse(JSON.parse(line));
      if (!reply.success) continue;
      const { id, result, error } = reply.data;
      if (error) {
        if (needsLogin(error.message)) return { status: "signed_out" };
        return profile ?? { status: "error" };
      }
      if (id === 0) {
        send({ method: "initialized", params: {} });
        send({ id: 1, method: "account/read", params: { refreshToken: false } });
      } else if (id === 1) {
        const { account } = codexAccount.parse(result);
        if (!account) return { status: "signed_out" };
        profile = connected(account.email, account.planType);
        if (account.type !== "chatgpt") {
          profile.usage = "unsupported";
          return profile;
        }
        send({ id: 2, method: "account/rateLimits/read" });
      } else if (id === 2 && profile) {
        readCodexLimits(profile, result);
        return profile;
      }
    }
    if (!signal.aborted) {
      const exit = await child;
      if (exit.failed && exit.code === "ENOENT") return { status: "not_installed" };
    }
  } catch {
    // A failed usage request doesn't invalidate an already verified account.
  } finally {
    child.stdin.end();
    child.kill("SIGTERM");
  }
  return profile ?? { status: "error" };
}

const claudeWindow = z.object({
  utilization: z.number().nonnegative(),
  resets_at: z.string().nullish(),
});
const optionalWindow = claudeWindow.nullish().catch(null);
const claudeUsage = z.object({
  subscription_type: z.string().nullish(),
  rate_limits_available: z.boolean(),
  rate_limits: z
    .object({
      five_hour: optionalWindow,
      seven_day: optionalWindow,
      seven_day_opus: optionalWindow,
      seven_day_sonnet: optionalWindow,
      model_scoped: z
        .array(claudeWindow.extend({ display_name: z.string() }))
        .nullish()
        .catch(null),
    })
    .nullish(),
});

const claudeReply = z.object({
  type: z.literal("control_response"),
  response: z.object({
    request_id: z.literal("usage"),
    error: z.string().optional(),
    response: claudeUsage.optional(),
  }),
});

async function claudeProfile(signal: AbortSignal): Promise<AgentProfile> {
  const status = await cli("claude", ["auth", "status", "--json"], { cancelSignal: signal });
  if (status.failed && status.code === "ENOENT") return { status: "not_installed" };
  const auth = z
    .object({
      loggedIn: z.boolean(),
      authMethod: z.string().nullish(),
      email: z.string().nullish(),
      subscriptionType: z.string().nullish(),
    })
    .parse(JSON.parse(status.stdout));
  if (!auth.loggedIn) return { status: "signed_out" };
  const profile = connected(auth.email, auth.subscriptionType);
  if (auth.authMethod && auth.authMethod !== "claude.ai" && auth.authMethod !== "oauth_token") {
    profile.usage = "unsupported";
    return profile;
  }

  // Only a control request is sent. Never pass /usage as a prompt to the model.
  const child = cli(
    "claude",
    [
      "-p",
      "--safe-mode",
      "--no-session-persistence",
      "--strict-mcp-config",
      "--input-format",
      "stream-json",
      "--output-format",
      "stream-json",
      "--verbose",
    ],
    { cancelSignal: signal },
  );
  try {
    const lines = createInterface({ input: child.stdout, signal });
    child.stdin.write(
      JSON.stringify({
        type: "control_request",
        request_id: "usage",
        request: { subtype: "get_usage", skip_behaviors: true },
      }) + "\n",
    );
    for await (const line of lines) {
      const reply = claudeReply.safeParse(JSON.parse(line));
      if (!reply.success) continue;
      const { error, response } = reply.data.response;
      if (error && needsLogin(error)) return { status: "signed_out" };
      if (!response) break;
      const { rate_limits_available, rate_limits: limits } = response;
      profile.plan ??= response.subscription_type ?? null;
      if (!rate_limits_available) profile.usage = "unsupported";
      if (!limits) break;
      function add(label: string, window?: z.infer<typeof claudeWindow> | null) {
        if (window)
          addLimit(profile, label, window.utilization, Date.parse(window.resets_at ?? ""));
      }
      add("Session (5h)", limits.five_hour);
      add("Weekly", limits.seven_day);
      add("Opus · Weekly", limits.seven_day_opus);
      add("Sonnet · Weekly", limits.seven_day_sonnet);
      for (const window of limits.model_scoped ?? [])
        add(window.display_name + " · Weekly", window);
      break;
    }
  } catch {
    // Older Claude Code versions may not support get_usage.
  } finally {
    child.stdin.end();
    child.kill("SIGTERM");
  }
  return profile;
}

export async function checkAgentProfile(id: AgentId): Promise<AgentProfile> {
  const signal = AbortSignal.timeout(15_000);
  try {
    return await (id === "codex" ? codexProfile(signal) : claudeProfile(signal));
  } catch {
    return { status: "error" };
  }
}
