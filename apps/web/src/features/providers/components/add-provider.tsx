import { useState } from "react";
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
import type { Provider } from "../hooks/use-providers";

const instructions = {
  codex: { command: "codex login", install: "https://developers.openai.com/codex/cli/" },
  "claude-code": { command: "claude auth login", install: "https://code.claude.com/docs/en/setup" },
};

export function AddProvider({ providers }: { providers: Provider[] }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<ProviderId>();
  const [copied, setCopied] = useState<boolean>();
  const [retried, setRetried] = useState(false);
  const available = providers.filter(({ needsSetup }) => needsSetup);
  const provider = providers.find(({ id }) => id === selected);
  const missing = provider?.profile?.status === "not_installed";
  const failed = provider?.profile?.status === "error";

  function reset() {
    setSelected(undefined);
    setCopied(undefined);
    setRetried(false);
  }
  async function checkAgain() {
    if (!provider) return;
    const result = await provider.refresh();
    if (result.isSuccess && result.data.status === "connected") setOpen(false);
    else setRetried(true);
  }
  if (!available.length && !open) return null;
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (value) reset();
        setOpen(value);
      }}
    >
      <DialogTrigger render={<Button />}>
        <Plus />
        Add provider
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-md">
        <DialogTitle className="pr-8">
          {provider ? "Connect " + provider.name : "Add provider"}
        </DialogTitle>
        {!provider ? (
          <>
            <DialogDescription>
              Choose a provider to connect through its CLI on this machine.
            </DialogDescription>
            {available.map(({ id, profile }) => (
              <Button
                key={id}
                variant="outline"
                className="h-auto justify-between py-3"
                onClick={() => setSelected(id)}
              >
                <AgentBadge id={id} />
                <span className="muted flex items-center gap-1 text-xs">
                  {profile?.status === "not_installed" ? "Install CLI" : "Sign in"}
                  <ChevronRight />
                </span>
              </Button>
            ))}
          </>
        ) : (
          <>
            <DialogDescription>
              {missing && (
                <>
                  The CLI was not found.{" "}
                  <a href={instructions[provider.id].install} rel="noreferrer" target="_blank">
                    Install {provider.name}
                    <ArrowUpRight className="inline size-3" />
                  </a>{" "}
                  first.{" "}
                </>
              )}
              Run this command in a terminal on the machine running Agent Monitor. Finish signing
              in, then check again.
            </DialogDescription>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted p-3">
              <code className="mono select-all">{instructions[provider.id].command}</code>
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(instructions[provider.id].command);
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
            {copied === false && <p role="status">Select and copy the command manually.</p>}
            {retried && !provider.checking && (
              <p className="form-error" role="status">
                {failed
                  ? "Could not check the account. Try again."
                  : missing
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
              <Button disabled={provider.checking} onClick={() => void checkAgain()}>
                {provider.checking ? "Checking…" : "Check again"}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
