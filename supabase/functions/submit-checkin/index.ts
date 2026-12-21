import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { createSupabaseAdmin } from "../_shared/supabaseAdmin.ts";
import { computeQuietScore, CheckinRow } from "../_shared/quietScore.ts";

const LEVELS = ["empty", "quiet", "moderate", "packed"];

serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Use POST" }, 405);
  try {
    const b = await req.json() as {
      venueId?: string; userId?: string; level?: string; soloFriendly?: boolean; category?: string;
    };
    if (!b.venueId || !b.userId || !b.level || !LEVELS.includes(b.level)) {
      return jsonResponse({ error: "venueId, userId and a valid level are required" }, 400);
    }
    const supabase = createSupabaseAdmin();
    const { data, error } = await supabase.rpc("record_venue_checkin", {
      p_venue_id: b.venueId, p_user: b.userId, p_level: b.level, p_solo: !!b.soloFriendly,
    });
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;

    const since = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
    const { data: rows } = await supabase
      .from("venue_checkins").select("crowd_level, solo_friendly, created_at")
      .eq("venue_id", b.venueId).gt("created_at", since);
    const score = computeQuietScore(b.category ?? "coffee", (rows ?? []) as CheckinRow[]);
    return jsonResponse({ ok: true, awarded: !!row?.awarded, bonusLiveChecks: row?.credits ?? 0, ...score });
  } catch (err) {
    return jsonResponse({ error: err instanceof Error ? err.message : "Internal error" }, 500);
  }
});
