import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Link } from "react-router";
import logo from "@/assets/monitor.svg";
import { env } from "@/config/env";
import { paths } from "@/config/paths";
import { Button } from "@/components/ui/button";
import { completeOnboarding } from "@/features/onboarding/api/complete-onboarding";
import { Sources } from "@/features/settings/components/sources";
import type { AgentSource } from "@/types/onboarding";

export default function Onboarding({
  sources,
  saved,
  onSaved,
}: {
  sources: AgentSource[];
  saved: boolean;
  onSaved: () => void;
}) {
  const enabledCount = sources.filter(({ enabled }) => enabled).length;
  return (
    <main className="mx-auto grid min-h-svh max-w-2xl content-center gap-6 px-4 py-8">
      <title>{env.VITE_APP_NAME + " | Setup"}</title>
      <div className="brand">
        <img alt="" src={logo} width={32} />
        {env.VITE_APP_NAME}
      </div>
      <div className="panel grid gap-6">
        <ol className="grid grid-cols-2 gap-2 text-xs font-medium">
          <li aria-current={saved ? undefined : "step"} className="border-t-2 border-primary pt-2">
            Agent discovery
          </li>
          <li
            aria-current={saved ? "step" : undefined}
            className={saved ? "border-t-2 border-primary pt-2" : "border-t-2 pt-2 muted"}
          >
            Setup complete
          </li>
        </ol>
        {saved ? (
          <div className="grid gap-4">
            <CheckCircle2 size={32} className="text-primary" aria-hidden />
            <div role="status">
              <h1>Your dashboard is ready</h1>
              <p className="mt-1 muted">
                Source settings saved. {enabledCount} {enabledCount === 1 ? "source" : "sources"}{" "}
                enabled.
              </p>
            </div>
            <Button
              nativeButton={false}
              className="justify-self-end"
              render={<Link to={paths.overview} replace />}
            >
              Open overview
              <ArrowRight />
            </Button>
          </div>
        ) : (
          <>
            <div>
              <h1>Choose your agents</h1>
              <p className="mt-1 muted">
                Use the detected directories or enter custom paths on this machine. Enable the
                sources you want to use.
              </p>
            </div>
            <Sources
              sources={sources}
              save={completeOnboarding}
              submitLabel="Save and continue"
              onSaved={onSaved}
            />
          </>
        )}
      </div>
    </main>
  );
}
