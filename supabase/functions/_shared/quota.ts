import { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

export const FREE_ROLLING_LIMIT = 2; // free live checks per rolling 30 days
export const PRO_MONTHLY_SOFT_CAP = 120;

export interface QuotaSnapshot {
  tier: "free" | "pro";
  used: number;
  limit: number;
  freeRemaining: number;
  bonusChecks: number;
  allowed: boolean;
}

export async function getQuota(
  supabase: SupabaseClient,
  userId: string,
  isPro: boolean,
  billingCycle: string
): Promise<QuotaSnapshot> {
  if (isPro) {
    const { data } = await supabase
      .from("user_monthly_usage")
      .select("live_lookups_count")
      .eq("user_id", userId)
      .eq("billing_cycle", billingCycle)
      .maybeSingle();
    const used = data?.live_lookups_count ?? 0;
    return { tier: "pro", used, limit: PRO_MONTHLY_SOFT_CAP, freeRemaining: 0, bonusChecks: 0, allowed: used < PRO_MONTHLY_SOFT_CAP };
  }
  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
  const [{ count }, { data: crm }] = await Promise.all([
    supabase
      .from("live_check_ledger")
      .select("id", { count: "exact", head: true })
      .eq("external_user_id", userId)
      .eq("source", "free")
      .gt("created_at", since),
    supabase.from("users_crm").select("bonus_live_checks").eq("external_user_id", userId).maybeSingle(),
  ]);
  const used = count ?? 0;
  const freeRemaining = Math.max(0, FREE_ROLLING_LIMIT - used);
  const bonusChecks = crm?.bonus_live_checks ?? 0;
  return { tier: "free", used, limit: FREE_ROLLING_LIMIT, freeRemaining, bonusChecks, allowed: freeRemaining + bonusChecks > 0 };
}

/** Decrements the monthly (Pro) or free/bonus (Free) balance after a successful paid call. */
export async function spendCheck(
  supabase: SupabaseClient,
  userId: string,
  venueId: string,
  isPro: boolean,
  billingCycle: string
): Promise<void> {
  if (isPro) {
    await supabase.rpc("increment_user_live_lookup", { p_user_id: userId, p_billing_cycle: billingCycle });
    await supabase.from("live_check_ledger").insert({ external_user_id: userId, venue_id: venueId, source: "pro" });
  } else {
    await supabase.rpc("consume_live_check", { p_user: userId, p_venue: venueId, p_free_limit: FREE_ROLLING_LIMIT });
  }
}
