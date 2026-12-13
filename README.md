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
