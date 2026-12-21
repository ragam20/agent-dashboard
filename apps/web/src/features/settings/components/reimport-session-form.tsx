import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AgentSelect } from "@/components/agent-select";
import { useDashboard } from "@/hooks/use-dashboard";
import { reimportBody } from "@/types/session-management";
import type { Reimport } from "../hooks/use-reimport-session";
import { errorCode } from "@/features/sessions/hooks/history";
export function ReimportSessionForm({
  mutation,
  disabled,
}: {
  mutation: Reimport;
  disabled: boolean;
}) {
  const { configuration } = useDashboard();
  const [agentId, setAgent] = useState<string>(
    configuration.sources.find((s) => s.enabled)?.agentId ?? "codex",
  );
  const [id, setId] = useState("");
  const enabled = configuration.sources.some((s) => s.enabled && s.agentId === agentId);
  const parsed = reimportBody.safeParse({ agentId, externalSessionId: id.trim() });
  const invalid =
    !!id &&
    (!parsed.success ||
      (mutation.isError &&
        errorCode(mutation.error) === "VALIDATION_ERROR" &&
        mutation.variables.externalSessionId === id.trim() &&
        mutation.variables.agentId === agentId));
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (parsed.success && enabled && !disabled && !invalid)
          mutation.mutate(parsed.data, { onSuccess: () => setId("") });
      }}
    >
      <div className="flex flex-wrap items-start gap-4">
        <div className="grid gap-2">
          Agent
          <AgentSelect
            label="Agent to reimport"
            sources={configuration.sources}
            disabled={mutation.isPending}
            value={agentId}
            change={setAgent}
          />
        </div>
        <label className="grid flex-1 min-w-44 gap-2">
          External session ID
          <Input
            value={id}
            disabled={mutation.isPending}
            onChange={(e) => setId(e.target.value)}
            aria-invalid={invalid}
            className="mono"
          />
          {invalid && (
            <span role="alert" className="form-error">
              Enter a valid session ID for this agent.
            </span>
          )}
        </label>
      </div>
      {!enabled && <p>Enable the agent source first.</p>}
      <p className="text-sm muted">
        Available descendants will also be restored. Separately deleted sessions will remain
        excluded.
      </p>
      <Button
        type="submit"
        className="justify-self-end"
        disabled={!parsed.success || invalid || !enabled || disabled}
      >
        Reimport session
      </Button>
    </form>
  );
}
