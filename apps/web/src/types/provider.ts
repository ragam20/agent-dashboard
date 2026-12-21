import { z } from "zod";
import type { AgentSource } from "./onboarding";

export type ProviderId = AgentSource["agentId"];

export const providerProfile = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("connected"),
    email: z.string().nullable(),
    plan: z.string().nullable(),
    usage: z.enum(["available", "unsupported", "unavailable"]),
    limits: z.array(
      z.object({
        label: z.string(),
        remainingPercent: z.number().min(0).max(100).nullable(),
        remainingAmount: z.number().nonnegative().optional(),
        resetsAt: z.number().nullable(),
      }),
    ),
    credits: z.string().nullable(),
  }),
  z.object({ status: z.enum(["disconnected", "signed_out", "not_installed", "error"]) }),
]);

export type ProviderProfile = z.infer<typeof providerProfile>;
