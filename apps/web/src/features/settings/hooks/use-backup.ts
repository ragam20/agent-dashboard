import { useIsMutating, useMutation, useQueryClient } from "@tanstack/react-query";
import { createBackup } from "../api/create-backup";

export const backupKey = ["create-backup"] as const;

export function useBackup() {
  const client = useQueryClient();
  const mutation = useMutation({ mutationKey: backupKey, mutationFn: createBackup, retry: false });
  const running = useIsMutating({ mutationKey: backupKey }) > 0;
  return {
    ...mutation,
    running,
    create: () => {
      if (!client.isMutating({ mutationKey: backupKey })) mutation.mutate();
    },
  };
}
