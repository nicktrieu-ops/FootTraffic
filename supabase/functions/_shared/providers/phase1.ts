import { baselineCrowd } from "../quietScore.ts";
import { buildPayload, fetchCheckins } from "./common.ts";
import { AdapterContext, AdapterResult, TrafficAdapter } from "./types.ts";

/** Phase 1 ($0): community check-ins + category/hour baseline. Never spends a check or paid credit. */
export const phase1Adapter: TrafficAdapter = {
  name: "phase1_free",
  async getTraffic(ctx: AdapterContext): Promise<AdapterResult> {
    const levels = Array.from({ length: 24 }, (_, h) => baselineCrowd(ctx.category, h));
    const rows = await fetchCheckins(ctx);
    const traffic = buildPayload(ctx, levels, rows, "phase1_free");
    await ctx.supabase.rpc("record_api_usage_cost", {
      p_external_user_id: ctx.userId,
      p_venue_id: ctx.venueId,
      p_cache_hit: true,
      p_cost_usd: 0,
    });
    const now = new Date();
    return {
      ok: true,
      cached: true,
      updatedAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + 15 * 60 * 1000).toISOString(),
      traffic,
    };
  },
};
