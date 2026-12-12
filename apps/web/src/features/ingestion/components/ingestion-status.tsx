import { CheckCircle2, CircleAlert, LoaderCircle, TriangleAlert } from "lucide-react";
import { AgentBadge } from "@/components/dashboard";
import { Button } from "@/components/ui/button";
import type { AgentSource } from "@/types/onboarding";
import type { Ingestion } from "../hooks/use-ingestion";
import { IngestionSummary } from "./ingestion-summary";

export function IngestionStatus({
  ingestion,
  sources,
  onboarding = false,
  disabled = false,
}: {
  ingestion: Ingestion;
  sources: AgentSource[];
  onboarding?: boolean;
  disabled?: boolean;
}) {
  const { run, rescan, isPending, result, error, status, diagnostics, failed, warning } = ingestion;
  const enabled = sources.filter((source) => source.enabled);
  const retry = warning || failed || !!error;
  const Icon = failed ? CircleAlert : retry ? TriangleAlert : CheckCircle2;
  const Heading = onboarding ? "h1" : "h3";
  const noSources = enabled.length === 0 || result?.sources === 0;

  if (isPending)
    return (
      <div role="status" className="grid gap-4">
        <Heading className="font-semibold">
          {rescan ? "Rescanning sources" : "Importing session history"}
        </Heading>
        <p className="flex items-center gap-2">
          <LoaderCircle className="motion-safe:animate-spin text-primary" size={18} aria-hidden />
          Reading local session files…
        </p>
        <ul className="grid gap-2">
          {enabled.map((source) => (
            <li key={source.agentId} className="flex items-center justify-between gap-2">
              <AgentBadge id={source.agentId} />
              <span className="muted text-sm">Enabled</span>
            </li>
          ))}
        </ul>
        <p className="muted">Large session histories may take a few minutes to read.</p>
      </div>
    );

  return (
    <div className="grid min-w-0 gap-3">
      <div role="status" className="grid gap-2 empty:hidden">
        {(retry || (result && !noSources)) && (
          <Heading className="flex items-center gap-2 font-semibold">
            <Icon
              aria-hidden
              size={20}
              className={
                failed
                  ? "shrink-0 text-[var(--error)]"
                  : retry
                    ? "shrink-0 text-[var(--warning)]"
                    : "shrink-0 text-[var(--success)]"
              }
            />
            {warning
              ? rescan
                ? "Rescan completed with warnings"
                : "Import completed with warnings"
              : error === "unknown"
                ? rescan
                  ? "Rescan result unknown"
                  : "Import result unknown"
                : status}
          </Heading>
        )}
        {error === "unknown" && (
          <p>We couldn’t confirm the result. Check your connection before retrying.</p>
        )}
        {error === "conflict" && <p>Wait for the current import to finish before trying again.</p>}
        {error === "failed" && (
          <p>
            Agent Monitor couldn’t finish reading your session history. Try again or check your
            sources.
          </p>
        )}
        {failed && result && (
          <p>No files could be checked. Review the diagnostics before retrying.</p>
        )}
        {onboarding && retry && (
          <p>Your source settings have been saved. You can retry now or import from Settings.</p>
        )}
        {noSources && !retry && (
          <>
            {onboarding && <h1>Setup complete</h1>}
            <p>
              Enable a source in {onboarding ? "Settings" : "Agent sources"} to import session
              history.
            </p>
          </>
        )}
        {!noSources && !retry && result?.files === 0 && <p>No session files found.</p>}
      </div>
      <IngestionSummary result={result} diagnostics={diagnostics} />
      {(!onboarding || retry) && (
        <Button
          className="justify-self-end"
          variant={onboarding ? "outline" : "default"}
          disabled={disabled || !enabled.length}
          onClick={() => run(onboarding ? "import" : "rescan")}
        >
          {retry ? "Try again" : "Rescan sources"}
        </Button>
      )}
    </div>
  );
}
