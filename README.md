# Agent Monitor

Use Node.js 26.x and pnpm to run the dashboard from a checkout.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm agent-dashboard
```

Open the local URL printed in the terminal. Press Ctrl+C to stop the server.

Run `pnpm agent-dashboard providers` to check active Codex, Claude Code, Grok and Gemini accounts, remaining quotas and reset times directly in the terminal. This command needs no running dashboard or SQLite database. Sign in from the same terminal environment with `codex login`, `claude auth login`, `grok login` or `agy login`. Gemini uses Antigravity CLI. Version 1.5.22 or later supports [quota checks](https://antigravity.google/docs/cli/commands/usage/).

After upgrading, enable Grok or Gemini under **Settings → Agent sources** and save to import their local history. Sign-in is only required for profile and quota checks.

With the CLI installed on your PATH, use `agent-dashboard`, `agent-dashboard providers`, `agent-dashboard --help` or `agent-dashboard --version` from any directory.
