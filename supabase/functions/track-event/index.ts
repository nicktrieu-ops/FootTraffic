import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { createSupabaseAdmin } from "../_shared/supabaseAdmin.ts";

interface IncomingEvent {
  eventName: string;
  metadata?: Record<string, unknown>;
  timestamp?: string;
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    const body = (await req.json()) as {
      userId?: string;
      email?: string;
      platform?: "ios" | "android" | "web";
      city?: string;
      acquisitionSource?: string;
      events?: IncomingEvent[];
    };

    const externalUserId = body.userId?.trim();
    const events = Array.isArray(body.events) ? body.events : [];

    if (!externalUserId || events.length === 0) {
      return jsonResponse(
        { error: "userId and non-empty events array are required" },
        400
      );
    }

    const supabase = createSupabaseAdmin();
    const nowIso = new Date().toISOString();
    const safePlatform =
      body.platform === "ios" || body.platform === "android"
        ? body.platform
        : "web";

    const crowdReportDelta = events.filter(
      (e) => e.eventName === "crowd_reported"
    ).length;

    // 1. Upsert user in users_crm and update last_active_at
    const { data: existingUser } = await supabase
      .from("users_crm")
      .select("id, crowd_reports_count")
      .eq("external_user_id", externalUserId)
      .maybeSingle();

    let crmUserId: string | null = existingUser?.id ?? null;

    if (existingUser) {
      const updateFields: Record<string, unknown> = {
        last_active_at: nowIso,
        platform: safePlatform,
      };
      if (body.city) updateFields.city = body.city;
      if (body.email) updateFields.email = body.email;
      if (crowdReportDelta > 0) {
        updateFields.crowd_reports_count =
          (existingUser.crowd_reports_count ?? 0) + crowdReportDelta;
      }
      await supabase
        .from("users_crm")
        .update(updateFields)
        .eq("id", existingUser.id);
    } else {
      const { data: inserted } = await supabase
        .from("users_crm")
        .insert({
          external_user_id: externalUserId,
          email: body.email ?? null,
          platform: safePlatform,
          city: body.city ?? null,
          acquisition_source: body.acquisitionSource?.trim() || "organic",
          crowd_reports_count: crowdReportDelta,
          last_active_at: nowIso,
        })
        .select("id")
        .single();
      crmUserId = inserted?.id ?? null;
    }

    // 2. Bulk insert batched events into analytics_events
    const rows = events.slice(0, 50).map((e) => ({
      user_id: crmUserId,
      external_user_id: externalUserId,
      event_name: String(e.eventName).slice(0, 80),
      metadata: e.metadata ?? {},
      created_at: e.timestamp || nowIso,
    }));

    const { error: insertErr } = await supabase
      .from("analytics_events")
      .insert(rows);

    if (insertErr) {
      return jsonResponse({ error: insertErr.message }, 500);
    }

    return jsonResponse({
      ok: true,
      recorded: rows.length,
      userId: externalUserId,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "Internal server error" },
      500
    );
  }
});
