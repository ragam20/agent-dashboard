import { z } from "zod";
import { agents, createData, samplePrices } from "./dummy";
import { descendants, slice } from "./filters";
import type { Scope } from "@/types/dashboard";

const rate = z
  .string()
  .regex(/^\d+(?:\.\d+)?$/)
  .nullable();
const sourceSchema = z.object({
  id: z.string(),
  directory: z.string().trim().min(1),
  enabled: z.boolean(),
  automatic: z.boolean(),
});
export type Source = z.infer<typeof sourceSchema>;
const demoSchema = z.object({
  anchor: z.number(),
  synced: z.number().nullable(),
  sources: z.array(sourceSchema),
  imported: z.array(z.string()),
  prices: z.record(
    z.string(),
    z.array(
      z.object({ effective: z.number(), input: rate, output: rate, read: rate, write: rate }),
    ),
  ),
  excluded: z.record(z.string(), z.string()),
});
export type Demo = z.infer<typeof demoSchema>;
const storageKey = "agent-monitor:demo:v1";
export const defaultSources = agents.map((agent) => ({
  id: agent.id,
  directory: agent.source,
  enabled: true,
  automatic: true,
}));
export async function readDemo(): Promise<Demo | null> {
  const saved = localStorage.getItem(storageKey);
  return saved ? demoSchema.parse(JSON.parse(saved)) : null;
}
export function saveDemo(data: Demo) {
  localStorage.setItem(storageKey, JSON.stringify(demoSchema.parse(data)));
}
export function sourceStatus(source: Source) {
  if (!source.enabled) return "Disabled";
  if (source.directory.includes("inaccessible")) return "Inaccessible";
  if (source.directory.includes("missing")) return "Unavailable";
  return "Detected";
}
export function rescan(data: Demo): Demo {
  const available = data.sources.filter((source) => sourceStatus(source) === "Detected");
  const found = createData(data.anchor).sessions.filter((row) =>
    available.some((agent) => agent.id === row.agentId),
  );
  return {
    ...data,
    synced: available.length ? Date.now() : data.synced,
    imported: [...new Set([...data.imported, ...found.map((row) => row.id)])],
  };
}
export function startDemo(sources: Source[]) {
  const anchor = Date.now();
  return rescan({
    anchor,
    sources,
    imported: [],
    synced: null,
    prices: samplePrices(anchor),
    excluded: {},
  });
}
export function visibleData(all: Scope, data: Demo) {
  const sessions = all.sessions.filter(
    (row) => data.imported.includes(row.id) && !data.excluded[row.id],
  );
  const scope = slice(all, sessions);
  scope.events = scope.events.filter(
    (row) => !row.childId || sessions.some((session) => session.id === row.childId),
  );
  return scope;
}
export function exclude(data: Demo, id: string) {
  const excluded = { ...data.excluded };
  const { sessions } = createData(data.anchor);
  for (const key of [id, ...descendants(sessions, id).map((row) => row.id)]) excluded[key] ??= id;
  return { ...data, excluded };
}
export function restore(data: Demo, id: string) {
  const { sessions } = createData(data.anchor);
  const target = sessions.find((row) => row.id === id);
  if (!target) return { message: "Session ID not found in the demo dataset." };
  if (target.parentId && data.excluded[target.parentId])
    return { message: "Reimport the excluded parent first." };
  if (!data.excluded[id] && data.imported.includes(id))
    return { message: "This session is already imported." };
  if (target.missingSource) return { message: "Sample source is unavailable for this session." };
  const source = data.sources.find((item) => item.id === target.agentId);
  if (!source || sourceStatus(source) !== "Detected")
    return { message: "Enable an available sample source first." };
  const excluded = { ...data.excluded };
  const imported = new Set([...data.imported, id]);
  delete excluded[id];
  let missing = 0;
  for (const child of descendants(sessions, id)) {
    if (excluded[child.id] && excluded[child.id] !== id) continue;
    if (child.missingSource || (child.parentId && excluded[child.parentId])) {
      missing++;
      excluded[child.id] = (child.parentId && excluded[child.parentId]) || child.id;
    } else {
      delete excluded[child.id];
      imported.add(child.id);
    }
  }
  return {
    data: { ...data, excluded, imported: [...imported] },
    message: missing
      ? "Partial import. " + missing + " unavailable descendants remain excluded."
      : "Session reimported.",
  };
}
