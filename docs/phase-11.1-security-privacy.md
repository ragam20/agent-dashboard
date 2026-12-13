# Phase 11.1 — Security and privacy

## HTTP API inventory

Paths below are relative to `/api`. GET routes also support HEAD. Entries marked Empty use strict empty Zod objects. An absent body is accepted where a route has an Empty body contract. IDs for named agents use the Codex and Claude Code enum. Internal session, turn, model, and pricing-version IDs use UUID validation.

| Method and path                         | Params                  | Query            | Body                | Operation                                                     |
| --------------------------------------- | ----------------------- | ---------------- | ------------------- | ------------------------------------------------------------- |
| GET /health                             | —                       | Empty            | Empty               | Check the local database connection                           |
| GET /agents                             | —                       | Empty            | Empty               | List agents                                                   |
| GET /agents/:id                         | `agentParamsSchema`     | Empty            | Empty               | Read an agent                                                 |
| GET /onboarding                         | —                       | Empty            | Empty               | Read configuration and check source directories               |
| POST /onboarding                        | —                       | Empty            | `saveSourcesSchema` | Save sources and complete onboarding                          |
| PUT /agent-sources                      | —                       | Empty            | `saveSourcesSchema` | Save source settings                                          |
| POST /ingestion                         | —                       | Empty            | Empty               | Run initial import                                            |
| GET /sync/status                        | —                       | Empty            | Empty               | Read saved diagnostics and sync state                         |
| POST /sync/rescan                       | —                       | Empty            | Empty               | Scan enabled sources                                          |
| GET /dashboard/filters                  | —                       | `profile`        | Empty               | Read available filters                                        |
| GET /dashboard/overview                 | —                       | `dashboardQuery` | Empty               | Read overview                                                 |
| GET /dashboard/analytics                | —                       | `dashboardQuery` | Empty               | Read analytics                                                |
| GET /dashboard/projects                 | —                       | `projectQuery`   | Empty               | List projects                                                 |
| GET /sessions                           | —                       | `sessionQuery`   | Empty               | List matching sessions                                        |
| GET /sessions/excluded                  | —                       | `excludedQuery`  | Empty               | List excluded sessions                                        |
| GET /sessions/:id                       | Session UUID            | Empty            | Empty               | Read session detail                                           |
| GET /sessions/:id/deletion-preview      | Session UUID            | Empty            | Empty               | Preview branch changes and issue a revision                   |
| DELETE /sessions/:id                    | Session UUID            | Empty            | `deletion`          | Exclude the session branch in SQLite                          |
| POST /sessions/reimport                 | —                       | Empty            | `reimportBody`      | Replay metadata for the requested session                     |
| GET /sessions/:id/timeline              | Session UUID            | `timelineQuery`  | Empty               | Read session timeline                                         |
| GET /sessions/:id/turns                 | Session UUID            | `turnsQuery`     | Empty               | Read session turns                                            |
| GET /models                             | —                       | `modelQuery`     | Empty               | List models                                                   |
| GET /models/:modelId/pricing            | Model UUID              | Empty            | Empty               | Read pricing history                                          |
| POST /models/:modelId/pricing           | Model UUID              | Empty            | `pricingBody`       | Add a price version                                           |
| PUT /models/:modelId/pricing/:pricingId | Model and pricing UUIDs | Empty            | `pricingBody`       | Update a price version                                        |
| GET /exports/csv                        | —                       | `exportQuery`    | Empty               | Download filtered metadata. Pagination parameters are ignored |
| POST /backups                           | —                       | Empty            | Empty               | Publish a SQLite snapshot to local backup storage             |

Browser writes require matching Host and Origin, the dashboard request header, and same-origin Fetch Metadata when provided. Invalid input, denied access, oversized bodies, and unsupported media use the JSON error envelope with statuses 400, 403, 413, and 415. API responses use `Cache-Control: no-store`. See [local-client examples](../README.md) and [OWASP CSRF Prevention](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).

## Privacy review scope

- Codex and Claude Code adapters map explicit session, turn, project, event, relation, tool and token metadata. The SQLite writer binds individual columns. Reimport stages those normalized records. Usage conflicts store usage identity keys.
- Checkpoint observations and parser cursors retain the IDs, positions and counters used to resume. New boundaries fingerprint selected metadata, with compatibility for existing checkpoints. Invalid-line checkpoints retain a digest or an oversized-record indicator. Diagnostics contain codes and counts.
- CSV reads stored metadata. Backup snapshots the entire SQLite database, including its existing history and schema metadata. Source files are read through the validated ingestion boundary. Session deletion updates SQLite.
- The browser keeps query data in memory and revokes CSV object URLs. There are no remote runtime asset references in app source. Fonts are bundled, icons are local, and API URLs use the current origin.
- Error responses and operational logs omit raw parser errors, input values and stack traces. Form errors can identify controlled fields. Directory and backup paths are returned by the features that use them. See [OWASP Logging](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html).

On Linux, backups use procfs and an `ln` executable with `-L` and `-T` support to publish the open snapshot inode atomically. Other platforms use guarded path-based publication and verify the published inode before returning it. Source files with multiple hard links are treated as outside the source boundary.

## Release verification

Static verification used the working tree based on `b932f40`, Node.js 26.13.1, and Vite 8.4.2. The production TypeScript build and the web bundles for `/` and `/monitor/` passed. Bundle inspection found local scripts, styles, and fonts. The browser and database acceptance checks below are pending.

Record the commit or build identifier, server mode, outcome and observations for each row. Use an isolated database and synthetic agent directories. Keep markers and raw diagnostic output out of the report.

| Area            | Manual check                                                                                                                                                                        | Result  |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| Binding         | Default IPv4, IPv6, custom port, and startup with an invalid address or port                                                                                                        | Pending |
| Host and Origin | Production and Vite, exact local addresses, invalid or duplicate Host, foreign or null Origin, and origin-free reads                                                                | Pending |
| Mutations       | Every write route, empty POSTs and DELETE with revision. Confirm denied requests have zero database, scan and file effects                                                          | Pending |
| API contracts   | Valid forms and filters, malformed IDs and JSON, extra fields, repeated filters, unsupported media and oversized bodies                                                             | Pending |
| File boundary   | Restart, missing file, off-root symlink, retargeted root, resume and reimport. Check that source bytes and modification time stay unchanged                                         | Pending |
| Storage         | Import both agents with unique synthetic markers in prohibited fields. Repeat after restart, resume and reimport. Inspect SQLite, WAL, snapshot, CSV, API, logs and browser storage | Pending |
| Rendering       | Open labels containing markup, quotes, newlines and special characters                                                                                                              | Pending |
| Offline         | Start from an empty browser cache with external access disabled. Exercise navigation, import, pricing, analytics, export and backup with loopback available                         | Pending |

If prohibited data is found, hold release approval and record the affected version, table and field without copying values. Plan remediation separately for existing databases and snapshots.
