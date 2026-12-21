import { isLocalRequestRequired, localRequestRequired } from "@/lib/mutation-api";
import { useId, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { catalog } from "@/types/agent";
import { AgentBadge } from "@/components/dashboard";
import { Button } from "@/components/ui/button";
import { syncKey, type SyncSource } from "@/features/ingestion/api/get-sync-status";
import { onboardingKey } from "@/features/onboarding/api/get-onboarding";
import { sourceAccessCodes } from "@/types/ingestion";
import type {
  AgentSource,
  OnboardingConfiguration,
  SourceInput,
  SourceStatus,
} from "@/types/onboarding";
import type { ApiResponse } from "@/types/response";

const statusLabels = {
  detected: "Detected",
  missing: "Directory missing",
  inaccessible: "Directory inaccessible",
  not_directory: "Path is not a directory",
};
const directoryHints = {
  missing: "Restore the directory or choose Custom and enter the correct history path.",
  inaccessible:
    "Check read and directory access permissions for the account running the local server.",
  not_directory: "Choose a folder that contains session history.",
};
const validationStatuses = new Map<string, keyof typeof directoryHints>([
  ["Directory does not exist", "missing"],
  ["Directory cannot be accessed", "inaccessible"],
  ["Path must point to a directory", "not_directory"],
]);

export function Sources({
  sources,
  syncSources,
  checkingDirectories = false,
  directoryCheckFailed = false,
  save,
  onboarding = false,
  disabled = false,
  onDirtyChange,
  onSaved,
}: {
  sources: AgentSource[];
  syncSources?: SyncSource[];
  checkingDirectories?: boolean;
  directoryCheckFailed?: boolean;
  save: (sources: SourceInput[]) => Promise<OnboardingConfiguration>;
  onboarding?: boolean;
  disabled?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
  onSaved: (configuration: OnboardingConfiguration) => void;
}) {
  const formId = useId();
  const client = useQueryClient();
  const [draft, setDraft] = useState<AgentSource[] | null>(null);
  const mutation = useMutation({
    mutationKey: ["save-sources"],
    mutationFn: save,
    onSuccess: async (configuration) => {
      await client.cancelQueries({ queryKey: onboardingKey });
      onSaved(configuration);
      onDirtyChange?.(false);
      client.setQueryData(onboardingKey, configuration);
      setDraft(null);
      await client.resetQueries({ queryKey: syncKey });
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
    const next = rows.map((source) =>
      source.agentId === agentId ? { ...source, ...fields } : source,
    );
    const dirty = next.some((row) => {
      const saved = sources.find((source) => source.agentId === row.agentId);
      return (
        !saved ||
        row.enabled !== saved.enabled ||
        row.discoveryType !== saved.discoveryType ||
        row.directory !== saved.directory
      );
    });
    setDraft(dirty ? next : null);
    onDirtyChange?.(dirty);
  }

  return (
    <form
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (disabled || mutation.isPending) return;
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
        const savedPath =
          saved?.directory === source.directory && saved.discoveryType === source.discoveryType;
        const status = savedPath ? saved?.status : undefined;
        const sync =
          savedPath && saved?.enabled
            ? syncSources?.find(({ agentId }) => agentId === source.agentId)
            : undefined;
        const access = sourceAccessCodes.filter(
          (code) => sync && (sync.lastErrorCode === code || (sync.diagnostics[code] ?? 0) > 0),
        );
        const error = errors?.details.find(
          ({ field }) => field === "sources." + index + ".directory",
        );
        const validationStatus = error?.messages
          .map((message) => validationStatuses.get(message))
          .find(Boolean);
        const issue: SourceStatus | undefined = validationStatus ?? status;
        const hint = issue && issue !== "detected" ? directoryHints[issue] : undefined;
        const fileAccess =
          access.includes("SOURCE_UNAVAILABLE") || access.includes("FILE_UNAVAILABLE");
        const outside = access.includes("OUTSIDE_SOURCE");
        const showAccessHint = fileAccess && (!hint || access.includes("FILE_UNAVAILABLE"));
        const guidance = hint || outside || showAccessHint;
        const errorId = formId + "-" + source.agentId;
        const directoryLabel = !savedPath
          ? "Draft directory · Checked when saved"
          : directoryCheckFailed
            ? "Saved directory · Check unavailable"
            : checkingDirectories && access.length
              ? "Saved directory · Rechecking"
              : outside
                ? "Saved directory · Check location"
                : (onboarding ? "" : "Saved directory · ") + statusLabels[saved.status];
        return (
          <fieldset
            key={source.agentId}
            disabled={disabled || mutation.isPending}
            className="grid min-w-0 gap-3 border-t pt-4"
          >
            <legend className="sr-only">{source.name}</legend>
            <div className="flex flex-wrap items-center gap-2">
              <AgentBadge id={source.agentId} />
              {catalog[source.agentId].detail && (
                <span className="muted text-xs">{catalog[source.agentId].detail}</span>
              )}
              <span
                className={
                  status === "detected" && !directoryCheckFailed && !access.length
                    ? "text-xs text-[var(--success)]"
                    : "text-xs muted"
                }
              >
                {directoryLabel}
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
                  aria-describedby={error || guidance ? errorId : undefined}
                  onChange={(event) => change(source.agentId, { directory: event.target.value })}
                />
              </label>
            </div>
            {(error || guidance) && (
              <div id={errorId} className="grid gap-1 text-sm">
                {error && (
                  <p className="form-error" role="alert">
                    {error.messages.join(" ")}
                  </p>
                )}
                {hint && <p className="muted">{hint}</p>}
                {outside && (
                  <p className="muted">
                    Check the symlink target and save the correct location again.
                  </p>
                )}
                {showAccessHint && (
                  <p className="muted">
                    Check access to subfolders and history files. Rescan after restoring access.
                  </p>
                )}
                {guidance && source.enabled && (
                  <p className="muted">
                    Disable this source if you need to save the other sources before restoring
                    access.
                  </p>
                )}
              </div>
            )}
          </fieldset>
        );
      })}
      {mutation.isError &&
        (!errors?.details.length ||
          errors.details.some(({ field }) => !/^sources\.\d+\.directory$/.test(field))) && (
          <p className="form-error" role="alert">
            {isLocalRequestRequired(mutation.error)
              ? localRequestRequired
              : (errors?.message ??
                "Could not save sources. Check that Agent Dashboard is running and try again.")}
          </p>
        )}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {mutation.isSuccess && !onboarding && <p role="status">Sources saved.</p>}
        <Button type="submit" disabled={disabled || mutation.isPending}>
          {mutation.isPending
            ? "Saving…"
            : !onboarding
              ? "Save settings"
              : rows.some((row) => row.enabled)
                ? "Save and import"
                : "Save and continue"}
        </Button>
      </div>
    </form>
  );
}
