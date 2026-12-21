import { Platform } from "react-native";
import { getOrCreateUserId } from "./communityReports";

const FUNCTIONS_BASE_URL =
  process.env.EXPO_PUBLIC_SUPABASE_FUNCTIONS_URL?.replace(/\/$/, "") ?? "";
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";

interface QueuedEvent {
  eventName: string;
  metadata: Record<string, unknown>;
  timestamp: string;
}

const BATCH_SIZE = 5;
const FLUSH_INTERVAL_MS = 5000;

let queue: QueuedEvent[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let currentCity: string | undefined = undefined;
let currentAcquisitionSource: string = detectAcquisitionSource();

function detectAcquisitionSource(): string {
  if (typeof window !== "undefined" && window.location?.search) {
    try {
      const params = new URLSearchParams(window.location.search);
      const utm = params.get("utm_source") || params.get("ref");
      if (utm) return utm.toLowerCase().slice(0, 40);
    } catch {
      // ignore
    }
  }
  return "organic";
}

export function setAnalyticsCity(city: string | undefined): void {
  if (city && city.trim()) {
    currentCity = city.trim();
  }
}

export async function flushEvents(): Promise<void> {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (queue.length === 0) return;

  const batch = queue.splice(0, 25);

  if (!FUNCTIONS_BASE_URL) {
    return;
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (SUPABASE_ANON_KEY) {
    headers.apikey = SUPABASE_ANON_KEY;
    headers.Authorization = `Bearer ${SUPABASE_ANON_KEY}`;
  }

  try {
    await fetch(`${FUNCTIONS_BASE_URL}/track-event`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        userId: getOrCreateUserId(),
        platform: Platform.OS === "ios" || Platform.OS === "android" ? Platform.OS : "web",
        city: currentCity,
        acquisitionSource: currentAcquisitionSource,
        events: batch,
      }),
      keepalive: true,
    });
  } catch {
    // Drop silently on transient offline errors to keep UX zero-friction
  }
}

/**
 * Lightweight frontend analytics helper.
 * Batches events and flushes them to /track-event (updating users_crm.last_active_at).
 */
export function trackEvent(
  eventName: string,
  metadata: Record<string, unknown> = {}
): void {
  queue.push({
    eventName,
    metadata,
    timestamp: new Date().toISOString(),
  });

  if (queue.length >= BATCH_SIZE) {
    flushEvents();
    return;
  }

  if (!flushTimer) {
    flushTimer = setTimeout(() => {
      flushEvents();
    }, FLUSH_INTERVAL_MS);
  }
}

if (typeof document !== "undefined" && document.addEventListener) {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      flushEvents();
    }
  });
}
