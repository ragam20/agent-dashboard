import { isLocalRequestRequired } from "@/lib/mutation-api";
import { useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { onboardingKey } from "@/features/onboarding/api/get-onboarding";
import { diagnosticLabels, type IngestionDiagnostic } from "@/types/ingestion";
import { syncKey } from "../api/get-sync-status";
import { runIngestion } from "../api/run-ingestion";

function classifyError(error: Error | null) {
  if (!error) return null;
  if (isLocalRequestRequired(error)) return "local-request";
  if (!isAxiosError(error) || !error.response || error.response.status === 502) return "unknown";
  return error.response.status === 409 ? "conflict" : "failed";
}

export function useIngestion() {
  const client = useQueryClient();
  const running = useRef(false);
  const {
    mutate,
    variables,
    isPending,
    data: result,
    error,
    reset,
  } = useMutation({
    mutationFn: (action: "import" | "rescan") => runIngestion(action),
    retry: false,
    onSettled: async () => {
      try {
        await Promise.all(
          [["dashboard"], ["sessions"], ["models"], syncKey, onboardingKey].map((queryKey) =>
            client.invalidateQueries({ queryKey }),
          ),
        );
      } finally {
        running.current = false;
      }
    },
  });

  function run(action: "import" | "rescan" = "import") {
    if (running.current || isPending) return;
    running.current = true;
    mutate(action);
  }

  const diagnostics = describeDiagnostics(result?.diagnostics ?? {});
  const rescan = variables === "rescan";
  const failure = classifyError(error);
  const failed =
    failure === "failed" || (result?.files === 0 && diagnostics.some((item) => !item.skipped));
  const warning = !failed && diagnostics.length > 0;
  const operation = rescan ? "Rescan" : "Import";
  const status = isPending
    ? rescan
      ? "Rescanning sources…"
      : "Importing history…"
    : failure === "conflict"
      ? "Sync already running"
      : failure === "unknown"
        ? operation + " result unknown"
        : failure === "local-request"
          ? operation + " request denied"
          : failed
            ? operation + " failed"
            : warning
              ? operation + " completed with warnings"
              : result?.sources
                ? operation + " complete"
                : "Manage imports";

  return {
    run,
    rescan,
    isPending,
    result,
    error: failure,
    reset,
    status,
    diagnostics,
    failed,
    warning,
  };
}

export type Ingestion = ReturnType<typeof useIngestion>;

export function describeDiagnostics(counts: Partial<Record<IngestionDiagnostic, number>>) {
  return (Object.keys(diagnosticLabels) as IngestionDiagnostic[])
    .filter((code) => (counts[code] ?? 0) > 0)
    .map((code) => ({
      label: diagnosticLabels[code],
      count: counts[code],
      skipped: ![
        "OUTSIDE_SOURCE",
        "SOURCE_UNAVAILABLE",
        "FILE_UNAVAILABLE",
        "WRITE_FAILED",
        "UNSUPPORTED_AGENT",
        "SOURCE_CHANGED",
      ].includes(code),
    }));
}
