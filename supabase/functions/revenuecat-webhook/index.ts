import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { createSupabaseAdmin } from "../_shared/supabaseAdmin.ts";

interface RevenueCatEvent {
  type: string;
  app_user_id?: string;
  original_app_user_id?: string;
  product_id?: string;
  expiration_at_ms?: number | null;
  entitlement_ids?: string[];
}

function currentBillingCycle(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function inferPlanFromProduct(productId?: string): string {
  if (!productId) return "pro_monthly";
  const lower = productId.toLowerCase();
  if (lower.includes("annual") || lower.includes("year")) return "pro_annual";
  return "pro_monthly";
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  // Verify RevenueCat webhook Authorization header
  const expectedAuth = Deno.env.get("REVENUECAT_WEBHOOK_AUTH_KEY");
  if (expectedAuth) {
    const provided = req.headers.get("authorization") ?? "";
    const normalized = provided.replace(/^Bearer\s+/i, "").trim();
    if (normalized !== expectedAuth.trim()) {
      return jsonResponse({ error: "Unauthorized webhook signature" }, 401);
    }
  }

  try {
    const payload = (await req.json()) as { event?: RevenueCatEvent };
    const event = payload.event;
    if (!event || !event.type) {
      return jsonResponse({ error: "Missing RevenueCat event payload" }, 400);
    }

    const userId = event.app_user_id || event.original_app_user_id;
    if (!userId) {
      return jsonResponse({ error: "Missing app_user_id in event" }, 400);
    }

    const supabase = createSupabaseAdmin();
    const eventType = event.type.toUpperCase();
    const expiresIso = event.expiration_at_ms
      ? new Date(event.expiration_at_ms).toISOString()
      : null;
    const plan = inferPlanFromProduct(event.product_id);
    const billingCycle = currentBillingCycle();

    if (
      eventType === "INITIAL_PURCHASE" ||
      eventType === "RENEWAL" ||
      eventType === "UNCANCELLATION" ||
      eventType === "PRODUCT_CHANGE" ||
      eventType === "NON_RENEWING_PURCHASE"
    ) {
      await supabase.from("user_profiles").upsert({
        user_id: userId,
        tier: "pro",
        is_pro: true,
        pro_plan: plan,
        pro_expires_at: expiresIso,
        revenuecat_app_user_id: userId,
        updated_at: new Date().toISOString(),
      });

      // Reset the 120-lookup monthly allowance on initial purchase or renewal
      if (eventType === "INITIAL_PURCHASE" || eventType === "RENEWAL") {
        await supabase.rpc("reset_user_monthly_usage", {
          p_user_id: userId,
          p_billing_cycle: billingCycle,
        });
      }

      return jsonResponse({
        ok: true,
        userId,
        eventType,
        is_pro: true,
        allowanceReset:
          eventType === "INITIAL_PURCHASE" || eventType === "RENEWAL",
      });
    }

    if (eventType === "EXPIRATION" || eventType === "BILLING_ISSUE") {
      await supabase.from("user_profiles").upsert({
        user_id: userId,
        tier: "free",
        is_pro: false,
        pro_expires_at: expiresIso,
        revenuecat_app_user_id: userId,
        updated_at: new Date().toISOString(),
      });

      return jsonResponse({
        ok: true,
        userId,
        eventType,
        is_pro: false,
      });
    }

    // CANCELLATION: user retains Pro access until pro_expires_at
    if (eventType === "CANCELLATION") {
      await supabase.from("user_profiles").upsert({
        user_id: userId,
        tier: "pro",
        is_pro: true,
        pro_plan: plan,
        pro_expires_at: expiresIso,
        revenuecat_app_user_id: userId,
        updated_at: new Date().toISOString(),
      });
    }

    return jsonResponse({ ok: true, userId, eventType });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "Webhook error" },
      500
    );
  }
});
