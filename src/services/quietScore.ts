/**
 * Zero-cost Quiet Score engine (phase1_free).
 * Mirrors supabase/functions/_shared/quietScore.ts — keep both in sync.
 */
export type VibeLevel = "empty" | "quiet" | "moderate" | "packed";

export interface VibeCheckin {
  venueId: string;
  level: VibeLevel;
  soloFriendly: boolean;
  createdAt: number;
}

export const VIBE_OPTIONS: { id: VibeLevel; label: string; crowd: number; color: string }[] = [
  { id: "empty", label: "Empty", crowd: 8, color: "#059669" },
  { id: "quiet", label: "Quiet", crowd: 28, color: "#16a34a" },
  { id: "moderate", label: "Moderate", crowd: 55, color: "#d97706" },
  { id: "packed", label: "Packed", crowd: 88, color: "#dc2626" },
];

const FRESH_MS = 90 * 60 * 1000; // heavy weight window
const MAX_AGE_MS = 3 * 60 * 60 * 1000;

/** Category x hour baseline crowd (0–100, higher = busier). */
export function baselineCrowd(category: string, hour: number, day = new Date().getDay()): number {
  const weekend = day === 0 || day === 6;
  const peak = (h: number, c: number, w: number) => Math.max(0, 1 - Math.abs(hour - h) / w) * c;
  let base = 15;
  switch (category) {
    case "library":
      base = 12 + peak(15, 35, 4) + (weekend ? 8 : 0);
      break;
    case "bookstore":
      base = 14 + peak(16, 32, 4) + (weekend ? 14 : 0);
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
    case "cafe":
    default:
      base = 14 + peak(8.5, 40, 1.8) + peak(13, 22, 2) + (weekend ? 18 : 0);
  }
  if (hour < 6 || hour > 22) base = Math.min(base, 8);
  return Math.max(3, Math.min(100, Math.round(base)));
}

const LIBRARY_LIKE = new Set(["library", "bookstore"]);

export interface QuietResult {
  crowdLevel: number; // 0-100 busy
  quietScore: number; // 0-100 quiet
  tags: string[];
  checkinCount: number;
  source: "checkins" | "baseline" | "blended";
}

export function computeQuietScore(params: {
  category: string;
  checkins: VibeCheckin[];
  now?: number;
  hour?: number;
}): QuietResult {
  const now = params.now ?? Date.now();
  const hour = params.hour ?? new Date(now).getHours();
  const baseline = baselineCrowd(params.category, hour);
  const recent = params.checkins.filter((c) => now - c.createdAt <= MAX_AGE_MS);

  let wSum = 0;
  let cSum = 0;
  let solo = 0;
  for (const c of recent) {
    const age = now - c.createdAt;
    const w = age <= FRESH_MS ? 3 : 1;
    wSum += w;
    cSum += w * (VIBE_OPTIONS.find((o) => o.id === c.level)?.crowd ?? 50);
    if (c.soloFriendly) solo += 1;
  }

  let crowd = baseline;
  let source: QuietResult["source"] = "baseline";
  if (wSum > 0) {
    const checkinAvg = cSum / wSum;
    // Baseline carries a fixed weight of 1.5; fresh check-ins dominate quickly.
    crowd = Math.round((baseline * 1.5 + checkinAvg * wSum) / (1.5 + wSum));
    source = wSum >= 3 ? "checkins" : "blended";
  }
  const quietScore = Math.max(0, Math.min(100, 100 - crowd));

  const tags: string[] = [];
  if (LIBRARY_LIKE.has(params.category) && quietScore >= 60) tags.push("Library Quiet");
  if (recent.length > 0 ? solo / recent.length >= 0.5 : ["library", "cafe", "bookstore", "park"].includes(params.category)) {
    tags.push("Solo-Friendly Seating");
  }
  if (["library", "cafe", "bookstore"].includes(params.category)) tags.push("Good Wi-Fi");

  return { crowdLevel: crowd, quietScore, tags, checkinCount: recent.length, source };
}

// ---- Local storage fallback (also used when backend isn't configured) ----
const CHECKINS_KEY = "foottraffic_vibe_checkins_v1";
const CREDITS_KEY = "foottraffic_bonus_live_checks_v1";
const MAX_STORED = 300;

function ls(): Storage | null {
  return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
}

export function loadCheckins(): VibeCheckin[] {
  try {
    const raw = ls()?.getItem(CHECKINS_KEY);
    return raw ? (JSON.parse(raw) as VibeCheckin[]) : [];
  } catch {
    return [];
  }
}

export function getBonusCredits(): number {
  const n = Number(ls()?.getItem(CREDITS_KEY) ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function consumeBonusCredit(): boolean {
  const n = getBonusCredits();
  if (n <= 0) return false;
  ls()?.setItem(CREDITS_KEY, String(n - 1));
  return true;
}

/** Stores a check-in; awards +1 credit if this venue wasn't checked in within the last 90 min. */
export function saveCheckin(c: VibeCheckin): { awarded: boolean; credits: number } {
  const all = loadCheckins();
  const dup = all.some((x) => x.venueId === c.venueId && c.createdAt - x.createdAt < FRESH_MS);
  const next = [...all, c].slice(-MAX_STORED);
  ls()?.setItem(CHECKINS_KEY, JSON.stringify(next));
  if (dup) return { awarded: false, credits: getBonusCredits() };
  const credits = getBonusCredits() + 1;
  ls()?.setItem(CREDITS_KEY, String(credits));
  return { awarded: true, credits };
}

export function vibeToCommunityStatus(level: VibeLevel): "low" | "moderate" | "busy" {
  return level === "empty" || level === "quiet" ? "low" : level === "moderate" ? "moderate" : "busy";
}
