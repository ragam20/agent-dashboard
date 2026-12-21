import { useRef, useState } from "react";
import { useIsMutating, useMutation } from "@tanstack/react-query";
import { useHref } from "react-router";
import { Check, Copy, Trash2, Unplug } from "lucide-react";
import { Panel } from "@/components/dashboard";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { paths } from "@/config/paths";
import { requestResetConfirmation } from "../api/request-reset-confirmation";
import { resetDashboard, type ResetRequest } from "../api/reset-dashboard";
import { backupKey } from "../hooks/use-backup";
import { BackupAction } from "./database-backup";

export function DangerZone({ disabled }: { disabled: boolean }) {
  const backingUp = useIsMutating({ mutationKey: backupKey }) > 0;
  return (
    <Panel
      title="Danger zone"
      titleClassName="text-[var(--error)]"
      description="Both resets keep your original session files, CLI sign-ins and existing backups."
    >
      <div className="grid gap-4">
        <ResetAction scope="providers" disabled={disabled || backingUp} />
        <ResetAction scope="factory" disabled={disabled || backingUp} />
      </div>
    </Panel>
  );
}

function ResetAction({ scope, disabled }: { scope: ResetRequest["scope"]; disabled: boolean }) {
  const factory = scope === "factory";
  const label = factory ? "Factory reset" : "Reset providers";
  const Icon = factory ? Trash2 : Unplug;
  const destination = useHref(factory ? paths.onboarding : paths.providers);
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [copied, setCopied] = useState<boolean>();
  const code = useMutation({ mutationFn: requestResetConfirmation, gcTime: 0 });
  const cancel = useRef<HTMLButtonElement>(null);
  const reset = useMutation({
    mutationFn: resetDashboard,
    onError: () => setConfirmation(""),
    // Start with a fresh query cache, including any previous ingestion results.
    onSuccess: () => window.location.replace(destination),
  });

  return (
    <div className="flex flex-col items-start gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="grid gap-1">
        <h3>{factory ? "Start over" : "Disconnect all providers"}</h3>
        <p className="muted text-sm">
          {factory
            ? "Clear the dashboard database and return to setup with all sources turned off."
            : "Remove profiles and quotas from the dashboard. Session history keeps syncing."}
        </p>
      </div>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (reset.isPending) return;
          if (next) {
            setConfirmation("");
            setCopied(undefined);
            reset.reset();
            if (factory) code.mutate();
          }
          setOpen(next);
        }}
      >
        <DialogTrigger
          render={<Button variant={factory ? "destructive" : "outline"} disabled={disabled} />}
        >
          <Icon />
          {label}
        </DialogTrigger>
        <DialogContent
          showCloseButton={false}
          initialFocus={cancel}
          className="gap-3 sm:max-w-md sm:gap-4"
        >
          <DialogTitle>
            {factory ? "Factory reset Agent Monitor?" : "Disconnect all providers?"}
          </DialogTitle>
          <DialogDescription>
            {factory
              ? "This permanently clears imported sessions, usage, exclusions, custom prices and settings. Setup restarts with all sources off."
              : "Codex and Claude Code profiles will stay disconnected until you use Add provider. Your history and sync settings stay in place."}
          </DialogDescription>
          <p>Original session files, CLI sign-ins and existing backups stay on this machine.</p>
          {factory && (
            <>
              <BackupAction disabled={reset.isPending} />
              <div className="grid gap-2">
                <label htmlFor="factory-confirmation">Type or paste this code to confirm</label>
                {code.isError ? (
                  <p className="form-error" role="alert">
                    Could not get a reset code. Reopen Factory reset to try again.
                  </p>
                ) : code.data ? (
                  <div className="flex items-center justify-between gap-2">
                    <strong className="min-w-0 select-all wrap-anywhere font-mono text-base font-bold text-[var(--error)]">
                      {code.data}
                    </strong>
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label={copied ? "Code copied" : "Copy confirmation code"}
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(code.data);
                          setCopied(true);
                        } catch {
                          setCopied(false);
                        }
                      }}
                    >
                      {copied ? <Check /> : <Copy />}
                    </Button>
                  </div>
                ) : (
                  <p role="status">Getting a reset code…</p>
                )}
                {copied === false && <p role="status">Select and copy the code manually.</p>}
                <Input
                  id="factory-confirmation"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                  disabled={!code.data || reset.isPending}
                />
              </div>
            </>
          )}
          {reset.isError && (
            <p className="form-error" role="alert">
              {reset.error.message}
            </p>
          )}
          <DialogFooter>
            <Button
              ref={cancel}
              variant="outline"
              disabled={reset.isPending}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={disabled || reset.isPending || (factory && confirmation !== code.data)}
              onClick={() =>
                reset.mutate(factory ? { scope: "factory", confirmation } : { scope: "providers" })
              }
            >
              {reset.isPending ? "Resetting…" : label}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
