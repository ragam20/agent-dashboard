import { groups } from "@/types/agent";
import { RefreshButton } from "@/components/layout/shell";
import { useEffect, useState } from "react";
import { AddProvider } from "@/features/providers/components/add-provider";
import { ProviderProfile } from "@/features/providers/components/provider-profile";
import { useProviders } from "@/features/providers/hooks/use-providers";

export default function Providers() {
  const providers = useProviders();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const visible = providers.filter(({ needsSetup }) => !needsSetup);
  return (
    <>
      <header className="page-heading mb-0">
        <div>
          <h1>Providers</h1>
          <p>See how much usage you have left on each active CLI account.</p>
        </div>
        <div className="flex items-center gap-2">
          <AddProvider providers={providers} />
          <RefreshButton providers />
        </div>
      </header>
      <h2>{groups.subscription}</h2>
      {visible.length ? (
        <div className={visible.length >= 2 ? "two-columns" : "grid"}>
          {visible.map((provider) => (
            <ProviderProfile key={provider.id} provider={provider} now={now} />
          ))}
        </div>
      ) : (
        <section className="panel">
          <h2>No providers connected</h2>
          <p className="muted mt-1">
            Add a provider to see your plan and usage limits. Your local history stays available.
          </p>
        </section>
      )}
    </>
  );
}
