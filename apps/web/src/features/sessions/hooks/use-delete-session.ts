import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast";
import { deleteSession } from "../api/delete-session";
import { errorCode, refreshHistory } from "./history";
export function useDeleteSession() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: ["sessions", "delete"],
    mutationFn: deleteSession,
    retry: false,
    onSuccess: ({ deletedSessions: n }) => {
      toast.add({
        type: "success",
        title: n + " session" + (n === 1 ? "" : "s") + " deleted",
        description: "You can reimport available sessions from Settings.",
      });
    },
    onSettled: (_data, error, { id }) => {
      if (error && errorCode(error) === "NETWORK") return refreshHistory(client);
      if (!error || errorCode(error) === "SESSION_NOT_FOUND") void refreshHistory(client, id);
    },
  });
}
