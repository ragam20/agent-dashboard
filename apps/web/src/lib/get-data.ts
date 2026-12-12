import axios from "axios";
import { z } from "zod";
import type { ApiResponse } from "@/types/response";

export async function getData<T>(
  path: string,
  schema: z.ZodType<T>,
  signal: AbortSignal,
  params?: string,
) {
  const { data } = await axios.get<ApiResponse<T>>(path, {
    signal,
    params: new URLSearchParams(params),
  });
  if (!data?.success || !z.iso.datetime({ offset: true }).safeParse(data.timestamp).success)
    throw new Error("Invalid response");
  return schema.parse(data.data);
}
