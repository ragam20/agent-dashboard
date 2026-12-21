import { useQueries } from "@tanstack/react-query";
import { useDashboard } from "@/hooks/use-dashboard";
import { checkProfile } from "../api/check-profile";

export function useProviders() {
  const { configuration } = useDashboard();
  const queries = useQueries({
    queries: configuration.sources.map(({ agentId }) => ({
      queryKey: ["providers", agentId],
      queryFn: ({ signal }: { signal: AbortSignal }) => checkProfile(agentId, signal),
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      gcTime: 0,
    })),
  });
  return configuration.sources.map(({ agentId, name }, index) => {
    const query = queries[index];
    const profile = query.isError ? { status: "error" as const } : query.data;
    return {
      id: agentId,
      name,
      profile,
      needsSetup:
        profile?.status === "disconnected" ||
        profile?.status === "signed_out" ||
        profile?.status === "not_installed",
      checking: query.isFetching,
      checkedAt: query.dataUpdatedAt,
      refresh: () => query.refetch({ cancelRefetch: false }),
    };
  });
}

export type Provider = ReturnType<typeof useProviders>[number];
