import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import logo from "@/assets/monitor.svg";
import { env } from "@/config/env";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Sources } from "@/features/settings/components/sources";
import { defaultSources, startDemo, sourceStatus, visibleData, type Demo } from "@/lib/demo";
import { createData } from "@/lib/dummy";

const stages = ["Agent discovery", "Historical import", "Dashboard"];

export default function Onboarding({ onComplete }: { onComplete: (demo: Demo) => void }) {
  const [sources, setSources] = useState(defaultSources);
  const [demo, setDemo] = useState<Demo | null>(null);
  const [stage, setStage] = useState(0);
  useEffect(() => {
    if (stage !== 1) return;
    const timer = window.setTimeout(() => setStage(2), 750);
    return () => window.clearTimeout(timer);
  }, [stage]);
  const summary = demo && visibleData(createData(demo.anchor), demo);
  const failures = sources.filter(
    (source) => source.enabled && sourceStatus(source) !== "Detected",
  ).length;
  return (
    <main className="mx-auto grid min-h-svh max-w-2xl content-center gap-6">
      <title>{env.VITE_APP_NAME + " | Setup"}</title>
      <div className="brand">
        <img alt="" src={logo} width={32} />
        {env.VITE_APP_NAME}
        <span className="demo-badge ml-auto tracking-normal">
          <span />
          Demo data
        </span>
      </div>
      <div className="panel grid gap-6">
        <ol className="grid grid-cols-3 gap-2 text-xs font-medium">
          {stages.map((name, i) => (
            <li
              key={name}
              aria-current={stage === i ? "step" : undefined}
              className={
                i <= stage
                  ? "border-t-2 border-primary pt-2 text-primary"
                  : "border-t-2 pt-2 text-muted-foreground"
              }
            >
              {name}
            </li>
          ))}
        </ol>
        {stage === 0 ? (
          <form
            className="grid gap-5"
            onSubmit={(event) => {
              event.preventDefault();
              setDemo(startDemo(sources));
              setStage(1);
            }}
          >
            <div>
              <h1>Choose your agents</h1>
              <p className="mt-1 muted">
                Explore sample sessions in this browser. Disable both agents to start with an empty
                dashboard.
              </p>
            </div>
            <Sources sources={sources} onChange={setSources} />
            <Button type="submit" className="justify-self-end" size="lg">
              {sources.some((source) => sourceStatus(source) === "Detected")
                ? "Import demo history"
                : "Continue without data"}
              <ArrowRight />
            </Button>
          </form>
        ) : stage === 1 ? (
          <div role="status" className="grid gap-4">
            <h1>Importing demo history…</h1>
            <Progress aria-label="Importing demo history" value={null} />
          </div>
        ) : (
          <div className="grid gap-4">
            <CheckCircle2 size={32} className="text-primary" />
            <h1>Your dashboard is ready</h1>
            <p>
              {summary?.sessions.length} sessions and {summary?.events.length} events imported from
              the demo dataset. {failures} source failures.
            </p>
            <p className="muted">
              You can change sources in Settings. Sample rates for fictional models illustrate
              estimated API costs.
            </p>
            <Button className="justify-self-end" onClick={() => onComplete(demo!)}>
              Open overview
              <ArrowRight />
            </Button>
          </div>
        )}
      </div>
    </main>
  );
}
