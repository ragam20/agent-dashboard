import { lazy, Suspense, useState, useRef, useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { env } from "@/config/env";
import { paths } from "@/config/paths";
import { getOnboarding, onboardingKey } from "@/features/onboarding/api/get-onboarding";
import { useIngestion } from "@/features/ingestion/hooks/use-ingestion";
import type { Scope, Prices } from "@/types/dashboard";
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
  defaultOptions: {
    queries: { networkMode: "always", retry: false },
    mutations: { networkMode: "always" },
  },
});
const emptyScope: Scope = { sessions: [], turns: [], usage: [], events: [] };
const emptyPrices: Prices = {};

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
  const ingestion = useIngestion();
  const [completedOn, setCompletedOn] = useState<string>();
  const { data, isError, isFetching, refetch, dataUpdatedAt } = useQuery({
    queryKey: onboardingKey,
    queryFn: getOnboarding,
  });
  const initialConfiguration = useRef(true);
  useEffect(() => {
    if (!data || !initialConfiguration.current) return;
    initialConfiguration.current = false;
    if (
      data.completed &&
      data.historyImportPending &&
      data.sources.some((source) => source.enabled)
    )
      ingestion.run();
  }, [data, ingestion]);
  const refresh = () => void refetch();
  if (!data) {
    return isError ? (
      <ErrorPage retry={refresh} />
    ) : (
      <main role="status">Loading agent sources…</main>
    );
  }
  if (location.pathname === paths.onboarding && (!data.completed || completedOn === location.key)) {
    return (
      <Onboarding
        sources={data.sources}
        saved={data.completed}
        ingestion={ingestion}
        onSaved={(configuration) => {
          setCompletedOn(location.key);
          if (configuration.sources.some((source) => source.enabled)) ingestion.run();
        }}
      />
    );
  }
  if (!data.completed) return <Navigate to={paths.onboarding} replace />;
  return (
    <Dashboard
      source={emptyScope}
      prices={emptyPrices}
      configuration={data}
      ingestion={ingestion}
      now={dataUpdatedAt}
      refreshing={isFetching}
      refreshFailed={isError}
      refresh={refresh}
    />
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
