import { useMutation } from "@tanstack/react-query";
import { exportCsv } from "../api/export-csv";

export function useExportCsv() {
  return useMutation({
    retry: false,
    mutationFn: async (selection: Parameters<typeof exportCsv>[0]) => {
      const { blob, name } = await exportCsv(selection);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      document.body.append(link);
      try {
        link.click();
      } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    },
  });
}
