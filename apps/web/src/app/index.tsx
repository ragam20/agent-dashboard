import { lazy, Suspense, useState, useRef, useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router";
import { QueryClient, QueryClientProvider, useIsFetching, useQuery } from "@tanstack/react-query";
import { LoadingScreen } from "@/components/loading-screen";
import { env } from "@/config/env";
import { paths } from "@/config/paths";
import { getOnboarding, onboardingKey } from "@/features/onboarding/api/get-onboarding";
import { useIngestion } from "@/features/ingestion/hooks/use-ingestion";
import { syncKey } from "@/features/ingestion/api/get-sync-status";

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
const Providers = lazy(() => import("./pages/dashboard/providers"));
const Settings = lazy(() => import("./pages/dashboard/settings"));

const client = new QueryClient({
  defaultOptions: {
    queries: { networkMode: "always", retry: false },
    mutations: { networkMode: "always", retry: false },
  },
});
function Dashboard({ onReady, ...props }: WorkspaceState & { onReady?: () => void }) {
  const state = useDashboardState(props);
  const location = useLocation();
  const shell = (
    <>
      <Shell />
      {onReady && <InitialQueries onReady={onReady} />}
    </>
  );
  return (
    <DashboardContext.Provider value={state}>
      <Suspense fallback={onReady ? null : <LoadingScreen active />}>
        <Routes>
          <Route path="/" element={<Navigate replace to={paths.overview + location.search} />} />
          <Route path={paths.onboarding} element={<Navigate replace to={paths.overview} />} />
          <Route element={shell}>
            <Route path={paths.overview} element={<Overview />} />
            <Route path={paths.sessions} element={<Sessions />} />
            <Route path={paths.detail} element={<SessionDetail />} />
            <Route path={paths.analytics} element={<Analytics />} />
            <Route path={paths.projects} element={<Projects />} />
            <Route path={paths.models} element={<Models />} />
            <Route path={paths.providers} element={<Providers />} />
            <Route path={paths.settings} element={<Settings />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </Suspense>
    </DashboardContext.Provider>
  );
}

// Wait for the first route to subscribe to its queries before accepting an idle snapshot.
function InitialQueries({ onReady }: { onReady: () => void }) {
  const pending = useIsFetching({
    type: "active",
    predicate: (query) => query.state.status === "pending" && query.queryKey[0] !== syncKey[0],
  });
  useEffect(() => {
    if (pending) return;
    const frame = requestAnimationFrame(onReady);
    return () => cancelAnimationFrame(frame);
  }, [pending, onReady]);
  return null;
}

function Workspace() {
  const location = useLocation();
  const ingestion = useIngestion();
  const [starting, setStarting] = useState(true);
  const [completedOn, setCompletedOn] = useState<string>();
  const { data, isError, error, refetch, dataUpdatedAt } = useQuery({
    queryKey: onboardingKey,
    queryFn: getOnboarding,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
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
  const setup =
    data &&
    location.pathname === paths.onboarding &&
    (!data.completed || completedOn === location.key);
  let page;
  if (!data) {
    page = isError ? <ErrorPage error={error} retry={() => void refetch()} /> : null;
  } else if (setup) {
    page = (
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
  } else if (!data.completed) {
    page = <Navigate to={paths.onboarding} replace />;
  } else {
    page = (
      <Dashboard
        configuration={data}
        ingestion={ingestion}
        now={dataUpdatedAt}
        onReady={starting ? () => setStarting(false) : undefined}
      />
    );
  }
  return (
    <>
      <LoadingScreen active={data ? starting && !setup : !isError} />
      {page}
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
