import { useEffect, useRef, useState } from "react";
import { useIsMutating, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { AgentBadge, Facts } from "@/components/dashboard";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { useDashboard } from "@/hooks/use-dashboard";
import { useDeletionPreview } from "../hooks/use-deletion-preview";
import { useDeleteSession } from "../hooks/use-delete-session";
import { errorCode, message, refreshHistory } from "../hooks/history";

export function DeleteSessionDialog({
  session,
  onDeleted,
}: {
  session: { id: string; externalId: string; status: string };
  onDeleted?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const preview = useDeletionPreview(session.id, open);
  const mutation = useDeleteSession();
  const client = useQueryClient();
  const importing = useDashboard().ingestion.isPending;
  const busy = useIsMutating({ mutationKey: ["sessions"] }) > 0 || importing;
  const data = preview.data;
  const missing = open && preview.isError && errorCode(preview.error) === "SESSION_NOT_FOUND";
  useEffect(() => {
    if (!missing) return;
    toast.add({ title: message("SESSION_NOT_FOUND") });
    void refreshHistory(client, session.id).then(() => setOpen(false));
    onDeleted?.();
  }, [missing, client, onDeleted, session.id]);
  function confirm() {
    if (!data || client.isMutating({ mutationKey: ["sessions"] })) return;
    mutation.mutate(
      { id: session.id, revision: data.revision },
      {
        onSuccess: () => {
          setOpen(false);
          onDeleted?.();
        },
        onError: (error) => {
          if (errorCode(error) === "SESSION_NOT_FOUND") {
            setOpen(false);
            onDeleted?.();
            toast.add({ title: message("SESSION_NOT_FOUND") });
          } else void preview.refetch();
        },
      },
    );
  }
  return (
    <>
      <Button
        variant="destructive"
        size={onDeleted ? "default" : "icon-sm"}
        disabled={busy}
        aria-label={"Delete session " + session.externalId}
        onClick={() => {
          mutation.reset();
          setOpen(true);
        }}
      >
        <Trash2 />
        {onDeleted && "Delete session"}
      </Button>
      <Dialog
        open={open && !missing}
        onOpenChange={(value) => {
          if (!mutation.isPending) setOpen(value);
        }}
      >
        <DialogContent
          className="max-h-[90dvh] overflow-auto sm:max-w-md"
          showCloseButton={false}
          initialFocus={cancel}
        >
          <DialogTitle>Delete session?</DialogTitle>
          <DialogDescription>
            This removes the session and all known descendants across all dates and updates usage
            totals.
          </DialogDescription>
          {preview.isFetching ? (
            <p role="status">Checking session branch…</p>
          ) : preview.isError ? (
            <div role="alert">
              Could not load the deletion preview. {message(errorCode(preview.error))}{" "}
              <Button variant="outline" onClick={() => void preview.refetch()}>
                Retry
              </Button>
            </div>
          ) : (
            data && (
              <>
                <Facts
                  items={[
                    ["Agent", <AgentBadge key="agent" id={data.agentId} />],
                    [
                      "Session",
                      <span key="id" className="mono break-all">
                        {data.externalSessionId}
                      </span>,
                    ],
                    ["Project", data.projectName ?? "Unknown"],
                    ["Descendants", data.descendants],
                    ["Total sessions", data.totalSessions],
                  ]}
                />
                {data.parentExternalSessionId && (
                  <p>Parent and sibling sessions will remain available.</p>
                )}
                {session.status === "Running" && (
                  <p className="partial">
                    The agent may keep running. New records will also stay excluded.
                  </p>
                )}
                <p>
                  Automatic sync will keep these sessions excluded. Original history files stay
                  untouched. You can reimport from Settings if those files are still available.
                </p>
              </>
            )
          )}
          {mutation.error && <p role="alert">{message(errorCode(mutation.error))}</p>}
          <DialogFooter>
            <Button
              ref={cancel}
              variant="outline"
              disabled={mutation.isPending}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={
                busy ||
                preview.isFetching ||
                !preview.isSuccess ||
                !data ||
                errorCode(mutation.error) === "RELATION_CONFLICT"
              }
              onClick={confirm}
            >
              {mutation.isPending
                ? "Deleting…"
                : data
                  ? (errorCode(mutation.error) === "DATABASE_BUSY" ? "Retry delete " : "Delete ") +
                    data.totalSessions +
                    " session" +
                    (data.totalSessions === 1 ? "" : "s")
                  : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
