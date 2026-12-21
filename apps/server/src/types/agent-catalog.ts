// Shared by the dashboard, the server and the standalone providers command.
export const agentIds = ["codex", "claude-code", "grok", "gemini"] as const;
export type AgentId = (typeof agentIds)[number];

export const groups = { subscription: "Use a subscription" };
export const catalog = {
  codex: {
    name: "Codex",
    group: "subscription",
    detail: "",
    login: "codex login",
    install: "https://developers.openai.com/codex/cli/",
    usage: "/status in Codex",
  },
  "claude-code": {
    name: "Claude Code",
    group: "subscription",
    detail: "",
    login: "claude auth login",
    install: "https://code.claude.com/docs/en/setup",
    usage: "/usage in Claude Code",
  },
  grok: {
    name: "Grok",
    group: "subscription",
    detail: "",
    login: "grok login",
    install: "https://docs.grok.com/build/overview",
    usage: "/usage in Grok",
  },
  gemini: {
    name: "Gemini",
    group: "subscription",
    detail: "via Antigravity CLI",
    login: "agy login",
    install: "https://antigravity.google/docs/install/?tab=cli",
    usage: "/usage in Antigravity CLI",
  },
} as const satisfies Record<
  AgentId,
  {
    name: string;
    group: keyof typeof groups;
    detail: string;
    login: string;
    install: string;
    usage: string;
  }
>;
