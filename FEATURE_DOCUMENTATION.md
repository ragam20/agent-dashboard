# Agent Dashboard features

This describes the v0.1.0 candidate code. Agent versions and runtime compatibility with release artifacts have not yet been verified.

## Local agent history

| Agent | Default directory | History used |
| --- | --- | --- |
| Codex CLI | `~/.codex/sessions` | Session headers and turn context, event messages including token counters, response-item metadata and supported turn or agent lifecycle events |
| Claude Code | `~/.claude/projects` | Session, message and request identities across user/assistant records, metadata from text, thinking and tool blocks, terminal assistant usage snapshots, and supported subagent relationships |
| Grok | `~/.grok/sessions` | [Grok Build](https://docs.grok.com/build/overview) session updates in `updates.jsonl`, completed turns, usage per model and optional `summary.json` metadata. Honors `GROK_HOME`. |
| Gemini via Antigravity CLI | `~/.gemini/antigravity-cli/conversations` | Read-only SQLite conversation databases, generation and step metadata. Includes all models used through this CLI. Encrypted legacy files and legacy Gemini CLI logs are skipped. |

Onboarding detects directories and imports history. Settings can save sources and rescan without repeating onboarding. Automatic sync watches enabled sources, reconciles periodically and resumes from stored checkpoints. Refresh Dashboard reads stored data. On existing installations, enable new sources in **Settings → Agent sources**. The **All agents** dropdown groups enabled sources and agents with saved sessions under **Use a subscription**, even if signed out.

The importer opens source files read-only and checks directory boundaries. It stores session IDs, turn and time metadata, project paths, model names, reasoning effort, tool names, relationships, numeric usage and sync diagnostics. Prompt text, responses, commands, tool arguments and results, reasoning text, and raw source records are excluded from normalized records. CSV contains selected metadata. SQLite snapshots include all stored dashboard history and settings. Treat paths, IDs and other metadata in both artifacts as private. Deleting a session from the dashboard excludes its branch in SQLite and leaves source files intact. Reimport attempts to reconstruct available sessions from the currently configured source.

## Tokens and cost

Events and token usage use agent identity and event or request keys for deduplication. Codex cumulative counters become per-event deltas. Claude usage comes from terminal snapshots, with conflicting usage excluded. Grok reports cache reads and writes inside input. Agent Dashboard separates them before summing tokens. Antigravity generations use response IDs to reconcile matching step records, with the generation index as a fallback. A conversation timestamp is used when individual timing is unavailable. Cache read and write remain separate where reported. Reasoning tokens are shown as a subset of output and are counted once. Unknown fields remain distinct from numeric zero.

Estimates use the USD-per-million rates effective at the usage timestamp. For example, 2,000 billable input tokens at $2 per million contribute $0.004. Output and applicable cache components are calculated separately. Partial coverage means some usage components lack data or rates. These are estimates.

## Provider profiles

Open **Providers** to check the active Codex, Claude Code, Grok and Gemini accounts. Agent Dashboard runs the CLIs on the server's PATH when you open this page, refresh it, or choose **Check again**. The CLIs may contact their providers. There is no background quota polling. Agent Dashboard keeps profile data in memory and excludes it from SQLite backups and CSV exports.

If a provider is missing, choose **Add provider**. Run `codex login`, `claude auth login`, `grok login` or `agy login` in a terminal under the same user and CLI environment as Agent Dashboard, then choose **Check again**. The profile follows the active CLI account even when you import history from a different directory. Local history remains accessible without signing in.

The meters show the percentage remaining in each provider-reported window. A reset time that has passed needs a refresh for a new reading. Some sign-in methods have no subscription limits. Claude Code's experimental `get_usage` request may be unavailable in some versions. Grok uses the [ACP billing extension](https://github.com/xai-org/grok-build/blob/main/crates/codegen/xai-grok-shell/src/extensions/billing.rs) when available. Gemini uses `agy login --status` and [`agy usage --json`](https://antigravity.google/docs/cli/commands/usage/) on Antigravity CLI 1.5.22 or newer. Quotas can be percentages or remaining counts. Missing windows and disabled buckets are omitted. Check `/usage` in Claude Code, Grok or Antigravity CLI, or `/status` in Codex.

## Dashboard and local operations

Overview, Sessions, Analytics, Projects, Models and Settings read local API data. Sessions supports history and activity drilldown. Models manages historical pricing. The export dialog can download session summaries, token usage, estimated costs, activity metadata, or model pricing. Settings creates full SQLite backups to local storage.

The production dashboard uses bundled assets and a loopback origin. Browser mutations require the matching origin and application header. This protection does not authenticate local processes running with the same user permissions.
