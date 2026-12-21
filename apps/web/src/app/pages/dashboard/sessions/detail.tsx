import { RefreshButton } from "@/components/layout/shell";
import { DeleteSessionDialog } from "@/features/sessions/components/delete-session-dialog";
import { Link, useNavigate, useLocation, useParams } from "react-router";
import { ArrowLeft } from "lucide-react";
import { AgentBadge, StatusBadge } from "@/components/dashboard";
import { paths } from "@/config/paths";
import { useDashboard } from "@/hooks/use-dashboard";
import { QueryState } from "@/features/dashboard/components/query-state";
import { useSession } from "@/features/sessions/hooks/use-session";
import { SessionSummary } from "@/features/sessions/components/session-summary";
import { SessionHistory } from "@/features/sessions/components/session-history";

export default function SessionDetail() {
  const navigate = useNavigate();
  const { link } = useDashboard();
  const { id } = useParams();
  const { state } = useLocation();
  const query = useSession(id!);
  const session = query.data;
  const from =
    state?.from === paths.settings
      ? paths.settings
      : state?.from === paths.overview
        ? paths.overview
        : paths.sessions;
  const back = typeof state?.search === "string" ? from + state.search : link(from);
  return (
    <>
      <Link
        className="text-link inline-flex items-center gap-2 justify-self-start"
        to={back}
        state={{ listKey: state?.listKey }}
      >
        <ArrowLeft size={16} />
        Back to{" "}
        {from === paths.settings ? "Settings" : from === paths.overview ? "Overview" : "Sessions"}
      </Link>
      <QueryState query={query} mode="detail" />
      {session && (
        <>
          <header className="detail-heading grid gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <AgentBadge id={session.agentId} />
              <StatusBadge status={session.status} />
              <div className="ml-auto flex gap-2">
                <RefreshButton />
                <DeleteSessionDialog
                  session={session}
                  onDeleted={() =>
                    navigate(back, { replace: true, state: { listKey: state?.listKey } })
                  }
                />
              </div>
            </div>
            <h1>Session details</h1>
            <p className="mono break-all">{session.externalId}</p>
            <p className="muted">All dates for this session</p>
          </header>
          <SessionSummary session={session} />
          <SessionHistory session={session} />
        </>
      )}
    </>
  );
}
