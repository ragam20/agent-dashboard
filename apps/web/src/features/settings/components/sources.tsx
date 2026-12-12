import { useId, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { AgentBadge } from "@/components/dashboard";
import { Button } from "@/components/ui/button";
import { onboardingKey } from "@/features/onboarding/api/get-onboarding";
import type { AgentSource, OnboardingConfiguration, SourceInput } from "@/types/onboarding";
import type { ApiResponse } from "@/types/response";

const statusLabels = {
  detected: "Detected",
  missing: "Directory missing",
  inaccessible: "Directory inaccessible",
  not_directory: "Path is not a directory",
};

export function Sources({
  sources,
  save,
  submitLabel,
  onSaved,
}: {
  sources: AgentSource[];
  save: (sources: SourceInput[]) => Promise<OnboardingConfiguration>;
  submitLabel: string;
  onSaved?: () => void;
}) {
  const formId = useId();
  const client = useQueryClient();
  const [draft, setDraft] = useState<AgentSource[] | null>(null);
  const mutation = useMutation({
    mutationFn: save,
    onSuccess: async (configuration) => {
      await client.cancelQueries({ queryKey: onboardingKey });
      onSaved?.();
      client.setQueryData(onboardingKey, configuration);
      setDraft(null);
    },
    onError: (error) => {
      if (isAxiosError(error) && error.response?.status === 409) {
        void client.invalidateQueries({ queryKey: onboardingKey });
      }
    },
  });
  const response = isAxiosError<ApiResponse<never>>(mutation.error)
    ? mutation.error.response?.data
    : undefined;
  const errors = response?.success === false ? response.errorInfo : undefined;
  const rows = draft ?? sources;

  function change(agentId: AgentSource["agentId"], fields: Partial<AgentSource>) {
    mutation.reset();
    setDraft(
      rows.map((source) => (source.agentId === agentId ? { ...source, ...fields } : source)),
    );
  }

  return (
    <form
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (mutation.isPending) return;
        mutation.mutate(
          rows.map(({ agentId, discoveryType, enabled, directory }) =>
            discoveryType === "manual"
              ? { agentId, discoveryType, enabled, directory }
              : { agentId, discoveryType, enabled },
          ),
        );
      }}
    >
      {rows.map((source, index) => {
        const saved = sources.find(({ agentId }) => agentId === source.agentId);
        const status = saved?.directory === source.directory ? saved.status : undefined;
        const error = errors?.details.find(
          ({ field }) => field === "sources." + index + ".directory",
        );
        const errorId = formId + "-" + source.agentId;
        return (
          <fieldset
            key={source.agentId}
            disabled={mutation.isPending}
            className="grid min-w-0 gap-3 border-t pt-4"
          >
            <legend className="sr-only">{source.name}</legend>
            <div className="flex flex-wrap items-center gap-2">
              <AgentBadge id={source.agentId} />
              <span
                className={
                  status === "detected" ? "text-xs text-[var(--success)]" : "text-xs muted"
                }
              >
                {status ? statusLabels[status] : "Checked when saved"}
              </span>
              <label className="ml-auto flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={source.enabled}
                  onChange={(event) => change(source.agentId, { enabled: event.target.checked })}
                  aria-label={"Enable " + source.name}
                />
                Enabled
              </label>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="field">
                Discovery
                <select
                  value={source.discoveryType}
                  onChange={(event) =>
                    change(source.agentId, {
                      discoveryType: event.target.value === "manual" ? "manual" : "automatic",
                      directory: source.automaticDirectory,
                    })
                  }
                >
                  <option value="automatic">Automatic</option>
                  <option value="manual">Custom</option>
                </select>
              </label>
              <label className="field min-w-0 flex-1 basis-44">
                Directory
                <input
                  className="mono read-only:bg-muted"
                  value={source.directory}
                  readOnly={source.discoveryType === "automatic"}
                  required
                  pattern=".*\S.*"
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? errorId : undefined}
                  onChange={(event) => change(source.agentId, { directory: event.target.value })}
                />
              </label>
            </div>
            {error && (
              <p id={errorId} className="form-error" role="alert">
                {error.messages.join(" ")}
              </p>
            )}
          </fieldset>
        );
      })}
      {mutation.isError &&
        (!errors?.details.length ||
          errors.details.some(({ field }) => !/^sources\.\d+\.directory$/.test(field))) && (
          <p className="form-error" role="alert">
            {errors?.message ??
              "Could not save sources. Check that Agent Monitor is running and try again."}
          </p>
        )}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {mutation.isSuccess && !onSaved && <p role="status">Sources saved.</p>}
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? "Saving…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
