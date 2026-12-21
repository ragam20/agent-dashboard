# Agent Dashboard

Agent Dashboard imports local session history from Codex, Claude Code, Grok, and Gemini via Antigravity CLI. It tracks token usage and estimated costs and shows provider quotas when available.

## Features

**Overview** shows estimated costs, token trends, and recent sessions. Filter by agent and date, or expand **Additional metrics** to see running sessions, cache savings, and top projects.

![Overview showing estimated cost, total tokens, daily usage by agent, and recent sessions](docs/screenshots/overview.png)

Expand a feature to see its screenshot. All screenshots use sample data.

<details>
<summary><strong>Providers</strong> — Check active CLI accounts, remaining quotas, and reset times when available.</summary>

![Provider profiles with examples of session and weekly limits](docs/screenshots/providers.png)

</details>

<details>
<summary><strong>Sessions</strong> — Search and filter sessions, then inspect turns, model changes, tool calls, and child sessions.</summary>

![Session list with filters, status, turns, tokens, and estimated cost](docs/screenshots/sessions.png)

</details>

<details>
<summary><strong>Analytics</strong> — Compare token usage, cache savings, estimated API costs, and activity across agents.</summary>

![Token usage trends and breakdown by input, output, cache reads, and cache writes](docs/screenshots/analytics-token.png)

</details>

<details>
<summary><strong>Projects</strong> — Compare usage by working directory and open a project’s sessions.</summary>

![Projects with contributing agents, session counts, tokens, estimated costs, and last activity](docs/screenshots/projects.png)

</details>

<details>
<summary><strong>Models and pricing</strong> — Compare models and set rates per million tokens for historical cost estimates.</summary>

![Model usage, estimated costs, pricing coverage, and pricing controls](docs/screenshots/models.png)

</details>

<details>
<summary><strong>Settings</strong> — Manage automatic sync, rescan local history, and reimport excluded sessions.</summary>

You can also export filtered records to CSV, back up SQLite, disconnect providers, or reset the dashboard.

![Agent sources, sync status, import counts, and manual rescan controls](docs/screenshots/settings.png)

</details>

<details>
<summary><strong>CLI</strong> — Run <code>agent-dashboard providers</code> to check accounts and quotas without starting the dashboard.</summary>

![Terminal output listing four providers, remaining allowances, and reset times](docs/screenshots/cli-providers.png)

</details>

[Browse all screenshots](docs/screenshots/) · [Read the feature documentation](FEATURE_DOCUMENTATION.md)

## How to install on Linux

Install Git, Node.js **26.x**, and pnpm **12.29.0**. Check the versions in your terminal with `git --version`, `node --version`, and `pnpm --version`.

### Build from source

Choose a directory where you want to keep the project. Clone the default `main` branch and build the dashboard.

```sh
git clone https://github.com/ragam20/agent-dashboard.git
cd agent-dashboard
pnpm install --frozen-lockfile
pnpm build
pnpm agent-dashboard --version
```

Agent Dashboard creates its SQLite database on first launch. You can use the defaults without creating an `.env` file.

### Make the CLI available from any directory (optional)

From the repository root, create a symbolic link for your user account. Keep the repository in place because the link points to its CLI script.

```sh
mkdir -p "$HOME/.local/bin"
ln -sT "$PWD/scripts/release/agent-dashboard.cjs" "$HOME/.local/bin/agent-dashboard"
```

If `~/.local/bin` is missing from your `PATH`, run this line in your terminal. Add it to `~/.bashrc` for Bash or `~/.zshrc` for Zsh to keep it across sessions.

```sh
export PATH="$HOME/.local/bin:$PATH"
```

Check that `command -v` prints the path to the link you created, then verify the CLI version and help text.

```sh
command -v agent-dashboard
agent-dashboard --version
agent-dashboard --help
```

## How to run

Choose the command that matches your installation.

| Task                      | From the repository root           | With the CLI on your PATH     |
| ------------------------- | ---------------------------------- | ----------------------------- |
| Start the dashboard       | `pnpm agent-dashboard`             | `agent-dashboard`             |
| Use a fixed port          | `pnpm agent-dashboard --port 8080` | `agent-dashboard --port 8080` |
| Check profiles and quotas | `pnpm agent-dashboard providers`   | `agent-dashboard providers`   |
| Update from source        | `pnpm agent-dashboard update`      | `agent-dashboard update`      |
| Remove the CLI link       | `pnpm agent-dashboard uninstall`   | `agent-dashboard uninstall`   |

Open the local URL printed in the terminal. The website and API share the first available port starting at `3000`. Keep the terminal open while using the dashboard. Press **Ctrl+C** to stop it.

You can also set a fixed port with `PORT=8080 agent-dashboard`. The `--port` flag takes precedence over `PORT`. An explicit port must be between 1 and 65535. If it is busy, startup stops with an error. Only one dashboard can use a given data directory at a time.

### Import your first sessions

1. On **Choose your agents**, review the detected directories or enter custom paths.
2. Enable the sources you want to track and select **Save and import**.
3. When the import finishes, select **Open overview**.

