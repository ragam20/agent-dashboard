import type { Session } from "@/types/dashboard";

export const globalKeys = ["agent", "range", "from", "to"];
export function globalParams(params: URLSearchParams) {
  return new URLSearchParams([...params].filter(([key]) => globalKeys.includes(key)));
}
export function descendants(sessions: Session[], id: string): Session[] {
  return sessions
    .filter((row) => row.parentId === id)
    .flatMap((child) => [child, ...descendants(sessions, child.id)]);
}
