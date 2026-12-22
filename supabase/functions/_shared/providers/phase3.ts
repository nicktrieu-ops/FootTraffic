import { baselineCrowd } from "../quietScore.ts";
import { getQuota, spendCheck } from "../quota.ts";
import { fetchLiveBusyness, getBestTimeKey } from "./besttime.ts";
import { buildPayload, FIFTEEN_MINS_MS, fetchCheckins, getCrowdTier, LIVE_COST_USD } from "./common.ts";
import { AdapterContext, AdapterResult, TrafficAdapter } from "./types.ts";

/**
 * Phase 3: 15-min live_traffic_cache first (free for everyone);
 * on a miss, enforce quota -> BestTime /forecasts/live -> log $0.009 -> decrement balance.
 */
export const phase3Adapter: TrafficAdapter = {
  name: "phase3_live",
  async getTraffic(ctx: AdapterContext): Promise<AdapterResult> {
    const nowIso = new Date().toISOString();

    // 1. 15-minute cache
    const { data: c } = await ctx.supabase
      .from("live_traffic_cache")
      .select("*")
      .eq("venue_id", ctx.venueId)
      .gt("expires_at", nowIso)
      .maybeSingle();

    if (c) {
      await ctx.supabase.rpc("record_api_usage_cost", {
        p_external_user_id: ctx.userId,
        p_venue_id: ctx.venueId,
        p_cache_hit: true,
        p_cost_usd: 0,
      });
      const rows = await fetchCheckins(ctx);
      const levels = (c.hourly_forecast as Array<{ level: number }>).map((p) => p.level);
      const payload = buildPayload(ctx, levels, rows, c.provider, c.crowd_level);
      payload.isOpenNow = c.is_open_now;
      payload.rating = c.rating;
      payload.userRatingCount = c.user_rating_count;
      return { ok: true, cached: true, updatedAt: c.updated_at, expiresAt: c.expires_at, traffic: payload };
    }

    // 2. Miss -> quota gate (calm paywall for Free users with nothing left)
    const quota = await getQuota(ctx.supabase, ctx.userId, ctx.isPro, ctx.billingCycle);
    if (!quota.allowed) {
      return {
        ok: false,
        status: 402,
        body: {
          error: ctx.isPro ? "PRO_QUOTA_EXCEEDED" : "FREE_QUOTA_EXHAUSTED",
          message: ctx.isPro
            ? `Monthly fair-use limit of ${quota.limit} live checks reached.`
            : "You've used your 2 free live checks this month. Go Pro for instant live crowd levels.",
          usage: { tier: quota.tier, used: quota.used, limit: quota.limit, billingCycle: ctx.billingCycle },
          googleMapsDeepLink: ctx.freeDeepLink,
        },
      };
    }

    // 3. BestTime live call
    const key = getBestTimeKey();
    const address = ctx.address || `${ctx.lat},${ctx.lng}`;
    const live = key ? await fetchLiveBusyness(key, ctx.venueName, address) : null;
    const levels = Array.from({ length: 24 }, (_, h) => baselineCrowd(ctx.category, h));
    const hour = new Date().getHours();
    const crowd = live?.live ?? live?.forecasted ?? levels[hour];
    const provider = live?.live != null ? "besttime_live" : live ? "besttime_forecast" : "estimated";
    const rows = await fetchCheckins(ctx);
    const traffic = buildPayload(ctx, levels, rows, provider, crowd);
    traffic.crowdTier = getCrowdTier(traffic.crowdLevel);
    const expiresAt = new Date(Date.now() + FIFTEEN_MINS_MS).toISOString();

    await ctx.supabase.from("live_traffic_cache").upsert({
      venue_id: ctx.venueId,
      venue_name: ctx.venueName,
      address: ctx.address,
      lat: ctx.lat,
      lng: ctx.lng,
      crowd_level: traffic.crowdLevel,
      crowd_tier: traffic.crowdTier,
      estimated_wait_mins: traffic.estimatedWaitMins,
      is_open_now: null,
      rating: null,
      user_rating_count: null,
      hourly_forecast: traffic.hourlyForecast,
      quietest_window: traffic.quietestWindow,
      google_maps_uri: traffic.googleMapsUri,
      provider,
      updated_at: nowIso,
      expires_at: expiresAt,
    });

    // 4. Only a real BestTime call costs money / spends a check (no key or failure -> free estimate)
    if (live) {
      await ctx.supabase.rpc("record_api_usage_cost", {
        p_external_user_id: ctx.userId,
        p_venue_id: ctx.venueId,
        p_cache_hit: false,
        p_cost_usd: LIVE_COST_USD,
      });
      await spendCheck(ctx.supabase, ctx.userId, ctx.venueId, ctx.isPro, ctx.billingCycle);
    }

    return { ok: true, cached: false, updatedAt: nowIso, expiresAt, traffic, chargedCheck: !!live };
  },
};
