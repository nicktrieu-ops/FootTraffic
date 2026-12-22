import { HourlyCrowdPoint, PlaceCategory } from "../types/place";

const FUNCTIONS_BASE_URL =
  process.env.EXPO_PUBLIC_SUPABASE_FUNCTIONS_URL?.replace(/\/$/, "") ?? "";
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "";

export interface ProxyVenue {
  id: string;
  name: string;
  address: string;
  category: Exclude<PlaceCategory, "all">;
  lat: number;
  lng: number;
  googleMapsDeepLink: string;
}

export interface SearchVenuesResponse {
  cached: boolean;
  geohash: string;
  category: string;
  updatedAt: string;
  expiresAt: string;
  venues: ProxyVenue[];
}

export interface LiveTrafficResponse {
  cached: boolean;
  updatedAt: string;
  expiresAt: string;
  traffic: {
    venueId: string;
    venueName: string;
    address: string;
    lat: number;
    lng: number;
    crowdLevel: number;
    crowdTier: "quiet" | "moderate" | "busy" | "packed";
    estimatedWaitMins: number;
    isOpenNow: boolean | null;
    rating: number | null;
    userRatingCount: number | null;
    hourlyForecast: HourlyCrowdPoint[];
    quietestWindow: string;
    googleMapsUri: string;
    provider: string;
    quietScore?: number;
    tags?: string[];
    checkinCount?: number;
    recentCheckins?: Array<{ level: string; soloFriendly: boolean; minutesAgo: number }>;
    quietHours?: string[];
  };
  usage: {
    tier: "free" | "pro";
    used: number;
    limit: number | null;
    billingCycle: string;
    freeChecksRemaining?: number;
    bonusChecks?: number;
  };
}

export interface QuotaBlockedError {
  status: 402;
  error: "FREE_QUOTA_EXHAUSTED" | "PAYMENT_OR_AD_REQUIRED" | "PRO_QUOTA_EXCEEDED";
  message: string;
  googleMapsDeepLink: string;
}

export function buildFreeGoogleMapsDeepLink(
  venueName: string,
  address = ""
): string {
  const query = [venueName, address].filter(Boolean).join(" ").trim();
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    query
  )}`;
}

export function isBackendProxyConfigured(): boolean {
  return FUNCTIONS_BASE_URL.length > 0;
}

function buildHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (SUPABASE_ANON_KEY) {
    headers.apikey = SUPABASE_ANON_KEY;
    headers.Authorization = `Bearer ${SUPABASE_ANON_KEY}`;
  }
  return headers;
}

/**
 * Calls server-side /search-venues (7-day geohash cache + free OSM Overpass).
 * Never triggers paid Google Places API calls.
 */
export async function searchVenuesViaProxy(params: {
  lat: number;
  lng: number;
  radius?: number;
  category?: PlaceCategory;
}): Promise<SearchVenuesResponse> {
  if (!FUNCTIONS_BASE_URL) {
    throw new Error("EXPO_PUBLIC_SUPABASE_FUNCTIONS_URL is not configured");
  }

  const res = await fetch(`${FUNCTIONS_BASE_URL}/search-venues`, {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify({
      lat: params.lat,
      lng: params.lng,
      radius: params.radius ?? 2200,
      category: params.category ?? "all",
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`search-venues failed (${res.status}): ${errText}`);
  }

  return (await res.json()) as SearchVenuesResponse;
}

/**
 * Calls server-side /get-live-traffic ONLY on explicit user button taps.
 * Returns either live traffic data or a typed HTTP 402 quota/ad-required object.
 */
export async function getLiveTrafficViaProxy(params: {
  venueId: string;
  venueName: string;
  address: string;
  lat: number;
  lng: number;
  userId: string;
  category?: string;
}): Promise<
  | { ok: true; data: LiveTrafficResponse }
  | { ok: false; quotaError: QuotaBlockedError }
> {
  if (!FUNCTIONS_BASE_URL) {
    throw new Error("EXPO_PUBLIC_SUPABASE_FUNCTIONS_URL is not configured");
  }

  const res = await fetch(`${FUNCTIONS_BASE_URL}/get-live-traffic`, {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify({
      venueId: params.venueId,
      venueName: params.venueName,
      address: params.address,
      lat: params.lat,
      lng: params.lng,
      userId: params.userId,
      category: params.category,
    }),
  });

  const payload = await res.json();

  if (res.status === 402) {
    return {
      ok: false,
      quotaError: {
        status: 402,
        error: payload.error ?? "PAYMENT_OR_AD_REQUIRED",
        message: payload.message ?? "Go Pro for instant live crowd levels.",
        googleMapsDeepLink:
          payload.googleMapsDeepLink ??
          buildFreeGoogleMapsDeepLink(params.venueName, params.address),
      },
    };
  }

  if (!res.ok) {
    throw new Error(
      `get-live-traffic failed (${res.status}): ${payload.error ?? "Unknown error"}`
    );
  }

  return { ok: true, data: payload as LiveTrafficResponse };
}

/**
 * Posts a Vibe Check to /submit-checkin (no-op when backend isn't configured;
 * the local copy + credit is always stored client-side first).
 */
export async function submitCheckinViaProxy(
  venueId: string,
  level: "empty" | "quiet" | "moderate" | "packed",
  soloFriendly: boolean
): Promise<void> {
  if (!FUNCTIONS_BASE_URL) return;
  const { getOrCreateUserId } = await import("./communityReports");
  await fetch(`${FUNCTIONS_BASE_URL}/submit-checkin`, {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify({
      venueId,
      level,
      soloFriendly,
      userId: getOrCreateUserId(),
    }),
  });
}
