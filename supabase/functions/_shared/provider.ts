/**
 * Single switch controlling how crowd data is produced:
 *   phase1_free      -> $0: OSM venues + check-ins + category/hour baseline (default)
 *   phase2_forecast  -> $0-ish: phase1 + BestTime *forecast* (cached, no live calls)
 *   phase3_live      -> paid live traffic (BestTime live / Google Places) on explicit taps
 * Set with: supabase secrets set TRAFFIC_PROVIDER=phase1_free
 */
export type TrafficProvider = "phase1_free" | "phase2_forecast" | "phase3_live";

export function getTrafficProvider(): TrafficProvider {
  const v = (Deno.env.get("TRAFFIC_PROVIDER") ?? "phase1_free").trim().toLowerCase();
  return v === "phase2_forecast" || v === "phase3_live" ? v : "phase1_free";
}
