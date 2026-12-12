import { Link, useLocation } from "react-router";
import { Button } from "@/components/ui/button";
import { Facts } from "@/components/dashboard";
import { paths } from "@/config/paths";
import { useDashboard } from "@/hooks/use-dashboard";
import { describeDiagnostics } from "@/features/ingestion/hooks/use-ingestion";
import { errorCode, message } from "@/features/sessions/hooks/history";
import type { Reimport } from "../hooks/use-reimport-session";
export function ReimportResult({ mutation, disabled }: { mutation: Reimport; disabled: boolean }) {
  const { link, configuration } = useDashboard();
  const location = useLocation();
  const { data, error, variables } = mutation;
  return (
    <div aria-live="polite" className="grid gap-3 break-all empty:hidden mt-4 border-t pt-4">
      {mutation.isPending && <p>Reimporting {variables?.externalSessionId}…</p>}
      {error && (
        <>
          <strong>Session could not be reimported</strong>
          <p>
            {variables?.externalSessionId} · {message(errorCode(error))}
          </p>
          <Button
            className="justify-self-start"
            variant="outline"
            disabled={
              disabled ||
              !configuration.sources.some((s) => s.enabled && s.agentId === variables.agentId)
            }
            onClick={() => mutation.mutate(variables)}
          >
            Try again
          </Button>
        </>
      )}
      {data && (
        <>
          <strong>
            {data.status === "partial"
              ? "Session partially reimported"
              : data.restoredSessions
                ? "Session reimported"
                : "Session history reconciled"}
          </strong>
          <p className="mono">{data.externalSessionId}</p>
          {data.alreadyActiveSessions > 0 && data.restoredSessions === 0 && (
            <p>Existing records were reconciled without duplicating usage.</p>
          )}
          {data.remainingExcluded > 0 && (
            <p>Sessions still excluded will stay out of automatic sync.</p>
          )}
          <Facts
            items={[
              ["Sessions restored", data.restoredSessions],
              ["Descendants restored", data.restoredDescendants],
              ["Already active", data.alreadyActiveSessions],
              ["Missing sources", data.missingSessions],
              ["Blocked descendants", data.blockedDescendants],
              ["Separately excluded", data.independentlyExcluded],
              ["Remaining exclusions", data.remainingExcluded],
            ]}
          />
          {data.unresolved.map((item) => (
            <p key={item.externalSessionId}>
              {item.externalSessionId} · {message(item.reason)}
            </p>
          ))}
          {describeDiagnostics(data.diagnostics).map((d) => (
            <p key={d.label}>
              {d.label} · {d.count}
            </p>
          ))}
          <div className="flex gap-4">
            <Link
              className="text-link"
              state={{ from: paths.settings, search: location.search }}
              to={link(paths.session(data.sessionId))}
            >
              View session
            </Link>
            {data.remainingExcluded > 0 && (
              <a className="text-link" href="#exclusions">
                View exclusions
              </a>
            )}
          </div>
        </>
      )}
    </div>
  );
}
