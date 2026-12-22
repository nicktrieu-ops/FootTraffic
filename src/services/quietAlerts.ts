// Pro "Alert Me When Quiet" subscriptions (stored locally; push delivery is wired server-side later).
const KEY = "foottraffic_quiet_alerts_v1";

function read(): string[] {
  try {
    return JSON.parse(window.localStorage.getItem(KEY) ?? "[]") as string[];
  } catch {
    return [];
  }
}

export function hasQuietAlert(venueId: string): boolean {
  return typeof window !== "undefined" && read().includes(venueId);
}

/** Returns the new state (true = alert on). */
export function toggleQuietAlert(venueId: string): boolean {
  if (typeof window === "undefined") return false;
  const cur = read();
  const on = !cur.includes(venueId);
  const next = on ? [...cur, venueId] : cur.filter((v) => v !== venueId);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return on;
}
