import { stripVTControlCharacters } from "node:util";
import { checkAgentProfile } from "../services/agent-profile.service.ts";
import { agentIds, catalog, groups } from "../types/agent-catalog.ts";
import type { AgentId, AgentProfile } from "../types/agent.dto.ts";

function describe(id: AgentId, profile: AgentProfile) {
  const provider = catalog[id];
  const name = [provider.name, provider.detail].filter(Boolean).join(" ");
  if (profile.status === "not_installed")
    return provider.detail ? name + " not found on PATH." : name + " CLI not found on PATH.";
  if (profile.status === "signed_out") return name + " is signed out. Run " + provider.login;
  if (profile.status !== "connected") return name + " account check failed.";

  const lines = [[name, profile.email, profile.plan, "Connected"].filter(Boolean).join(" · ")];
  for (const { label, remainingPercent, remainingAmount, resetsAt } of profile.limits) {
    if (resetsAt !== null && resetsAt <= Date.now()) {
      lines.push("  " + label + "  Reset time passed. Check again for a new reading.");
      continue;
    }
    const reset = resetsAt ? "  Resets " + new Date(resetsAt).toLocaleString() : "";
    const left =
      remainingPercent === null ? remainingAmount : Number(remainingPercent.toFixed(1)) + "%";
    lines.push(`  ${label}  ${left} left${reset}`);
  }
  if (profile.credits !== null) lines.push("  Credit balance  " + profile.credits);
  if (profile.usage === "unsupported")
    lines.push("  This sign-in method does not provide subscription limits.");
  if (profile.usage === "unavailable")
    lines.push("  Usage unavailable. Try " + provider.usage + ".");
  return lines.map((line) => stripVTControlCharacters(line).replace(/\p{Cc}/gu, " ")).join("\n");
}

export async function showProviders() {
  const profiles = await Promise.all(agentIds.map(checkAgentProfile));
  console.log(
    groups.subscription +
      "\n\n" +
      profiles.map((profile, i) => describe(agentIds[i], profile)).join("\n\n"),
  );
  if (profiles.some((profile) => profile.status === "error")) process.exitCode = 1;
}
