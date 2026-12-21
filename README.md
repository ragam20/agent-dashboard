# Agent Monitor

Use Node.js 26.x and pnpm to run the dashboard from a checkout.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm agent-dashboard
```

Open the local URL printed in the terminal. The dashboard serves the website and API on the first available port starting at `3000`. Press Ctrl+C to stop the server.

Use `agent-dashboard --port 8080` or `PORT=8080 agent-dashboard` to request a fixed port. From a checkout, use `pnpm agent-dashboard --port 8080`. The flag overrides `PORT`. An explicit port must be between 1 and 65535 and startup fails if it is busy. Only one dashboard can use a given data directory at a time.

Run `pnpm agent-dashboard providers` to check active Codex, Claude Code, Grok and Gemini accounts, remaining quotas and reset times directly in the terminal. This command needs no running dashboard or SQLite database. Sign in from the same terminal environment with `codex login`, `claude auth login`, `grok login` or `agy login`. Gemini uses Antigravity CLI. Version 1.5.22 or later supports [quota checks](https://antigravity.google/docs/cli/commands/usage/).

After upgrading, enable Grok or Gemini under **Settings → Agent sources** and save to import their local history. Sign-in is only required for profile and quota checks.

With the CLI installed on your PATH, use `agent-dashboard`, `agent-dashboard providers`, `agent-dashboard --help` or `agent-dashboard --version` from any directory.

## Development

Run `pnpm --dir apps/server dev` and `pnpm --dir apps/web dev` in separate terminals. The API starts looking for a free port at `3000` and Vite starts at `5173`. Open the URL printed by Vite.

Vite reads the running API address from `apps/server/node_modules/.cache/agent-dashboard.json` on each API request. If the API starts later or restarts on a different port, retry the request without restarting Vite. To pin the API target manually, set `AGENT_DASHBOARD_API_TARGET` to a loopback HTTP origin such as `http://127.0.0.1:8080` when starting Vite.
