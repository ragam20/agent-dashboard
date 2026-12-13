import axios from "axios";
import type { ApiResponse } from "@/types/response";

export const localRequestRequired =
  "Reopen Agent Monitor at its local dashboard address and try again.";

export function isLocalRequestRequired(error: unknown) {
  if (!axios.isAxiosError<ApiResponse<never>>(error) || error.response?.status !== 403)
    return false;
  const body = error.response.data;
  return body?.success === false && body.errorInfo?.code === "LOCAL_REQUEST_REQUIRED";
}

export const mutationApi = axios.create();
mutationApi.interceptors.request.use((request) => {
  const path = request.url;
  if (
    !path?.startsWith("/api/") ||
    request.baseURL ||
    !["post", "put", "patch", "delete"].includes(request.method ?? "")
  ) {
    throw new Error("Invalid local API mutation");
  }

  const target = new URL(path, window.location.origin);
  if (target.origin !== window.location.origin || !target.pathname.startsWith("/api/")) {
    throw new Error("Invalid local API mutation");
  }
  request.headers.set("X-Agent-Dashboard", "1");
  if (request.data !== undefined) request.headers.setContentType("application/json");
  return request;
});
