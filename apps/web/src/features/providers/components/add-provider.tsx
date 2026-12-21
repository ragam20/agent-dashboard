import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Check, ChevronRight, Copy, Plus } from "lucide-react";
import { AgentBadge } from "@/components/dashboard";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { ProviderId } from "@/types/provider";
import { connectProfile } from "../api/connect-profile";
import type { Provider } from "../hooks/use-providers";
import { catalog, groups } from "@/types/agent";

export function AddProvider({ providers }: { providers: Provider[] }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<ProviderId>();
  const [copied, setCopied] = useState<boolean>();
  const [retried, setRetried] = useState(false);
  const available = providers.filter(({ needsSetup }) => needsSetup);
  const provider = providers.find(({ id }) => id === selected);
  const client = useQueryClient();
  const connect = useMutation({
    mutationFn: connectProfile,
    gcTime: 0,
    onSuccess: async (profile, id) => {
      if (profile.status !== "connected") return;
      const queryKey = ["providers", id];
      await client.cancelQueries({ queryKey });
      client.setQueryData(queryKey, profile);
      setOpen(false);
    },
  });
  const status = connect.data?.status ?? provider?.profile?.status;
  const missing = status === "not_installed";
  const failed = connect.isError || status === "error" || status === "disconnected";

  function reset() {
    connect.reset();
    setSelected(undefined);
    setCopied(undefined);
    setRetried(false);
  }
  if (!available.length && !open) return null;
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (connect.isPending) return;
        if (value) reset();
        setOpen(value);
      }}
    >
      <DialogTrigger render={<Button />}>
        <Plus />
        Add provider
      </DialogTrigger>
      <DialogContent
        className="max-h-[90dvh] overflow-auto sm:max-w-md"
        showCloseButton={!connect.isPending}
      >
        <DialogTitle className="pr-8">
          {provider ? "Connect " + provider.name : "Add provider"}
        </DialogTitle>
        {!provider ? (
          <>
            <DialogDescription>
              Choose a provider to connect through its CLI on this machine.
            </DialogDescription>
            <h3 className="muted text-xs font-medium tracking-wide uppercase">
              {groups.subscription}
            </h3>
            {available.map(({ id, profile }) => (
              <Button
                key={id}
                variant="outline"
                className="h-auto justify-between py-3"
                onClick={() => {
                  setSelected(id);
                  if (profile?.status === "disconnected") connect.mutate(id);
                }}
              >
                <span className="grid gap-1 text-left">
                  <AgentBadge id={id} />
                  {catalog[id].detail && (
                    <span className="muted text-xs whitespace-normal">{catalog[id].detail}</span>
                  )}
                </span>
                <span className="muted flex items-center gap-1 text-xs">
                  {profile?.status === "disconnected"
                    ? "Connect"
                    : profile?.status === "not_installed"
                      ? "Install CLI"
                      : "Sign in"}
                  <ChevronRight />
                </span>
              </Button>
            ))}
          </>
        ) : connect.isPending ? (
          <DialogDescription role="status">Checking the active CLI account…</DialogDescription>
        ) : (
          <>
            <DialogDescription>
              {failed ? (
                "Could not connect to the account. Check the CLI and try again."
              ) : (
                <>
                  {missing && (
                    <>
                      The CLI was not found.{" "}
                      <a href={catalog[provider.id].install} rel="noreferrer" target="_blank">
                        Install {provider.name}
                        <ArrowUpRight className="inline size-3" />
                      </a>{" "}
                      first.{" "}
                    </>
                  )}
                  Run this command in a terminal on the machine running Agent Dashboard. Finish
                  signing in, then check again.
                </>
              )}
            </DialogDescription>
            {!failed && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted p-3">
                <code className="mono select-all">{catalog[provider.id].login}</code>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(catalog[provider.id].login);
                      setCopied(true);
                    } catch {
                      setCopied(false);
                    }
                  }}
                >
                  {copied ? <Check /> : <Copy />}
                  {copied ? "Copied" : "Copy command"}
                </Button>
              </div>
            )}
            {!failed && copied === false && (
              <p role="status">Select and copy the command manually.</p>
            )}
            {retried && !failed && (
              <p className="form-error" role="status">
                {missing
                  ? "CLI still not found. Check your PATH."
                  : "No active sign-in detected yet."}
              </p>
            )}
            <div className="flex flex-wrap justify-between gap-2">
              <Button
                variant="ghost"
                disabled={provider.checking}
                onClick={() => (available.length ? reset() : setOpen(false))}
              >
                {available.length ? "Back" : "Close"}
              </Button>
              <Button
                disabled={provider.checking}
                onClick={() => {
                  setRetried(true);
                  connect.mutate(provider.id);
                }}
              >
                {provider.checking ? "Checking…" : "Check again"}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
