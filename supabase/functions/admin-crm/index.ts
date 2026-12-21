import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { createSupabaseAdmin } from "../_shared/supabaseAdmin.ts";

const PRO_MONTHLY_PRICE = 6.99;
const PRO_ANNUAL_MRR = 49.99 / 12;

function currentBillingCycle(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(
    2,
    "0"
  )}`;
}

async function authorizeAdmin(req: Request): Promise<boolean> {
  const adminSecret = Deno.env.get("ADMIN_DASHBOARD_SECRET");
  const headerSecret = req.headers.get("x-admin-secret");
  if (adminSecret && headerSecret && headerSecret.trim() === adminSecret.trim()) {
    return true;
  }

  // Or verify Supabase Auth JWT with role='admin' in users_crm or app_metadata
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.toLowerCase().startsWith("bearer ")) return false;
  const jwt = authHeader.slice(7).trim();
  if (!jwt) return false;

  try {
    const supabase = createSupabaseAdmin();
    const { data } = await supabase.auth.getUser(jwt);
    const user = data?.user;
    if (!user) return false;

    if (user.app_metadata?.role === "admin") return true;

    const { data: crmRow } = await supabase
      .from("users_crm")
      .select("role")
      .eq("auth_user_id", user.id)
      .maybeSingle();

    return crmRow?.role === "admin";
  } catch {
    return false;
  }
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const isAdmin = await authorizeAdmin(req);
  if (!isAdmin) {
    return jsonResponse({ error: "Admin authorization required" }, 403);
  }

  const supabase = createSupabaseAdmin();

  try {
    // Handle CRM admin mutations
    if (req.method === "POST") {
      const body = (await req.json()) as {
        action?: "grant_trial" | "reset_quota" | "toggle_flag";
        crmUserId?: string;
        externalUserId?: string;
      };

      if (!body.action || (!body.crmUserId && !body.externalUserId)) {
        return jsonResponse(
          { error: "action and crmUserId/externalUserId are required" },
          400
        );
      }

      const matchCol = body.crmUserId ? "id" : "external_user_id";
      const matchVal = body.crmUserId ?? body.externalUserId!;

      const { data: target } = await supabase
        .from("users_crm")
        .select("*")
        .eq(matchCol, matchVal)
        .maybeSingle();

      if (!target) {
        return jsonResponse({ error: "User not found in users_crm" }, 404);
      }

      const extId = target.external_user_id ?? target.id;
      const billingCycle = currentBillingCycle();

      if (body.action === "grant_trial") {
        const trialEnds = new Date(
          Date.now() + 7 * 24 * 60 * 60 * 1000
        ).toISOString();
        await supabase
          .from("users_crm")
          .update({
            tier: "pro_monthly",
            pro_trial_expires_at: trialEnds,
          })
          .eq("id", target.id);

        await supabase.from("user_profiles").upsert({
          user_id: extId,
          tier: "pro",
          is_pro: true,
          pro_plan: "pro_trial_7d",
          pro_expires_at: trialEnds,
          updated_at: new Date().toISOString(),
        });

        return jsonResponse({ ok: true, action: "grant_trial", trialEnds });
      }

      if (body.action === "reset_quota") {
        await supabase
          .from("users_crm")
          .update({ monthly_live_checks_used: 0 })
          .eq("id", target.id);

        await supabase.rpc("reset_user_monthly_usage", {
          p_user_id: extId,
          p_billing_cycle: billingCycle,
        });

        return jsonResponse({ ok: true, action: "reset_quota" });
      }

      if (body.action === "toggle_flag") {
        const nextFlag = !target.is_flagged;
        await supabase
          .from("users_crm")
          .update({ is_flagged: nextFlag })
          .eq("id", target.id);

        return jsonResponse({
          ok: true,
          action: "toggle_flag",
          is_flagged: nextFlag,
        });
      }

      return jsonResponse({ error: "Unknown action" }, 400);
    }

    // GET: Return KPIs, CRM users, Top 10 cities, and Acquisition Sources
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);

    const [{ data: users = [] }, { data: monthLogs = [] }] = await Promise.all([
      supabase
        .from("users_crm")
        .select("*")
        .order("last_active_at", { ascending: false })
        .limit(500),
      supabase
        .from("api_usage_logs")
        .select("cache_hit, estimated_cost_usd")
        .gte("created_at", monthStart.toISOString()),
    ]);

    const userList = users ?? [];
    const logs = monthLogs ?? [];

    const totalUsers = userList.length;
    const proMonthlyCount = userList.filter((u) => u.tier === "pro_monthly").length;
    const proAnnualCount = userList.filter((u) => u.tier === "pro_annual").length;
    const activeProSubscribers = proMonthlyCount + proAnnualCount;
    const mrrUsd = Number(
      (proMonthlyCount * PRO_MONTHLY_PRICE + proAnnualCount * PRO_ANNUAL_MRR).toFixed(2)
    );

    const totalApiSpendMtd = Number(
      logs
        .reduce((sum, l) => sum + Number(l.estimated_cost_usd ?? 0), 0)
        .toFixed(4)
    );
    const cacheHits = logs.filter((l) => l.cache_hit).length;
    const cacheHitRatePct =
      logs.length > 0 ? Number(((cacheHits / logs.length) * 100).toFixed(1)) : 0;
    const netMarginUsd = Number((mrrUsd - totalApiSpendMtd).toFixed(2));

    // Top 10 Cities
    const cityCounts = new Map<string, number>();
    const sourceCounts = new Map<string, number>();

    for (const u of userList) {
      const c = u.city?.trim() || "Unknown";
      cityCounts.set(c, (cityCounts.get(c) ?? 0) + 1);
      const s = u.acquisition_source?.trim().toLowerCase() || "organic";
      sourceCounts.set(s, (sourceCounts.get(s) ?? 0) + 1);
    }

    const topCities = Array.from(cityCounts.entries())
      .map(([city, count]) => ({ city, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const acquisitionSources = Array.from(sourceCounts.entries())
      .map(([source, count]) => ({ source, count }))
      .sort((a, b) => b.count - a.count);

    return jsonResponse({
      kpis: {
        totalUsers,
        activeProSubscribers,
        proMonthlyCount,
        proAnnualCount,
        mrrUsd,
        totalApiSpendMtd,
        cacheHitRatePct,
        netMarginUsd,
        totalApiRequestsMtd: logs.length,
      },
      users: userList,
      topCities,
      acquisitionSources,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "Admin CRM error" },
      500
    );
  }
});
