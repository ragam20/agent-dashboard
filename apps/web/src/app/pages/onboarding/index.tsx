import { ArrowRight } from "lucide-react";
import { Link } from "react-router";
import logo from "@/assets/monitor.svg";
import { env } from "@/config/env";
import { paths } from "@/config/paths";
import { Button } from "@/components/ui/button";
import { IngestionStatus } from "@/features/ingestion/components/ingestion-status";
import type { Ingestion } from "@/features/ingestion/hooks/use-ingestion";
import { completeOnboarding } from "@/features/onboarding/api/complete-onboarding";
import { Sources } from "@/features/settings/components/sources";
import type { AgentSource, OnboardingConfiguration } from "@/types/onboarding";

const stages = ["Agent discovery", "Historical import", "Setup complete"];

export default function Onboarding({
  sources,
  saved,
  ingestion,
  onSaved,
}: {
  sources: AgentSource[];
  saved: boolean;
  ingestion: Ingestion;
  onSaved: (configuration: OnboardingConfiguration) => void;
}) {
  const stage = !saved ? 0 : ingestion.isPending ? 1 : 2;
  return (
    <main className="mx-auto grid min-h-svh max-w-2xl content-center gap-6 px-4 py-8">
      <title>{env.VITE_APP_NAME + " | Setup"}</title>
      <div className="brand">
        <img alt="" src={logo} width={32} />
        {env.VITE_APP_NAME}
      </div>
      <div className="standalone grid min-w-0 gap-6">
        <ol className="grid grid-cols-3 gap-2 text-xs font-medium">
          {stages.map((label, index) => (
            <li
              key={label}
              aria-current={stage === index ? "step" : undefined}
              className={
                stage >= index ? "border-t-2 border-primary pt-2" : "border-t-2 pt-2 muted"
              }
            >
              {label}
            </li>
          ))}
        </ol>
        {saved ? (
          <>
            <IngestionStatus sources={sources} ingestion={ingestion} onboarding />
            {!ingestion.isPending && (
              <Button
                nativeButton={false}
                className="justify-self-end"
                render={<Link to={paths.overview} replace />}
              >
                Open overview
                <ArrowRight />
              </Button>
            )}
          </>
        ) : (
          <>
            <div>
              <h1>Choose your agents</h1>
              <p className="mt-1 muted">
                Use the detected directories or enter custom paths on this machine. Enable the
                sources you want to import.
              </p>
            </div>
            <Sources onboarding sources={sources} save={completeOnboarding} onSaved={onSaved} />
          </>
        )}
      </div>
    </main>
  );
}
