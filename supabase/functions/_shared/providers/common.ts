import { CheckinRow, computeQuietScore } from "../quietScore.ts";
import { AdapterContext, CrowdTier, HourPoint, TrafficPayload } from "./types.ts";

export const SEVEN_DAYS_MS = 7 * 24 * 3600 * 1000;
export const FIFTEEN_MINS_MS = 15 * 60 * 1000;
export const LIVE_COST_USD = 0.009;

export function getCrowdTier(level: number): CrowdTier {
  if (level <= 30) return "quiet";
  if (level <= 55) return "moderate";
  if (level <= 78) return "busy";
  return "packed";
}

export function estimateWaitMins(level: number): number {
  const t = getCrowdTier(level);
  if (t === "quiet") return 0;
  if (t === "moderate") return Math.round((level - 30) * 0.25);
  if (t === "busy") return Math.round(6 + (level - 55) * 0.45);
  return Math.round(18 + (level - 78) * 0.7);
}

export function hourLabel(h: number): string {
  if (h === 0) return "12a";
  if (h < 12) return `${h}a`;
  if (h === 12) return "12p";
  return `${h - 12}p`;
}

function fmt(h: number): string {
  const n = ((h % 24) + 24) % 24;
  if (n === 0) return "12:00 AM";
  if (n < 12) return `${n}:00 AM`;
  if (n === 12) return "12:00 PM";
  return `${n - 12}:00 PM`;
}

export function toHourly(levels: number[]): HourPoint[] {
  return levels.map((level, hour) => ({ hour, label: hourLabel(hour), level }));
}

/** Best 2-hour window between 7a and 9p, plus the 3 quietest single hours (for the "estimated quiet hours" card). */
export function quietWindows(levels: number[]): { window: string; quietHours: string[] } {
  let bestStart = 14;
  let bestSum = Infinity;
  for (let h = 7; h <= 20; h++) {
    const sum = levels[h] + levels[(h + 1) % 24];
    if (sum < bestSum) { bestSum = sum; bestStart = h; }
  }
  const quietHours = levels
    .map((level, hour) => ({ level, hour }))
    .filter((p) => p.hour >= 7 && p.hour <= 21)
    .sort((a, b) => a.level - b.level)
    .slice(0, 3)
    .sort((a, b) => a.hour - b.hour)
    .map((p) => `${fmt(p.hour)} – ${fmt(p.hour + 1)}`);
  return { window: `${fmt(bestStart)} – ${fmt(bestStart + 2)}`, quietHours };
}

export async function fetchCheckins(ctx: AdapterContext): Promise<CheckinRow[]> {
  const since = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
  const { data } = await ctx.supabase
    .from("venue_checkins")
    .select("crowd_level, solo_friendly, created_at")
    .eq("venue_id", ctx.venueId)
    .gt("created_at", since)
    .order("created_at", { ascending: false });
  return (data ?? []) as CheckinRow[];
}

/** Builds the payload from an hourly curve (hour 0..23) blended with recent community check-ins. */
export function buildPayload(
  ctx: AdapterContext,
  levels: number[],
  rows: CheckinRow[],
  provider: string,
  liveOverride?: number
): TrafficPayload {
  const hour = new Date().getHours();
  const baseline = liveOverride ?? levels[hour];
  const score = computeQuietScore(ctx.category, rows, Date.now(), baseline);
  const { window, quietHours } = quietWindows(levels);
  const now = Date.now();
  return {
    venueId: ctx.venueId,
    venueName: ctx.venueName,
    address: ctx.address,
    lat: ctx.lat,
    lng: ctx.lng,
    crowdLevel: score.crowdLevel,
    crowdTier: getCrowdTier(score.crowdLevel),
    estimatedWaitMins: estimateWaitMins(score.crowdLevel),
    isOpenNow: null,
    rating: null,
    userRatingCount: null,
    hourlyForecast: toHourly(levels),
    quietestWindow: window,
    googleMapsUri: ctx.freeDeepLink,
    provider,
    quietScore: score.quietScore,
    tags: score.tags,
    checkinCount: score.checkinCount,
    recentCheckins: rows.slice(0, 5).map((r) => ({
      level: r.crowd_level,
      soloFriendly: r.solo_friendly,
      minutesAgo: Math.max(0, Math.round((now - new Date(r.created_at).getTime()) / 60000)),
    })),
    quietHours,
  };
}
