import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import {
  buildFreeGoogleMapsDeepLink,
  corsHeaders,
  jsonResponse,
} from "../_shared/cors.ts";
import { getAdapter } from "../_shared/providers/index.ts";
import { getQuota } from "../_shared/quota.ts";
import { createSupabaseAdmin } from "../_shared/supabaseAdmin.ts";

/**
 * Thin dispatcher. All provider logic lives in _shared/providers/{phase1,phase2,phase3}.ts;
 * flip TRAFFIC_PROVIDER to upgrade — the response shape never changes.
 */
function currentBillingCycle(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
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
      category?: string;
    };

    const venueId = body.venueId?.trim();
    const venueName = body.venueName?.trim();
    const address = body.address?.trim() ?? "";
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    const userId = body.userId?.trim();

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

    const { data: profile } = await supabase
      .from("user_profiles")
      .select("tier, is_pro, pro_expires_at")
      .eq("user_id", userId)
      .maybeSingle();
    const isPro =
      (profile?.is_pro === true || profile?.tier === "pro") &&
      (!profile?.pro_expires_at || new Date(profile.pro_expires_at).getTime() > Date.now());

    const adapter = getAdapter();
    const result = await adapter.getTraffic({
      supabase,
      venueId,
      venueName,
      address,
      lat,
      lng,
      userId,
      category: body.category ?? "coffee",
      isPro,
      billingCycle,
      freeDeepLink,
    });

    if (!result.ok) return jsonResponse(result.body, result.status);

    const q = await getQuota(supabase, userId, isPro, billingCycle);
    return jsonResponse({
      cached: result.cached,
      provider: adapter.name,
      updatedAt: result.updatedAt,
      expiresAt: result.expiresAt,
      traffic: result.traffic,
      usage: {
        tier: q.tier,
        used: q.used,
        limit: q.limit,
        freeChecksRemaining: q.freeRemaining,
        bonusChecks: q.bonusChecks,
        billingCycle,
      },
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "Internal server error" },
      500
    );
  }
});
