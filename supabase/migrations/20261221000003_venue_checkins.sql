-- Phase 1 ($0) crowd engine: community Vibe Checks + bonus Live Check credits.
CREATE TABLE IF NOT EXISTS public.venue_checkins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  venue_id TEXT NOT NULL,
  external_user_id TEXT NOT NULL,
  crowd_level TEXT NOT NULL CHECK (crowd_level IN ('empty','quiet','moderate','packed')),
  solo_friendly BOOLEAN NOT NULL DEFAULT FALSE,
  wifi_good BOOLEAN,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS venue_checkins_venue_time_idx
  ON public.venue_checkins (venue_id, created_at DESC);
CREATE INDEX IF NOT EXISTS venue_checkins_user_time_idx
  ON public.venue_checkins (external_user_id, created_at DESC);

ALTER TABLE public.users_crm
  ADD COLUMN IF NOT EXISTS bonus_live_checks INT NOT NULL DEFAULT 0;

ALTER TABLE public.venue_checkins ENABLE ROW LEVEL SECURITY;
-- Reads/writes go through edge functions (service role); admins can read.
DROP POLICY IF EXISTS "admins read checkins" ON public.venue_checkins;
CREATE POLICY "admins read checkins" ON public.venue_checkins
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.user_profiles p WHERE p.id = auth.uid() AND p.role = 'admin')
  );

-- Awards +1 credit unless the same user already checked in at this venue in the last 90 min
-- or has hit the 10-credits-per-day cap. Returns the awarded flag and new balance.
CREATE OR REPLACE FUNCTION public.record_venue_checkin(
  p_venue_id TEXT,
  p_user TEXT,
  p_level TEXT,
  p_solo BOOLEAN
) RETURNS TABLE (awarded BOOLEAN, credits INT) AS $$
DECLARE
  v_dup BOOLEAN;
  v_today INT;
  v_award BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.venue_checkins
    WHERE venue_id = p_venue_id AND external_user_id = p_user
      AND created_at > NOW() - INTERVAL '90 minutes'
  ) INTO v_dup;
  SELECT COUNT(*) INTO v_today FROM public.venue_checkins
    WHERE external_user_id = p_user AND created_at > NOW() - INTERVAL '1 day';
  v_award := NOT v_dup AND v_today < 10;

  INSERT INTO public.venue_checkins (venue_id, external_user_id, crowd_level, solo_friendly)
  VALUES (p_venue_id, p_user, p_level, COALESCE(p_solo, FALSE));

  INSERT INTO public.users_crm (external_user_id, last_active_at, crowd_reports_count, bonus_live_checks)
  VALUES (p_user, NOW(), 1, CASE WHEN v_award THEN 1 ELSE 0 END)
  ON CONFLICT (external_user_id) DO UPDATE SET
    last_active_at = NOW(),
    crowd_reports_count = public.users_crm.crowd_reports_count + 1,
    bonus_live_checks = public.users_crm.bonus_live_checks + CASE WHEN v_award THEN 1 ELSE 0 END;

  RETURN QUERY SELECT v_award, (SELECT bonus_live_checks FROM public.users_crm WHERE external_user_id = p_user);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
