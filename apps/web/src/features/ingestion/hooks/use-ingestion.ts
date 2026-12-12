import { useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { onboardingKey } from "@/features/onboarding/api/get-onboarding";
import { diagnosticLabels, type IngestionDiagnostic } from "@/types/ingestion";
import { runIngestion } from "../api/run-ingestion";

function classifyError(error: Error | null) {
  if (!error) return null;
  if (!isAxiosError(error) || !error.response) return "unknown";
  return error.response.status === 409 ? "conflict" : "failed";
}

export function useIngestion() {
  const client = useQueryClient();
  const running = useRef(false);
  const {
    mutate,
    isPending,
    data: result,
    error,
    reset,
  } = useMutation({
    mutationFn: runIngestion,
    retry: false,
    onSettled: () => {
      running.current = false;
      void client.invalidateQueries({ queryKey: onboardingKey });
    },
  });

  function run() {
    if (running.current || isPending) return;
    running.current = true;
    mutate();
  }

  const diagnostics = (Object.keys(diagnosticLabels) as IngestionDiagnostic[])
    .filter((code) => (result?.diagnostics[code] ?? 0) > 0)
    .map((code) => ({
      label: diagnosticLabels[code],
      count: result?.diagnostics[code],
      skipped: code === "INVALID_LINE" || code === "UNSUPPORTED_RECORD",
    }));
  const failure = classifyError(error);
  const failed =
    failure === "failed" || (result?.files === 0 && diagnostics.some((item) => !item.skipped));
  const warning = !failed && diagnostics.length > 0;
  const status = isPending
    ? "Importing history…"
    : failure === "conflict"
      ? "Import already running"
      : failed || failure
        ? "Import failed"
        : warning
          ? "Import warnings"
          : result?.sources
            ? "Import complete"
            : "Manage imports";

  return { run, isPending, result, error: failure, reset, status, diagnostics, failed, warning };
}

export type Ingestion = ReturnType<typeof useIngestion>;
