import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { verifyAndConsumeRewardedAdToken } from "../_shared/adToken.ts";
import {
  buildFreeGoogleMapsDeepLink,
  corsHeaders,
  jsonResponse,
} from "../_shared/cors.ts";
import { getTrafficProvider } from "../_shared/provider.ts";
import { baselineCrowd, computeQuietScore, CheckinRow } from "../_shared/quietScore.ts";
import { createSupabaseAdmin } from "../_shared/supabaseAdmin.ts";

const FIFTEEN_MINS_MS = 15 * 60 * 1000;
const PRO_MONTHLY_SOFT_CAP = 120;

function currentBillingCycle(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function getCrowdTier(level: number): "quiet" | "moderate" | "busy" | "packed" {
  if (level <= 30) return "quiet";
  if (level <= 55) return "moderate";
  if (level <= 78) return "busy";
  return "packed";
}

function estimateWaitMins(level: number): number {
  const tier = getCrowdTier(level);
  if (tier === "quiet") return 0;
  if (tier === "moderate") return Math.round((level - 30) * 0.25);
  if (tier === "busy") return Math.round(6 + (level - 55) * 0.45);
  return Math.round(18 + (level - 78) * 0.7);
}

function hashVenue(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function formatHourLabel(hour: number): string {
  if (hour === 0) return "12a";
  if (hour < 12) return `${hour}a`;
  if (hour === 12) return "12p";
  return `${hour - 12}p`;
}

function formatHourRange(start: number, end: number): string {
  const f = (h: number) => {
    const n = ((h % 24) + 24) % 24;
    if (n === 0) return "12:00 AM";
    if (n < 12) return `${n}:00 AM`;
    if (n === 12) return "12:00 PM";
    return `${n - 12}:00 PM`;
  };
  return `${f(start)} – ${f(end)}`;
}

interface LiveTrafficPayload {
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
  hourlyForecast: Array<{ hour: number; label: string; level: number }>;
  quietestWindow: string;
  googleMapsUri: string;
  provider: string;
}

/**
 * Fetches live venue signals from server-configured upstream APIs:
 * 1) BestTime Live Forecast API (if BESTTIME_API_KEY_PRIVATE is set)
 * 2) Google Places API (New) (if GOOGLE_PLACES_API_KEY is set)
 */
async function fetchUpstreamLiveTraffic(params: {
  venueId: string;
  venueName: string;
  address: string;
  lat: number;
  lng: number;
}): Promise<LiveTrafficPayload> {
  const { venueId, venueName, address, lat, lng } = params;
  const fallbackUri = buildFreeGoogleMapsDeepLink(venueName, address);
  const currentHour = new Date().getHours();

  let rating: number | null = null;
  let userRatingCount: number | null = null;
  let isOpenNow: boolean | null = null;
  let googleMapsUri = fallbackUri;
  let liveBusynessFromProvider: number | null = null;
  let provider = "estimated";

  // Optional Provider A: BestTime Live Foot-Traffic API (server-side secret)
  const bestTimeKey = Deno.env.get("BESTTIME_API_KEY_PRIVATE");
  if (bestTimeKey) {
    try {
      const btUrl = new URL("https://besttime.app/api/v1/forecasts/live");
      btUrl.searchParams.set("api_key_private", bestTimeKey);
      btUrl.searchParams.set("venue_name", venueName);
      btUrl.searchParams.set("venue_address", address || `${lat},${lng}`);
      const res = await fetch(btUrl.toString(), { method: "POST" });
      if (res.ok) {
        const data = (await res.json()) as {
          analysis?: { venue_live_busyness?: number; venue_live_busyness_available?: boolean };
        };
        if (
          data.analysis?.venue_live_busyness_available &&
          typeof data.analysis.venue_live_busyness === "number"
        ) {
          liveBusynessFromProvider = Math.max(
            0,
            Math.min(100, Math.round(data.analysis.venue_live_busyness))
          );
          provider = "besttime";
        }
      }
    } catch {
      // Fall through to Google Places API
    }
  }

  // Provider B: Google Places API (New) via server-only GOOGLE_PLACES_API_KEY
  const googleKey = Deno.env.get("GOOGLE_PLACES_API_KEY");
  if (googleKey) {
    try {
      const res = await fetch(
        "https://places.googleapis.com/v1/places:searchText",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": googleKey,
            "X-Goog-FieldMask":
              "places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount,places.currentOpeningHours.openNow,places.googleMapsUri",
          },
          body: JSON.stringify({
            textQuery: [venueName, address].filter(Boolean).join(" "),
            maxResultCount: 1,
            locationBias: {
              circle: {
                center: { latitude: lat, longitude: lng },
                radius: 500,
              },
            },
          }),
        }
      );

      if (res.ok) {
        const data = (await res.json()) as {
          places?: Array<{
            rating?: number;
            userRatingCount?: number;
            currentOpeningHours?: { openNow?: boolean };
            googleMapsUri?: string;
          }>;
        };
        const match = data.places?.[0];
        if (match) {
          rating = match.rating ?? null;
          userRatingCount = match.userRatingCount ?? null;
          isOpenNow = match.currentOpeningHours?.openNow ?? null;
          googleMapsUri = match.googleMapsUri ?? fallbackUri;
          if (provider === "estimated") provider = "google_places";
        }
      }
    } catch {
      // Continue with fallback estimation
    }
  }

  // Build 24h forecast & crowd level
  const baseCurve = [
    6, 4, 3, 3, 5, 12, 28, 52, 70, 68, 62, 68, 80, 74, 58, 54, 60, 74, 84, 80,
    64, 44, 24, 12,
  ];
  const seed = hashVenue(venueId);
  const reviewBoost = userRatingCount
    ? Math.min(18, Math.log10(Math.max(10, userRatingCount)) * 4.5 - 4)
    : 4;
  const ratingBoost = rating ? (rating - 4.0) * 6 : 0;
  const offset = (seed - 0.5) * 34;

  const hourlyForecast = baseCurve.map((b, hour) => ({
    hour,
    label: formatHourLabel(hour),
    level: Math.max(
      3,
      Math.min(
        98,
        Math.round(
          b + offset + reviewBoost + ratingBoost + Math.sin((hour + seed * 10) * 0.7) * 5
        )
      )
    ),
  }));

  let crowdLevel =
    liveBusynessFromProvider !== null
      ? liveBusynessFromProvider
      : hourlyForecast[currentHour].level;

  if (isOpenNow === false && liveBusynessFromProvider === null) {
    crowdLevel = Math.max(2, Math.round(crowdLevel * 0.1));
  }

  let bestStart = 14;
  let bestSum = Infinity;
  for (let h = 7; h <= 20; h++) {
    const sum = hourlyForecast[h].level + hourlyForecast[(h + 1) % 24].level;
    if (sum < bestSum) {
      bestSum = sum;
      bestStart = h;
    }
  }

  return {
    venueId,
    venueName,
    address,
    lat,
    lng,
    crowdLevel,
    crowdTier: getCrowdTier(crowdLevel),
    estimatedWaitMins: estimateWaitMins(crowdLevel),
    isOpenNow,
    rating,
    userRatingCount,
    hourlyForecast,
    quietestWindow: formatHourRange(bestStart, bestStart + 2),
    googleMapsUri,
    provider,
  };
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed; use POST" }, 405);
  }

  try {
    const body = (await req.json()) as {
      venueId?: string;
      venueName?: string;
      address?: string;
      lat?: number;
      lng?: number;
      userId?: string;
      rewardedAdToken?: string;
    };

    const venueId = body.venueId?.trim();
    const venueName = body.venueName?.trim();
    const address = body.address?.trim() ?? "";
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    const userId = body.userId?.trim();
    const rewardedAdToken =
      body.rewardedAdToken ?? req.headers.get("x-rewarded-ad-token");

    if (
      !venueId ||
      !venueName ||
      !userId ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng)
    ) {
      return jsonResponse(
        {
          error:
            "venueId, venueName, lat, lng, and userId are required",
        },
        400
      );
    }

    const supabase = createSupabaseAdmin();
    const freeDeepLink = buildFreeGoogleMapsDeepLink(venueName, address);
    const billingCycle = currentBillingCycle();

    // 0. Reject flagged / abusive accounts with HTTP 429
    const { data: crmCheck } = await supabase
      .from("users_crm")
      .select("is_flagged")
      .eq("external_user_id", userId)
      .maybeSingle();

    if (crmCheck?.is_flagged) {
      return jsonResponse(
        {
          error: "ACCOUNT_THROTTLED",
          message: "Account temporarily throttled due to unusual API usage.",
          googleMapsDeepLink: freeDeepLink,
        },
        429
      );
    }

    // Phases 1 & 2 ($0): never call a paid upstream API. Use check-ins + category/hour baseline.
    const provider = getTrafficProvider();
    if (provider !== "phase3_live") {
      const category = (body as { category?: string }).category ?? "coffee";
      const since = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
      const { data: ckRows } = await supabase
        .from("venue_checkins")
        .select("crowd_level, solo_friendly, created_at")
        .eq("venue_id", venueId)
        .gt("created_at", since);
      const score = computeQuietScore(category, (ckRows ?? []) as CheckinRow[]);
      const nowH = new Date().getHours();
      const hourlyForecast = Array.from({ length: 24 }, (_, hour) => ({
        hour,
        level: baselineCrowd(category, hour),
      }));
      await supabase.rpc("record_api_usage_cost", {
        p_external_user_id: userId,
        p_venue_id: venueId,
        p_cache_hit: true,
        p_cost_usd: 0,
      });
      return jsonResponse({
        cached: true,
        provider,
        updatedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
        traffic: {
          estimatedWaitMins: Math.round(score.crowdLevel / 10) * 2,
          isOpenNow: null,
          rating: null,
          userRatingCount: null,
          quietestWindow: "See Popular times",
          venueId,
          venueName,
          address,
          lat,
          lng,
          crowdLevel: score.crowdLevel,
          crowdTier: score.crowdLevel <= 35 ? "quiet" : score.crowdLevel <= 62 ? "moderate" : score.crowdLevel <= 80 ? "busy" : "packed",
          quietScore: score.quietScore,
          tags: score.tags,
          checkinCount: score.checkinCount,
          hourlyForecast,
          currentHour: nowH,
          googleMapsUri: freeDeepLink,
          provider,
        },
        usage: { tier: "free", used: 0, limit: null, billingCycle },
      });
    }

    // 1. Verify user tier & enforce per-user rate limits
    const { data: profile } = await supabase
      .from("user_profiles")
      .select("tier, is_pro, pro_expires_at")
      .eq("user_id", userId)
      .maybeSingle();

    const isProActive =
      (profile?.is_pro === true || profile?.tier === "pro") &&
      (!profile?.pro_expires_at ||
        new Date(profile.pro_expires_at).getTime() > Date.now());

    let currentMonthlyUsage = 0;

    if (isProActive) {
      const { data: usageRow } = await supabase
        .from("user_monthly_usage")
        .select("live_lookups_count")
        .eq("user_id", userId)
        .eq("billing_cycle", billingCycle)
        .maybeSingle();

      currentMonthlyUsage = usageRow?.live_lookups_count ?? 0;

      if (currentMonthlyUsage >= PRO_MONTHLY_SOFT_CAP) {
        return jsonResponse(
          {
            error: "PRO_QUOTA_EXCEEDED",
            message: `Monthly fair-use limit of ${PRO_MONTHLY_SOFT_CAP} live lookups reached for ${billingCycle}.`,
            usage: {
              tier: "pro",
              used: currentMonthlyUsage,
              limit: PRO_MONTHLY_SOFT_CAP,
              billingCycle,
            },
            googleMapsDeepLink: freeDeepLink,
          },
          402
        );
      }
    } else {
      // Free user: 0 direct paid calls unless a valid Rewarded Ad token is supplied
      const adCheck = await verifyAndConsumeRewardedAdToken(
        supabase,
        userId,
        rewardedAdToken
      );

      if (!adCheck.valid) {
        return jsonResponse(
          {
            error: "PAYMENT_OR_AD_REQUIRED",
            message:
              adCheck.reason ??
              "Upgrade to Pro or watch a Rewarded Ad to unlock live traffic.",
            googleMapsDeepLink: freeDeepLink,
          },
          402
        );
      }
    }

    // 2. Check 15-minute live_traffic_cache for venueId BEFORE calling external APIs
    const nowIso = new Date().toISOString();
    const { data: cachedTraffic } = await supabase
      .from("live_traffic_cache")
      .select("*")
      .eq("venue_id", venueId)
      .gt("expires_at", nowIso)
      .maybeSingle();

    if (cachedTraffic) {
      // Log $0 cache hit to api_usage_logs & update users_crm.last_active_at
      await supabase.rpc("record_api_usage_cost", {
        p_external_user_id: userId,
        p_venue_id: venueId,
        p_cache_hit: true,
        p_cost_usd: 0,
      });

      return jsonResponse({
        cached: true,
        updatedAt: cachedTraffic.updated_at,
        expiresAt: cachedTraffic.expires_at,
        traffic: {
          venueId: cachedTraffic.venue_id,
          venueName: cachedTraffic.venue_name,
          address: cachedTraffic.address,
          lat: cachedTraffic.lat,
          lng: cachedTraffic.lng,
          crowdLevel: cachedTraffic.crowd_level,
          crowdTier: cachedTraffic.crowd_tier,
          estimatedWaitMins: cachedTraffic.estimated_wait_mins,
          isOpenNow: cachedTraffic.is_open_now,
          rating: cachedTraffic.rating,
          userRatingCount: cachedTraffic.user_rating_count,
          hourlyForecast: cachedTraffic.hourly_forecast,
          quietestWindow: cachedTraffic.quietest_window,
          googleMapsUri: cachedTraffic.google_maps_uri ?? freeDeepLink,
          provider: cachedTraffic.provider,
        },
        usage: {
          tier: isProActive ? "pro" : "free",
          used: currentMonthlyUsage,
          limit: isProActive ? PRO_MONTHLY_SOFT_CAP : null,
          billingCycle,
        },
      });
    }

    // 3. Stale or missing -> fetch live data from server-configured provider
    const traffic = await fetchUpstreamLiveTraffic({
      venueId,
      venueName,
      address,
      lat,
      lng,
    });

    const expiresAt = new Date(Date.now() + FIFTEEN_MINS_MS).toISOString();

    // 4. Save to live_traffic_cache (15-minute TTL)
    await supabase.from("live_traffic_cache").upsert({
      venue_id: traffic.venueId,
      venue_name: traffic.venueName,
      address: traffic.address,
      lat: traffic.lat,
      lng: traffic.lng,
      crowd_level: traffic.crowdLevel,
      crowd_tier: traffic.crowdTier,
      estimated_wait_mins: traffic.estimatedWaitMins,
      is_open_now: traffic.isOpenNow,
      rating: traffic.rating,
      user_rating_count: traffic.userRatingCount,
      hourly_forecast: traffic.hourlyForecast,
      quietest_window: traffic.quietestWindow,
      google_maps_uri: traffic.googleMapsUri,
      provider: traffic.provider,
      updated_at: nowIso,
      expires_at: expiresAt,
    });

    // 5. Increment user's monthly usage counter & log $0.009 live API cost to api_usage_logs + users_crm
    const [{ data: newCount }] = await Promise.all([
      supabase.rpc("increment_user_live_lookup", {
        p_user_id: userId,
        p_billing_cycle: billingCycle,
      }),
      supabase.rpc("record_api_usage_cost", {
        p_external_user_id: userId,
        p_venue_id: venueId,
        p_cache_hit: false,
        p_cost_usd: 0.009,
      }),
    ]);

    const updatedUsageCount =
      typeof newCount === "number" ? newCount : currentMonthlyUsage + 1;

    return jsonResponse({
      cached: false,
      updatedAt: nowIso,
      expiresAt,
      traffic,
      usage: {
        tier: isProActive ? "pro" : "free",
        used: updatedUsageCount,
        limit: isProActive ? PRO_MONTHLY_SOFT_CAP : null,
        billingCycle,
      },
    });
  } catch (err) {
    return jsonResponse(
      {
        error: err instanceof Error ? err.message : "Internal server error",
      },
      500
    );
  }
});
