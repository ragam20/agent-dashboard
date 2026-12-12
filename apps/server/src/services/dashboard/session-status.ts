export type Lifecycle = {
  startedAt: number | null;
  endedAt: number | null;
  outcome: string | null;
  activity: number | null;
};
export function sessionStatus(turns: Lifecycle[], now: number) {
  let latest: Lifecycle | undefined;
  let time = -Infinity;
  let tied = false;
  for (const turn of turns) {
    const at = turn.endedAt ?? turn.startedAt;
    if (at === null || (turn.outcome && turn.endedAt === null)) return "Unknown";
    if (at > time) {
      latest = turn;
      time = at;
      tied = false;
    } else if (at === time) tied = true;
  }
  if (!latest || tied) return "Unknown";
  if (latest.endedAt !== null) return "Idle";
  const last = Math.max(time, latest.activity ?? time);
  return last <= now && now - last < 900000 ? "Running" : "Unknown";
}
