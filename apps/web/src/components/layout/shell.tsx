import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useParams } from "react-router";
import {
  Activity,
  ChartNoAxesColumn,
  ChevronRight,
  Folder,
  Layers,
  LayoutDashboard,
  RefreshCw,
  Settings,
  SquareTerminal,
} from "lucide-react";
import logo from "@/assets/monitor.svg";
import { env } from "@/config/env";
import { paths } from "@/config/paths";
import { dateKey, presets } from "@/lib/dates";
import { useDashboard } from "@/hooks/use-dashboard";
import { Button } from "@/components/ui/button";

const pages = [
  [
    paths.overview,
    "Overview",
    LayoutDashboard,
    "Track usage, costs, and activity across your coding agents.",
  ],
  [paths.sessions, "Sessions", SquareTerminal, "Search and inspect your coding agent sessions."],
  [
    paths.analytics,
    "Analytics",
    ChartNoAxesColumn,
    "Explore token usage, cost estimates, and agent activity.",
  ],
  [paths.projects, "Projects", Folder, "See where your coding agents spend their time and tokens."],
  [
    paths.models,
    "Models",
    Layers,
    "Review model usage and configure the rates behind your estimates.",
  ],
  [paths.settings, "Settings", Settings, "Manage agent source directories."],
] as const;

function Dates() {
  const { period, params, update } = useDashboard();
  const selected = params.get("range") ?? "last7";
  const [custom, setCustom] = useState(selected === "custom");
  const [error, setError] = useState("");
  return (
    <div className="date-controls">
      <div className="date-picker">
        <select
          aria-label="Date range"
          className="w-40"
          value={custom ? "custom" : selected}
          onChange={(e) => {
            const range = e.target.value;
            setCustom(range === "custom");
            if (range !== "custom") update({ range, from: null, to: null });
          }}
        >
          {Object.entries(presets).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        {!custom && period && (
          <span className="range-caption mono">
            {dateKey(period.start)}
            {dateKey(period.start) !== dateKey(period.end - 1)
              ? " – " + dateKey(period.end - 1)
              : ""}
          </span>
        )}
      </div>
      {custom && (
        <form
          className="custom-range"
          onSubmit={(e) => {
            e.preventDefault();
            const fields = new FormData(e.currentTarget);
            const from = String(fields.get("from")),
              to = String(fields.get("to"));
            if (from > to) {
              setError("Choose an end date on or after the start.");
              return;
            }
            setError("");
            update({ range: "custom", from, to });
          }}
        >
          <label className="field">
            From
            <input
              type="date"
              name="from"
              defaultValue={period ? dateKey(period.start) : ""}
              required
            />
          </label>
          <label className="field">
            Through
            <input
              type="date"
              name="to"
              defaultValue={period ? dateKey(period.end - 1) : ""}
              required
            />
          </label>
          <Button type="submit">Apply</Button>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </form>
      )}
    </div>
  );
}

export function Shell() {
  const { pathname } = useLocation();
  const { id } = useParams();
  const { configuration, ingestion, params, link, update, refresh, refreshing, refreshFailed } =
    useDashboard();
  const page = pages.find(([path]) => path === pathname || (id && path === paths.sessions));
  const name = page?.[1] ?? "Page not found";
  useEffect(() => {
    document.title = (id ?? name) + " | " + env.VITE_APP_NAME;
    document.getElementById("main-content")?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [pathname, name, id]);
  return (
    <div className="app-frame">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <aside className="sidebar">
        <Link className="brand" to={link(paths.overview)}>
          <img src={logo} width="32" height="32" alt="" />
          {env.VITE_APP_NAME}
        </Link>
        <div className="profile-control grid gap-1">
          <label htmlFor="profile">Agent profile</label>
          <select
            id="profile"
            value={params.get("agent") ?? ""}
            onChange={(event) => update({ agent: event.target.value })}
          >
            <option value="">All agents</option>
            {configuration.sources.map((agent) => (
              <option key={agent.agentId} value={agent.agentId}>
                {agent.name}
              </option>
            ))}
          </select>
        </div>
        <nav aria-label="Main navigation" className="main-nav">
          {pages.map(([path, title, Icon]) => (
            <NavLink
              key={path}
              to={link(path)}
              className={({ isActive }) => (isActive ? "nav-item is-active" : "nav-item")}
            >
              <Icon size={18} />
              {title}
            </NavLink>
          ))}
        </nav>
        <Link className="sidebar-footer" to={link(paths.settings)}>
          <span className="sync-symbol">
            <Activity size={16} />
          </span>
          <div>
            <strong>Session history</strong>
            <span aria-live="polite">{ingestion.status}</span>
          </div>
        </Link>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumbs">
            <span>Workspace</span>
            <ChevronRight size={14} />
            {id ? (
              <>
                <Link to={link(paths.sessions)}>Sessions</Link>
                <ChevronRight size={14} />
                <strong>{id.split(":").at(-1)}</strong>
              </>
            ) : (
              <strong>{name}</strong>
            )}
          </div>
          <div className="topbar-actions">
            <Button
              variant="outline"
              aria-label="Refresh source status"
              onClick={refresh}
              disabled={refreshing}
            >
              <RefreshCw />
              <span>Refresh</span>
            </Button>
          </div>
        </header>
        <main id="main-content" tabIndex={-1}>
          {refreshFailed && (
            <p className="form-error" role="status">
              Could not refresh source status. Try again.
            </p>
          )}
          {page && !id && (
            <header className="page-heading">
              <div>
                <h1>{name}</h1>
                <p>{page[3]}</p>
              </div>
              {pathname !== paths.settings && (
                <Dates
                  key={JSON.stringify([params.get("range"), params.get("from"), params.get("to")])}
                />
              )}
            </header>
          )}
          <div className="page-content">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
