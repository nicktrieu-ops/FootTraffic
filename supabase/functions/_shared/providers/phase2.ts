import { baselineCrowd } from "../quietScore.ts";
import { fetchWeeklyForecast, getBestTimeKey } from "./besttime.ts";
import { buildPayload, fetchCheckins, SEVEN_DAYS_MS } from "./common.ts";
import { AdapterContext, AdapterResult, TrafficAdapter } from "./types.ts";

/** Phase 2: BestTime /forecasts (cached 7 days per venue) blended with check-ins. No live calls, no check spent. */
export const phase2Adapter: TrafficAdapter = {
  name: "phase2_forecast",
  async getTraffic(ctx: AdapterContext): Promise<AdapterResult> {
    const day = String(new Date().getDay());
    const nowIso = new Date().toISOString();
    let provider = "besttime_forecast";
    let levels: number[] | null = null;
    let cacheHit = false;
    let updatedAt = nowIso;
    let expiresAt = new Date(Date.now() + SEVEN_DAYS_MS).toISOString();

    const { data: cached } = await ctx.supabase
      .from("forecast_cache")
      .select("hourly_by_day, updated_at, expires_at")
      .eq("venue_id", ctx.venueId)
      .gt("expires_at", nowIso)
      .maybeSingle();

    if (cached?.hourly_by_day?.[day]) {
      levels = cached.hourly_by_day[day] as number[];
      cacheHit = true;
      updatedAt = cached.updated_at;
      expiresAt = cached.expires_at;
    } else {
      const key = getBestTimeKey();
      const week = key
        ? await fetchWeeklyForecast(key, ctx.venueName, ctx.address || `${ctx.lat},${ctx.lng}`)
        : null;
      if (week?.[day]) {
        levels = week[day];
        await ctx.supabase.from("forecast_cache").upsert({
          venue_id: ctx.venueId,
          hourly_by_day: week,
          provider,
          updated_at: nowIso,
          expires_at: expiresAt,
        });
      }
    }

    if (!levels) {
      // No key / venue unknown to BestTime -> fall back to the $0 baseline curve
      provider = "phase1_free";
      levels = Array.from({ length: 24 }, (_, h) => baselineCrowd(ctx.category, h));
      cacheHit = true;
    }

    await ctx.supabase.rpc("record_api_usage_cost", {
      p_external_user_id: ctx.userId,
      p_venue_id: ctx.venueId,
      p_cache_hit: cacheHit,
      // BestTime forecast price per call isn't fixed; set BESTTIME_FORECAST_COST_USD to track spend.
      p_cost_usd: cacheHit ? 0 : Number(Deno.env.get("BESTTIME_FORECAST_COST_USD") ?? "0"),
    });

    const rows = await fetchCheckins(ctx);
    return {
      ok: true,
      cached: cacheHit,
      updatedAt,
      expiresAt,
      traffic: buildPayload(ctx, levels, rows, provider),
    };
  },
};
