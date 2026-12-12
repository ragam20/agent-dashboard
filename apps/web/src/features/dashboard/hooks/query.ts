export const advanced = ["model", "project", "status", "effort", "tool"];
export const cleared = Object.fromEntries(advanced.map((key) => [key, null]));
export function filters(params: URLSearchParams, list = false) {
  const normalized = new URLSearchParams();
  const keys = ["agent", "range", "from", "to", ...advanced];
  if (list) keys.push("query", "sort", "order", "limit", "page");
  for (const key of keys) {
    const values = params.getAll(key);
    for (const value of advanced.includes(key) ? [...new Set(values)].sort() : values)
      normalized.append(key, value);
  }
  if (!normalized.has("range")) normalized.set("range", "last7");
  normalized.set("timezone", Intl.DateTimeFormat().resolvedOptions().timeZone);
  return normalized.toString();
}
