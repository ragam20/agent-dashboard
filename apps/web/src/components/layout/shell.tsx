import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useParams } from "react-router";
import {
  Activity,
  CalendarDays,
  ChartNoAxesColumn,
  Menu,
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
import { AgentSelect } from "@/components/agent-select";
import { LoadingScreen } from "@/components/loading-screen";
import { Filters } from "@/components/filters";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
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
  [paths.overview, "Overview", LayoutDashboard],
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
      <Select
        items={presets}
        value={custom ? "custom" : selected}
        onValueChange={(range) => {
          if (range === "custom") {
            setCustom(true);
            return;
          }
          setCustom(false);
          update({ range: range ?? "last7", from: null, to: null });
        }}
      >
        <SelectTrigger aria-label="Date range" className="min-w-0">
          <CalendarDays />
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
            collisionPadding={4}
            className="max-h-[min(90dvh,var(--available-height))] w-auto max-w-[calc(100vw-8px)] gap-2 overflow-auto p-2 max-[334px]:px-0.5"
          >
            <Calendar
              mode="range"
              resetOnSelect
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

function Navigation({ close }: { close?: () => void }) {
  const { link, ingestion, sync } = useDashboard();
  return (
    <>
      <Link className="brand" to={link(paths.overview)} onClick={close}>
        <img src={logo} width="28" height="28" alt="" />
        {env.VITE_APP_NAME}
      </Link>
      <nav aria-label="Main navigation" className="main-nav">
        {pages.map(([path, title, Icon]) => (
          <NavLink
            key={path}
            to={link(path)}
            onClick={close}
            className={({ isActive }) => (isActive ? "nav-item is-active" : "nav-item")}
          >
            <Icon size={18} />
            {title}
          </NavLink>
        ))}
      </nav>
      <Link className="sidebar-footer" to={link(paths.settings)} onClick={close}>
        <span className="sync-symbol">
          <Activity size={16} />
        </span>
        <div>
          <strong>Session history</strong>
          <span aria-live="polite">{ingestion.isPending ? ingestion.status : sync.status}</span>
        </div>
      </Link>
    </>
  );
}

function MobileNavigation() {
  const [open, setOpen] = useState(false);
  return (
    <div className="mobile-bar">
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger render={<Button variant="ghost" size="icon" aria-label="Open navigation" />}>
          <Menu />
        </SheetTrigger>
        <SheetContent side="left" className="mobile-nav">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <Navigation close={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
      <span className="brand">{env.VITE_APP_NAME}</span>
    </div>
  );
}

export function RefreshButton({ providers = false }: { providers?: boolean }) {
  const { refresh, refreshing } = useDashboard();
  const label = providers ? "Refresh providers" : "Refresh Dashboard";
  return (
    <Button
      variant="outline"
      size="icon"
      aria-label={label}
      aria-busy={refreshing}
      title={label}
      onClick={() => void refresh()}
      disabled={refreshing}
      focusableWhenDisabled
    >
      <RefreshCw />
    </Button>
  );
}

function ReportControls({ path }: { path: string }) {
  const { configuration, params, update } = useDashboard();
  const options = configuration.sources.filter((s) => s.enabled || s.hasHistory);
  const selected = params.get("agent") ?? "";
  const agent = options.find((s) => s.agentId === selected)?.agentId ?? "";
  useEffect(() => {
    if (selected && !agent) update({ agent: null }, true);
  }, [selected, agent, update]);
  return (
    <div className="report-controls">
      <AgentSelect
        label="Agent profile"
        sources={options}
        all
        value={agent}
        change={(id) => update({ agent: id || null })}
      />
      {path !== paths.settings && (
        <Dates key={JSON.stringify([params.get("range"), params.get("from"), params.get("to")])} />
      )}
      {(path === paths.overview || path === paths.analytics) && <Filters />}
      <RefreshButton />
    </div>
  );
}

export function Shell() {
  const { pathname } = useLocation();
  const { id } = useParams();
  const { refreshing, refreshFailed, period } = useDashboard();
  const page = pages.find(([path]) => path === pathname || (id && path === paths.sessions));
  const name = page?.[1] ?? "Page not found";
  const providers = pathname === paths.providers;
  useEffect(() => {
    document.title = (id ?? name) + " | " + env.VITE_APP_NAME;
    document.getElementById("main-content")?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [pathname, name, id]);
  const dates = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  return (
    <div className="app-frame">
      <LoadingScreen
        active={refreshing}
        message={providers ? "Refreshing providers…" : "Refreshing dashboard…"}
      />
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <aside className="sidebar">
        <Navigation />
      </aside>
      <MobileNavigation />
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
              {pathname === paths.overview ? (
                <p className="mono">
                  {period ? dates.formatRange(period.start, period.end - 1) : "All time"}
                </p>
              ) : (
                <p>{page[3]}</p>
              )}
            </div>
            <ReportControls path={pathname} />
          </header>
        )}
        <div className="page-content">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
