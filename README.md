# Agent Monitor

The dashboard binds to `127.0.0.1:3000` by default. It supports a configured IPv4 loopback address or `::1`, and a port from 1 to 65535. Open the URL printed by the server. In development, Vite serves the dashboard at `http://127.0.0.1:5173` and proxies `/api` to the local backend.

Release the backend and web together. Local clients that send POST, PUT, PATCH, or DELETE must send the HTTP `Origin` for the requested Host and `X-Agent-Dashboard: 1`. Send `Content-Type: application/json` when sending a payload. If you send `Sec-Fetch-Site`, its value must be `same-origin`. Read requests may omit Origin.

```sh
dashboard_url=http://127.0.0.1:3000
curl --fail-with-body "$dashboard_url/api/health"
curl --fail-with-body -X POST "$dashboard_url/api/sync/rescan" \
  -H "Origin: $dashboard_url" \
  -H 'X-Agent-Dashboard: 1'
```

For an IPv6 listener, use a URL such as `http://[::1]:3000`. For port 80, omit the port in Origin. `AGENT_DASHBOARD_API_TARGET` sets the Vite proxy destination and accepts HTTP loopback origins such as `http://127.0.0.1:3001` or `http://[::1]:3001`. Vite resolves a target of `localhost` to IPv4 loopback. Use the production server to exercise the built SPA together with its API.

The HTTP policy protects against untrusted browser pages. Processes that already run locally with the same user's permissions can supply these headers. See the [Phase 11.1 API and release checklist](docs/phase-11.1-security-privacy.md).

## Distribution

The v0.1.0 candidate targets Linux x86-64 with glibc, using Ubuntu 24.04 as the reference. Target acceptance is pending.

| Method     | Requirements                                                                                                 | Install and run a verified artifact                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| npm CLI    | Node.js 26.x and npm. Python 3, make, and a C++ compiler may be needed if the SQLite binding has no prebuild | `npm install -g ./<cli-tarball>.tgz`, then `agent-dashboard`                           |
| Standalone | Linux x86-64 glibc and a private, executable runtime cache with adequate disk space                          | `chmod +x agent-dashboard-v0.1.0-linux-x64`, then `./agent-dashboard-v0.1.0-linux-x64` |

Verify both files against the release manifest with `sha256sum -c SHA256SUMS`. After the approved package is published, use `npm install -g <approved-package>@0.1.0` for registry installation. On either distribution, `--help` and `--version` exit without opening SQLite. Open the printed loopback URL while the server runs in the foreground. Press Ctrl+C to stop it. The dashboard works offline after installation.

For an upgrade, stop the running instance, back up from Settings and replace the installed artifact. Startup applies pending migrations before starting sync. For uninstall, use `npm uninstall -g <approved-package>` or remove the executable. Both keep the database and backups. If the port is busy, stop the other listener or select another port. If the data directory is locked, stop the dashboard process using it. If SQLite fails to load, check Node ABI, the system libraries and compiler prerequisites for npm, or cache permissions and mount options for the executable.

### Production configuration

| Variable                   | Effect                                                                   |
| -------------------------- | ------------------------------------------------------------------------ |
| `HOST`, `PORT`             | Loopback bind address and HTTP port, default `127.0.0.1:3000`            |
| `AGENT_DASHBOARD_DATA_DIR` | Absolute directory for the production database and backups               |
| `XDG_DATA_HOME`            | Base path when the data directory is unset. Defaults to `~/.local/share` |
| `CODEX_HOME`               | Codex parent directory. Default source is `~/.codex/sessions`            |
| `CLAUDE_CONFIG_DIR`        | Claude Code parent directory. Default source is `~/.claude/projects`     |
| `XDG_CACHE_HOME`           | Standalone runtime extraction base. Defaults to `~/.cache`               |

The production database is `$XDG_DATA_HOME/agent-dashboard/dashboard.sqlite` by default. Snapshots from Settings are saved in the adjacent `backups/` directory. The snapshot contains the full dashboard database, including records outside current filters, and can contain sensitive metadata. Restore is a manual operation with the dashboard stopped. Preserve the active database and its sidecars before replacing it with a verified snapshot. The standalone runtime cache is separate from the database. Linux backup publication uses procfs and a system `ln` with `-L` and `-T` support.

### History and estimates

See [Agent history and dashboard features](FEATURE_DOCUMENTATION.md) for supported JSONL shapes, what the dashboard stores, and how estimates work.

### Building a candidate

Install the pnpm version in `packageManager` and use `pnpm install --frozen-lockfile`. Run `pnpm build` to compile the web and server. Vite uses `VITE_APP_NAME` at build time. Candidate builds use Agent Monitor and `VITE_BASE_PATH=/` by default. To build for a subdirectory, use the same `VITE_BASE_PATH` when building and preparing the artifact, such as `VITE_BASE_PATH=/monitor/ pnpm release:prepare`. The launcher uses the path embedded in the manifest. `AGENT_DASHBOARD_API_TARGET` is for development only.

On a clean commit and the reference build host, `pnpm pack:cli` prepares the tarball, `pnpm pack:linux` prepares the SEA, and `pnpm release:prepare` builds both from the same source archive and records checksums and build details. The SEA build verifies the pinned official Node archive. The default npm package is a private candidate. Set `AGENT_DASHBOARD_NPM_PACKAGE` only after verifying the intended package name and npm publishing rights. Verify the artifacts in fresh environments with isolated synthetic data before requesting release approval.
