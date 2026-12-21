import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useParams } from "react-router";
import {
  Activity,
  CalendarDays,
  ChartNoAxesColumn,
  ChevronRight,
  Folder,
  Layers,
  LayoutDashboard,
  ContactRound,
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
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { parseISO } from "date-fns";
import type { DateRange } from "react-day-picker";

const pages = [
  [
    paths.overview,
    "Overview",
    LayoutDashboard,
    "Track token usage and activity across your coding agents.",
  ],
  [paths.sessions, "Sessions", SquareTerminal, "Search and inspect your coding agent sessions."],
  [
    paths.analytics,
    "Analytics",
    ChartNoAxesColumn,
    "Explore token usage, cost estimates, and agent activity.",
  ],
  [paths.projects, "Projects", Folder, "See where your coding agents spend their time and tokens."],
  [paths.models, "Models", Layers, "Manage model rates and review estimated API costs."],
  [paths.providers, "Providers", ContactRound],
  [paths.settings, "Settings", Settings, "Manage agent source directories."],
] as const;

function Dates() {
  const { period, params, update } = useDashboard();
  const selected = params.get("range") ?? "last7";
  const [custom, setCustom] = useState(selected === "custom");
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [draftRange, setDraftRange] = useState<DateRange | undefined>(() =>
    period
      ? {
          from: parseISO(dateKey(period.start)),
          to: parseISO(dateKey(period.end - 1)),
        }
      : undefined,
  );
  return (
    <div className="date-controls">
      <div className="date-picker">
        <Select
          items={presets}
          value={custom ? "custom" : selected}
          onValueChange={(range) => {
            if (range === "custom") {
              setCustom(true);
              return;
            }
            setCustom(range === "custom");
            update({ range: range ?? "last7", from: null, to: null });
          }}
        >
          <SelectTrigger aria-label="Date range" className="w-40 min-w-0">
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="start">
            {Object.entries(presets).map(([key, label]) => (
              <SelectItem key={key} value={key}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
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
        <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
          <PopoverTrigger
            render={<Button variant="outline" className="min-w-0 max-w-full" />}
            aria-label="Choose custom date range"
          >
            <CalendarDays />
            <span className="truncate">
              {draftRange?.from
                ? `${dateKey(+draftRange.from)}${draftRange.to ? ` – ${dateKey(+draftRange.to)}` : " – Choose end date"}`
                : "Choose dates"}
            </span>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            className="max-h-[min(90dvh,var(--available-height))] w-auto max-w-[calc(100vw-1rem)] gap-2 overflow-auto p-2"
          >
            <Calendar
              mode="range"
              numberOfMonths={1}
              selected={draftRange}
              onSelect={setDraftRange}
              defaultMonth={draftRange?.from}
            />
            <p className="text-xs text-muted-foreground">Select a start and end date.</p>
            <Button
              className="self-end"
              disabled={!draftRange?.from || !draftRange.to}
              onClick={() => {
                if (!draftRange?.from || !draftRange.to) return;
                update({
                  range: "custom",
                  from: dateKey(+draftRange.from),
                  to: dateKey(+draftRange.to),
                });
                setCalendarOpen(false);
              }}
            >
              Apply
            </Button>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}

export function Shell() {
  const { pathname } = useLocation();
  const { id } = useParams();
  const {
    configuration,
    ingestion,
    sync,
    params,
    link,
    update,
    refresh,
    refreshing,
    refreshFailed,
  } = useDashboard();
  const agentOptions = [
    { value: "all", label: "All agents" },
    ...configuration.sources.map((agent) => ({ value: agent.agentId, label: agent.name })),
  ];
  const page = pages.find(([path]) => path === pathname || (id && path === paths.sessions));
  const name = page?.[1] ?? "Page not found";
  const providers = pathname === paths.providers;
  const refreshTarget = providers ? "providers" : "Dashboard";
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
        <div className="profile-control grid gap-1" hidden={providers}>
          <label htmlFor="profile">Agent profile</label>
          <Select
            items={agentOptions}
            value={params.get("agent") || "all"}
            onValueChange={(agent) => update({ agent: agent === "all" ? null : agent })}
          >
            <SelectTrigger id="profile" aria-label="Agent profile" className="w-full min-w-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="start">
              {agentOptions.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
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
            <span aria-live="polite">{ingestion.isPending ? ingestion.status : sync.status}</span>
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
              aria-label={"Refresh " + refreshTarget}
              aria-busy={refreshing}
              title={
                providers
                  ? "Check CLI accounts and usage limits"
                  : "Reload saved dashboard data and sync status"
              }
              onClick={() => void refresh()}
              disabled={refreshing}
            >
              <RefreshCw className={refreshing ? "motion-safe:animate-spin" : undefined} />
              <span>
                {refreshing ? "Refreshing " + refreshTarget + "…" : "Refresh " + refreshTarget}
              </span>
            </Button>
          </div>
        </header>
        <main id="main-content" tabIndex={-1}>
          {refreshFailed && !providers && (
            <p className="form-error" role="status">
              Could not reload dashboard data or sync status. Try Refresh Dashboard again.
            </p>
          )}
          {page && !id && !providers && (
            <header className="page-heading">
              <div>
                <h1>{pathname === paths.models ? "Models and pricing" : name}</h1>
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
