import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { reimportSession } from "../api/reimport-session";
import { refreshHistory } from "@/features/sessions/hooks/history";
export function useReimportSession() {
  const client = useQueryClient();
  const mutation = useMutation({
    mutationKey: ["sessions", "reimport"],
    mutationFn: reimportSession,
    retry: false,
    onSuccess: (result) => {
      toast.add({
        type: "success",
        title:
          result.status === "partial"
            ? "Session partially reimported"
            : "Session history reconciled",
      });
    },
    onSettled: () => refreshHistory(client),
  });
  const { mutate } = mutation;
  return {
    ...mutation,
    mutate: (...args: Parameters<typeof mutate>) => {
      if (!client.isMutating({ mutationKey: ["sessions"] })) mutate(...args);
    },
  };
}
export type Reimport = ReturnType<typeof useReimportSession>;
