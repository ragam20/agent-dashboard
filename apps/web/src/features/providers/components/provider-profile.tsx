import { RefreshCw } from "lucide-react";
import { format, formatDistance } from "date-fns";
import { catalog } from "@/types/agent";
import { AgentBadge } from "@/components/dashboard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useDashboard } from "@/hooks/use-dashboard";
import type { Provider } from "../hooks/use-providers";

function countdown(ms: number) {
  const minutes = Math.ceil(ms / 60_000);
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) return Math.floor(hours / 24) + "d " + (hours % 24) + "h";
  return hours ? hours + "h " + (minutes % 60) + "m" : minutes + "m";
}

export function ProviderProfile({ provider, now }: { provider: Provider; now: number }) {
  const { refreshing } = useDashboard();
  const { id, name, profile, checking, checkedAt, refresh } = provider;
  const checkingProfile = checking && !refreshing;
  const connected = profile?.status === "connected";
  return (
    <section
      className="standalone flex flex-col gap-6"
      data-agent={id}
      aria-label={name}
      aria-busy={checking}
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="[&_[data-slot=badge]]:text-base [&_.agent-mark]:size-7">
          <AgentBadge id={id} />
          {catalog[id].detail && <span className="muted block text-xs">{catalog[id].detail}</span>}
        </h2>
        {connected && (
          <Badge className="status-badge bg-accent text-[var(--success)]">
            <span />
            Connected
          </Badge>
        )}
      </header>
      {!profile ? (
        <p role="status" className="muted">
          Checking {name}…
        </p>
      ) : !connected ? (
        <p role="alert">
          Could not check the {name} account. Try refreshing or check the CLI in your terminal.
        </p>
      ) : (
        <>
          {(profile.email || profile.plan) && (
            <div className="-mt-3 flex flex-wrap items-center gap-2">
              {profile.email && <span className="muted break-all">{profile.email}</span>}
              {profile.plan && (
                <Badge variant="secondary" className="capitalize">
                  {profile.plan.replaceAll("_", " ")}
                </Badge>
              )}
            </div>
          )}
          {profile.limits.map(({ label, remainingPercent, remainingAmount, resetsAt }, i) => {
            const expired = resetsAt !== null && resetsAt <= now;
            return (
              <div key={label + i} className="grid gap-2">
                <div className="flex flex-wrap items-center justify-between gap-x-3">
                  <h3 className="wrap-anywhere">{label}</h3>
                  {!expired && (
                    <span className="mono font-semibold">
                      {remainingPercent === null
                        ? remainingAmount
                        : Number(remainingPercent.toFixed(1)) + "%"}{" "}
                      left
                    </span>
                  )}
                </div>
                {expired ? (
                  <p className="muted text-xs">
                    Reset time passed. Refresh to check the new limit.
                  </p>
                ) : (
                  <>
                    {remainingPercent !== null && (
                      <Progress
                        aria-label={label + " remaining"}
                        value={remainingPercent}
                        className="**:data-[slot=progress-track]:h-2"
                      />
                    )}
                    {resetsAt !== null && (
                      <time
                        className="mono muted"
                        dateTime={new Date(resetsAt).toISOString()}
                        title={new Date(resetsAt).toLocaleString()}
                      >
                        Resets in {countdown(resetsAt - now)} · {format(resetsAt, "MMM d, HH:mm")}
                      </time>
                    )}
                  </>
                )}
              </div>
            );
          })}
          {profile.credits !== null && (
            <p className="flex flex-wrap justify-between gap-2">
              Credit balance <span className="mono">{profile.credits}</span>
            </p>
          )}
          {profile.usage !== "available" && (
            <p className="muted text-sm" role="status">
              {profile.usage === "unsupported"
                ? "This sign-in method does not provide subscription limits."
                : "Usage unavailable. Try refreshing or run " + catalog[id].usage + "."}
            </p>
          )}
        </>
      )}
      {profile && (
        <footer className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-3">
          {connected && (
            <time
              className="mono muted"
              dateTime={new Date(checkedAt).toISOString()}
              title={new Date(checkedAt).toLocaleString()}
            >
              Checked{" "}
              {now - checkedAt < 60_000 ? "just now" : formatDistance(checkedAt, now) + " ago"}
            </time>
          )}
          <Button
            variant="outline"
            size="sm"
            aria-label={"Refresh " + name}
            disabled={checking}
            onClick={() => void refresh()}
          >
            <RefreshCw className={checkingProfile ? "motion-safe:animate-spin" : undefined} />
            {checkingProfile ? "Checking…" : "Refresh"}
          </Button>
        </footer>
      )}
    </section>
  );
}
