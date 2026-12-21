# Agent Monitor

Use Node.js 26.x and pnpm to run the dashboard from a checkout.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm agent-dashboard
```

Open the local URL printed in the terminal. Press Ctrl+C to stop the server.

Run `pnpm agent-dashboard providers` to check the active Codex and Claude Code accounts, remaining quotas and reset times directly in the terminal. This command needs no running dashboard or SQLite database. Run `codex login` or `claude auth login` in the same environment to sign in.

With the CLI installed on your PATH, use `agent-dashboard`, `agent-dashboard providers`, `agent-dashboard --help` or `agent-dashboard --version` from any directory.
