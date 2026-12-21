-- FootTraffic User Analytics, Lightweight CRM & Admin Dashboard Schema
-- Includes strict RLS: users read/update only their own profile; only role='admin' can read CRM & logs.

-- 1. Lightweight CRM Table
CREATE TABLE IF NOT EXISTS public.users_crm (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE,
  external_user_id TEXT UNIQUE,
  email TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  platform TEXT NOT NULL DEFAULT 'web' CHECK (platform IN ('ios', 'android', 'web')),
  city TEXT,
  tier TEXT NOT NULL DEFAULT 'free' CHECK (tier IN ('free', 'pro_monthly', 'pro_annual')),
  is_flagged BOOLEAN NOT NULL DEFAULT FALSE,
  pro_trial_expires_at TIMESTAMPTZ,
  monthly_live_checks_used INTEGER NOT NULL DEFAULT 0,
  total_api_cost_usd NUMERIC(10, 4) NOT NULL DEFAULT 0,
  crowd_reports_count INTEGER NOT NULL DEFAULT 0,
  acquisition_source TEXT NOT NULL DEFAULT 'organic',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_crm_tier ON public.users_crm (tier);
CREATE INDEX IF NOT EXISTS idx_users_crm_city ON public.users_crm (city);
CREATE INDEX IF NOT EXISTS idx_users_crm_last_active ON public.users_crm (last_active_at DESC);
CREATE INDEX IF NOT EXISTS idx_users_crm_api_cost ON public.users_crm (total_api_cost_usd DESC);
CREATE INDEX IF NOT EXISTS idx_users_crm_acquisition ON public.users_crm (acquisition_source);

-- 2. Product Analytics Events Table
CREATE TABLE IF NOT EXISTS public.analytics_events (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES public.users_crm(id) ON DELETE SET NULL,
  external_user_id TEXT,
  event_name TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_analytics_events_user_id ON public.analytics_events (user_id);
CREATE INDEX IF NOT EXISTS idx_analytics_events_name_time ON public.analytics_events (event_name, created_at DESC);

-- 3. API Usage & Cost Logs Table
CREATE TABLE IF NOT EXISTS public.api_usage_logs (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES public.users_crm(id) ON DELETE SET NULL,
  external_user_id TEXT,
  venue_id TEXT NOT NULL,
  cache_hit BOOLEAN NOT NULL DEFAULT FALSE,
  estimated_cost_usd NUMERIC(10, 4) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_api_usage_logs_created_at ON public.api_usage_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_api_usage_logs_user_id ON public.api_usage_logs (user_id);

-- 4. Helper function to check whether current authenticated user is an admin
CREATE OR REPLACE FUNCTION public.is_foottraffic_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users_crm
    WHERE auth_user_id = auth.uid()
      AND role = 'admin'
  )
  OR COALESCE((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', FALSE);
$$;

-- 5. Atomic RPC to log API usage & increment CRM cost/checks in a single transaction
CREATE OR REPLACE FUNCTION public.record_api_usage_cost(
  p_external_user_id TEXT,
  p_venue_id TEXT,
  p_cache_hit BOOLEAN,
  p_cost_usd NUMERIC
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_crm_id UUID;
BEGIN
  INSERT INTO public.users_crm (external_user_id, last_active_at)
  VALUES (p_external_user_id, NOW())
  ON CONFLICT (external_user_id)
  DO UPDATE SET
    last_active_at = NOW(),
    monthly_live_checks_used = public.users_crm.monthly_live_checks_used + CASE WHEN p_cache_hit THEN 0 ELSE 1 END,
    total_api_cost_usd = public.users_crm.total_api_cost_usd + COALESCE(p_cost_usd, 0)
  RETURNING id INTO v_crm_id;

  INSERT INTO public.api_usage_logs (user_id, external_user_id, venue_id, cache_hit, estimated_cost_usd)
  VALUES (v_crm_id, p_external_user_id, p_venue_id, p_cache_hit, COALESCE(p_cost_usd, 0));
END;
$$;

-- 6. Row Level Security (RLS)
ALTER TABLE public.users_crm ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analytics_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_usage_logs ENABLE ROW LEVEL SECURITY;

-- users_crm: regular users can only read/update their own profile; admins can read/update all
DROP POLICY IF EXISTS "Users can read own CRM profile" ON public.users_crm;
CREATE POLICY "Users can read own CRM profile"
  ON public.users_crm
  FOR SELECT
  USING (auth.uid() = auth_user_id OR public.is_foottraffic_admin());

DROP POLICY IF EXISTS "Users can update own CRM profile" ON public.users_crm;
CREATE POLICY "Users can update own CRM profile"
  ON public.users_crm
  FOR UPDATE
  USING (auth.uid() = auth_user_id OR public.is_foottraffic_admin())
  WITH CHECK (auth.uid() = auth_user_id OR public.is_foottraffic_admin());

-- analytics_events: only admins can read metrics & event logs
DROP POLICY IF EXISTS "Admins can read analytics events" ON public.analytics_events;
CREATE POLICY "Admins can read analytics events"
  ON public.analytics_events
  FOR SELECT
  USING (public.is_foottraffic_admin());

-- api_usage_logs: only admins can read API cost & cache logs
DROP POLICY IF EXISTS "Admins can read API usage logs" ON public.api_usage_logs;
CREATE POLICY "Admins can read API usage logs"
  ON public.api_usage_logs
  FOR SELECT
  USING (public.is_foottraffic_admin());
