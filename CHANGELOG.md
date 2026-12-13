# Changelog

## 0.1.0 — release candidate

- Import read-only Codex and Claude Code JSONL history into a local SQLite database with checkpoints, deduplication, sync diagnostics, and manual rescans.
- Analyze sessions, tokens, and estimated costs. Manage historical model prices, session exclusions, and reimports.
- Export five filtered CSV datasets and create SQLite snapshots from Settings.
- Serve the dashboard and protected API on the same loopback origin with bundled web assets.
- Prepare an npm CLI for Node.js 26.x and a Node SEA candidate for Linux x86-64 with glibc. Ubuntu 24.04 is the acceptance target. Distribution verification is pending.
