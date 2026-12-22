-- Free tier: 2 live checks per rolling 30 days (+ bonus credits from Vibe Checks).
CREATE TABLE IF NOT EXISTS public.live_check_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  external_user_id TEXT NOT NULL,
  venue_id TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('free', 'bonus', 'pro')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS live_check_ledger_user_time_idx
  ON public.live_check_ledger (external_user_id, created_at DESC);
ALTER TABLE public.live_check_ledger ENABLE ROW LEVEL SECURITY;

-- Phase 2: BestTime weekly forecast cached 7 days per venue.
CREATE TABLE IF NOT EXISTS public.forecast_cache (
  venue_id TEXT PRIMARY KEY,
  hourly_by_day JSONB NOT NULL, -- { "0": [24 levels, hour 0..23], ... } 0 = Sunday
  provider TEXT NOT NULL DEFAULT 'besttime_forecast',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);
ALTER TABLE public.forecast_cache ENABLE ROW LEVEL SECURITY;

-- Atomically spends one check: free allowance first, then banked bonus credits.
-- Returns 'free' | 'bonus' | NULL (nothing left -> show paywall).
CREATE OR REPLACE FUNCTION public.consume_live_check(
  p_user TEXT, p_venue TEXT, p_free_limit INT DEFAULT 2
) RETURNS TEXT AS $$
DECLARE
  v_used INT;
  v_bonus INT;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(p_user));
  SELECT COUNT(*) INTO v_used FROM public.live_check_ledger
    WHERE external_user_id = p_user AND source = 'free'
      AND created_at > NOW() - INTERVAL '30 days';
  IF v_used < p_free_limit THEN
    INSERT INTO public.live_check_ledger (external_user_id, venue_id, source) VALUES (p_user, p_venue, 'free');
    RETURN 'free';
  END IF;
  UPDATE public.users_crm SET bonus_live_checks = bonus_live_checks - 1
    WHERE external_user_id = p_user AND bonus_live_checks > 0
    RETURNING bonus_live_checks INTO v_bonus;
  IF FOUND THEN
    INSERT INTO public.live_check_ledger (external_user_id, venue_id, source) VALUES (p_user, p_venue, 'bonus');
    RETURN 'bonus';
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
