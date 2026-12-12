import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { env } from "@/config/env";
import { paths } from "@/config/paths";
import { readDemo, saveDemo, visibleData, type Demo } from "@/lib/demo";
import { createData } from "@/lib/dummy";
import { DashboardContext, useDashboardState, type WorkspaceState } from "@/hooks/use-dashboard";
import { Shell } from "@/components/layout/shell";
import Onboarding from "./pages/onboarding";
import NotFound from "./not-found";
import ErrorPage from "./error";

const Overview = lazy(() => import("./pages/dashboard/overview"));
const Sessions = lazy(() => import("./pages/dashboard/sessions"));
const SessionDetail = lazy(() => import("./pages/dashboard/sessions/detail"));
const Analytics = lazy(() => import("./pages/dashboard/analytics"));
const Projects = lazy(() => import("./pages/dashboard/projects"));
const Models = lazy(() => import("./pages/dashboard/models"));
const Settings = lazy(() => import("./pages/dashboard/settings"));

const client = new QueryClient({
  defaultOptions: { queries: { networkMode: "always", retry: false } },
});
const storeKey = ["demo"];

function Dashboard(props: WorkspaceState) {
  const state = useDashboardState(props);
  const location = useLocation();
  return (
    <DashboardContext.Provider value={state}>
      <Suspense fallback={<main role="status">Loading dashboard…</main>}>
        <Routes>
          <Route path="/" element={<Navigate replace to={paths.overview + location.search} />} />
          <Route path={paths.onboarding} element={<Navigate replace to={paths.overview} />} />
          <Route element={<Shell />}>
            <Route path={paths.overview} element={<Overview />} />
            <Route path={paths.sessions} element={<Sessions />} />
            <Route path={paths.detail} element={<SessionDetail />} />
            <Route path={paths.analytics} element={<Analytics />} />
            <Route path={paths.projects} element={<Projects />} />
            <Route path={paths.models} element={<Models />} />
            <Route path={paths.settings} element={<Settings />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </Suspense>
    </DashboardContext.Provider>
  );
}

function Workspace() {
  const location = useLocation();
  const [notice, setNotice] = useState("");
  const { data, isError, refetch, dataUpdatedAt } = useQuery({
    queryKey: storeKey,
    queryFn: readDemo,
  });
  const anchor = data?.anchor;
  const all = useMemo(() => (anchor ? createData(anchor) : null), [anchor]);
  const source = useMemo(() => (data && all ? visibleData(all, data) : null), [all, data]);
  useEffect(() => {
    void refetch();
  }, [location.key, refetch]);
  useEffect(() => {
    const onFocus = () => void refetch();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refetch]);
  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 4500);
    return () => window.clearTimeout(timeout);
  }, [notice]);
  function save(next: Demo, message: string) {
    try {
      saveDemo(next);
      client.setQueryData(storeKey, next);
      setNotice(message);
      return true;
    } catch {
      setNotice("Could not save changes. Check browser storage and try again.");
      return false;
    }
  }
  function refresh() {
    void client
      .invalidateQueries({ queryKey: storeKey })
      .then(() => setNotice("Demo data refreshed."));
  }
  if (isError) return <ErrorPage retry={() => void refetch()} />;
  if (data === undefined) return <main role="status">Loading demo data…</main>;
  const onboarding = location.pathname === paths.onboarding;
  return (
    <>
      {notice && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-[60] flex max-w-[90vw] items-center gap-4 rounded-lg border bg-card px-4 py-3 shadow-md"
        >
          {notice}
          <button aria-label="Dismiss" onClick={() => setNotice("")}>
            <X size={16} />
          </button>
        </div>
      )}
      {data && source ? (
        <Dashboard source={source} data={data} now={dataUpdatedAt} save={save} refresh={refresh} />
      ) : onboarding ? (
        <Onboarding onComplete={(demo) => save(demo, "")} />
      ) : (
        <Navigate to={paths.onboarding} replace />
      )}
    </>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={client}>
      <BrowserRouter basename={env.VITE_BASE_PATH}>
        <Workspace />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