To skip the initial import, turn off all sources and select **Save and continue**. To add sources later, including Grok or Gemini after an upgrade, enable them under **Settings → Agent sources** and select **Save settings**. You can browse local history while signed out.

### Check provider profiles and quotas

Install the CLI for each provider you use and sign in as the same Linux user who runs Agent Dashboard. Each CLI must be on the dashboard's `PATH`.

| Provider                   | Login command       |
| -------------------------- | ------------------- |
| Codex                      | `codex login`       |
| Claude Code                | `claude auth login` |
| Grok                       | `grok login`        |
| Gemini via Antigravity CLI | `agy login`         |

Open **Providers** to see your active accounts. If an account is missing, select **Add provider**, choose the provider, sign in from a terminal, then select **Check again**. Gemini [quota checks](https://antigravity.google/docs/cli/commands/usage/) require Antigravity CLI 1.5.22 or later.

The `providers` command shows account details, remaining quotas, and reset times directly in the terminal. It works without starting the dashboard or opening SQLite.

### Development

Run each command in a separate terminal from the repository root.

```sh
# Terminal 1
pnpm --dir apps/server dev
```

```sh
# Terminal 2
pnpm --dir apps/web dev
```

Open the URL printed by Vite. The API and Vite each use the first available port starting at `3000` and `5173`, respectively. Press **Ctrl+C** in each terminal to stop both processes.

Vite reads the API address from `apps/server/node_modules/.cache/agent-dashboard.json` on each API request. If the API starts later or restarts on a different port, retry the request without restarting Vite. To pin the target, set `AGENT_DASHBOARD_API_TARGET` to a loopback HTTP origin such as `http://127.0.0.1:8080` when starting Vite.

## How to update

Stop Agent Dashboard with **Ctrl+C**. For development, stop both servers. With the CLI on your `PATH`, run this from any directory in an interactive terminal.

```sh
agent-dashboard update
```

Without the CLI link, run `pnpm agent-dashboard update` from the repository root. If you set `AGENT_DASHBOARD_DATA_DIR` or `XDG_DATA_HOME`, use the same settings so the updater can detect a running dashboard.

Updates require a clean `main` branch. The updater compares Git commits with `origin/main`, even when the version number hasn't changed. It stops if you have local changes, untracked files, or commits that aren't on `origin/main`.

Review the commit summary at `Continue? [y/N]`. Type `y` or `Y` and press **Enter** to install the displayed update. Press **Enter** on its own or **Ctrl+C** to cancel.

The updater fast-forwards the checkout, installs dependencies, and rebuilds both apps. Start the dashboard again with your usual command. Your CLI link, history, settings, and backups stay in place.

### Update an older installation

If `agent-dashboard --help` doesn't list `update`, stop the dashboard and run these commands from a clean checkout on `main`. Stop if any command fails.

```sh
git pull --ff-only origin main
pnpm install --frozen-lockfile
pnpm build
```

If the source updated but installation or build failed, fix the reported problem and rerun the last two commands from the repository root before starting the dashboard.

## How to uninstall

### Keep your data (default)

Stop Agent Dashboard with **Ctrl+C**. If you created the optional CLI link, run the following command in an interactive terminal **before deleting the repository**.

```sh
agent-dashboard uninstall
```

If the CLI is missing from your `PATH`, run `pnpm agent-dashboard uninstall` from the repository root instead.

Review the displayed path. At `Continue? [y/N]`, type `y` or `Y` and press **Enter** to confirm. Press **Enter** on its own or **Ctrl+C** to cancel. The command removes only the `~/.local/bin/agent-dashboard` symlink after checking that it points to this checkout's CLI script.

Your source code, dashboard history, settings, backups, and provider sign-ins stay in place. If you skipped the optional CLI link, there's no command to run. In either case, you can save any local changes and delete the cloned `agent-dashboard` folder when you no longer need it.

### Permanently remove dashboard data (optional)

> [!WARNING]
> Deleting a data directory also deletes every backup inside it. Before uninstalling, use **Settings → SQLite backup → Create backup** if you need a fresh copy. Copy any backups you want to keep to a separate location outside the repository and data directories.

| Mode        | Default Linux data directory          |
| ----------- | ------------------------------------- |
| Dashboard   | `~/.local/share/agent-dashboard/`     |
| Development | `~/.local/share/agent-dashboard-dev/` |

If you set `XDG_DATA_HOME`, it replaces `~/.local/share`. If you set `AGENT_DASHBOARD_DATA_DIR`, that absolute path is the entire data directory and takes precedence over both defaults.

With the dashboard stopped, open the relevant directory in your file manager. Confirm it contains `dashboard.sqlite` and the `backups/` folder. Delete the directory only if it belongs exclusively to Agent Dashboard. In a shared custom directory, remove only `dashboard.sqlite`, `dashboard.sqlite-wal` and `dashboard.sqlite-shm` if present, and the Agent Dashboard backups you intend to discard.

To start over while keeping the app and existing backups, use **Settings → Danger zone → Factory reset**. This clears imported data and settings and returns you to setup. Your original agent session files and provider sign-ins remain separate from the dashboard database.
