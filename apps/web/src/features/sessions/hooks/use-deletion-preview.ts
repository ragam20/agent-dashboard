import { useQuery } from "@tanstack/react-query";
import { getDeletionPreview } from "../api/get-deletion-preview";
export function useDeletionPreview(id: string, open: boolean) {
  return useQuery({
    queryKey: ["sessions", "deletion-preview", id],
    queryFn: ({ signal }) => getDeletionPreview(id, signal),
    enabled: open,
    retry: false,
    staleTime: 0,
    refetchOnWindowFocus: false,
    gcTime: 0,
  });
}
