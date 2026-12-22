/** Server mirror of src/services/quietScore.ts (keep in sync). */
export type VibeLevel = "empty" | "quiet" | "moderate" | "packed";
export const VIBE_CROWD: Record<VibeLevel, number> = {
  empty: 8,
  quiet: 28,
  moderate: 55,
  packed: 88,
};
const FRESH_MS = 90 * 60 * 1000;
const MAX_AGE_MS = 3 * 60 * 60 * 1000;

export function baselineCrowd(category: string, hour: number, day = new Date().getDay()): number {
  const weekend = day === 0 || day === 6;
  const peak = (h: number, c: number, w: number) => Math.max(0, 1 - Math.abs(hour - h) / w) * c;
  let base: number;
  switch (category) {
    case "library":
      base = 12 + peak(15, 35, 4) + (weekend ? 8 : 0);
      break;
    case "park":
      base = 10 + peak(10, 25, 3) + peak(17, 35, 3) + (weekend ? 18 : 0);
      break;
    case "gym":
      base = 15 + peak(7, 35, 2) + peak(18, 50, 2.5);
      break;
    case "restaurant":
      base = 12 + peak(12.5, 48, 1.8) + peak(19, 55, 2.2) + (weekend ? 8 : 0);
      break;
    default:
      base = 14 + peak(8.5, 40, 1.8) + peak(13, 22, 2) + (weekend ? 18 : 0);
  }
  if (hour < 6 || hour > 22) base = Math.min(base, 8);
  return Math.max(3, Math.min(100, Math.round(base)));
}

export interface CheckinRow {
  crowd_level: VibeLevel;
  solo_friendly: boolean;
  created_at: string;
}

export function computeQuietScore(
  category: string,
  rows: CheckinRow[],
  now = Date.now(),
  baselineOverride?: number
) {
  const baseline = baselineOverride ?? baselineCrowd(category, new Date(now).getHours());
  let w = 0, sum = 0, solo = 0, n = 0;
  for (const r of rows) {
    const age = now - new Date(r.created_at).getTime();
    if (age > MAX_AGE_MS) continue;
    const wt = age <= FRESH_MS ? 3 : 1; // heavy weight inside 90 min
    w += wt;
    sum += wt * (VIBE_CROWD[r.crowd_level] ?? 50);
    if (r.solo_friendly) solo++;
    n++;
  }
  const crowd = w > 0 ? Math.round((baseline * 1.5 + sum) / (1.5 + w)) : baseline;
  const quietScore = Math.max(0, Math.min(100, 100 - crowd));
  const tags: string[] = [];
  if ((category === "library") && quietScore >= 60) tags.push("Library Quiet");
  if (n > 0 ? solo / n >= 0.5 : ["library", "coffee", "park"].includes(category)) tags.push("Solo-Friendly Seating");
  if (["library", "coffee"].includes(category)) tags.push("Good Wi-Fi");
  return { crowdLevel: crowd, quietScore, tags, checkinCount: n };
}
