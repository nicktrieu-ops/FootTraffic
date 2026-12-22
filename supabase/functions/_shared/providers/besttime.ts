/** Thin BestTime client (server-only secret). */
const BASE = "https://besttime.app/api/v1";

export function getBestTimeKey(): string | null {
  return Deno.env.get("BESTTIME_API_KEY") ?? Deno.env.get("BESTTIME_API_KEY_PRIVATE") ?? null;
}

async function post(path: string, params: Record<string, string>): Promise<any | null> {
  const url = new URL(`${BASE}${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(url.toString(), { method: "POST", signal: controller.signal });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.status === "OK" || data?.analysis ? data : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/**
 * POST /forecasts -> weekly forecast. Returns { "0": [24 levels hour0..23], ... } keyed by JS weekday (0 = Sunday).
 * BestTime day_info.day_int: 0 = Monday; day_raw starts at 6:00 AM.
 */
export async function fetchWeeklyForecast(
  key: string,
  venueName: string,
  venueAddress: string
): Promise<Record<string, number[]> | null> {
  const data = await post("/forecasts", {
    api_key_private: key,
    venue_name: venueName,
    venue_address: venueAddress,
  });
  if (!data || !Array.isArray(data.analysis)) return null;
  const out: Record<string, number[]> = {};
  for (const day of data.analysis) {
    const raw: number[] | undefined = day?.day_raw;
    const dayInt: number | undefined = day?.day_info?.day_int;
    if (!Array.isArray(raw) || raw.length !== 24 || typeof dayInt !== "number") continue;
    const levels = new Array<number>(24).fill(0);
    raw.forEach((v, i) => { levels[(i + 6) % 24] = clamp(Number(v)); });
    out[String((dayInt + 1) % 7)] = levels;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/** POST /forecasts/live -> live busyness (0..100+, clamped) or null when unavailable. */
export async function fetchLiveBusyness(
  key: string,
  venueName: string,
  venueAddress: string
): Promise<{ live: number | null; forecasted: number | null } | null> {
  const data = await post("/forecasts/live", {
    api_key_private: key,
    venue_name: venueName,
    venue_address: venueAddress,
  });
  if (!data?.analysis) return null;
  const a = data.analysis;
  return {
    live: a.venue_live_busyness_available && typeof a.venue_live_busyness === "number"
      ? clamp(a.venue_live_busyness)
      : null,
    forecasted: typeof a.venue_forecasted_busyness === "number" ? clamp(a.venue_forecasted_busyness) : null,
  };
}
