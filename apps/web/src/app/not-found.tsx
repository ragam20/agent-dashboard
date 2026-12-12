import { Link } from "react-router";
import { paths } from "@/config/paths";
import { useDashboard } from "@/hooks/use-dashboard";

export default function NotFound({ session = false }: { session?: boolean }) {
  const { link } = useDashboard();
  return (
    <div className="panel text-center">
      <h1>{session ? "Session unavailable" : "Page not found"}</h1>
      <p className="my-4">
        {session
          ? "This session may be excluded or not imported."
          : "The requested page could not be found."}
      </p>
      <Link className="text-link" to={link(session ? paths.sessions : paths.overview)}>
        {session ? "Browse sessions" : "Go to Overview"}
      </Link>
    </div>
  );
}
