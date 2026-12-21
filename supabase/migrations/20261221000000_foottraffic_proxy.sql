-- FootTraffic Backend Proxy Schema
-- Enforces 7-day static venue cache, 15-minute live traffic cache,
-- and per-user rate limits (Free + Rewarded Ad token, Pro 120/month cap).

-- 1. Static Venue Cache (7-day TTL, keyed by precision-6 geohash + category)
CREATE TABLE IF NOT EXISTS public.venue_cache (
  cache_key TEXT PRIMARY KEY,
  geohash TEXT NOT NULL,
  category TEXT NOT NULL,
  venues JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_venue_cache_geohash_category
  ON public.venue_cache (geohash, category);

CREATE INDEX IF NOT EXISTS idx_venue_cache_expires_at
  ON public.venue_cache (expires_at);

-- 2. Live Foot-Traffic Cache (15-minute TTL, keyed by venue_id)
CREATE TABLE IF NOT EXISTS public.live_traffic_cache (
  venue_id TEXT PRIMARY KEY,
  venue_name TEXT NOT NULL,
  address TEXT,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  crowd_level INTEGER NOT NULL CHECK (crowd_level >= 0 AND crowd_level <= 100),
  crowd_tier TEXT NOT NULL CHECK (crowd_tier IN ('quiet', 'moderate', 'busy', 'packed')),
  estimated_wait_mins INTEGER NOT NULL DEFAULT 0,
  is_open_now BOOLEAN,
  rating DOUBLE PRECISION,
  user_rating_count INTEGER,
  hourly_forecast JSONB NOT NULL DEFAULT '[]'::jsonb,
  quietest_window TEXT,
  google_maps_uri TEXT,
  provider TEXT NOT NULL DEFAULT 'google_places',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_live_traffic_cache_expires_at
  ON public.live_traffic_cache (expires_at);

-- 3. User Subscription Tier Profiles
CREATE TABLE IF NOT EXISTS public.user_profiles (
  user_id TEXT PRIMARY KEY,
  tier TEXT NOT NULL DEFAULT 'free' CHECK (tier IN ('free', 'pro')),
  pro_expires_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Per-User Monthly Live Lookup Usage (30-day billing cycle soft cap: 120 for Pro)
CREATE TABLE IF NOT EXISTS public.user_monthly_usage (
  user_id TEXT NOT NULL,
  billing_cycle TEXT NOT NULL, -- e.g. '2026-12'
  live_lookups_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, billing_cycle)
);

-- 5. Redeemed Rewarded Ad Tokens (prevents replay attacks for Free-tier lookups)
CREATE TABLE IF NOT EXISTS public.rewarded_ad_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Atomic usage increment RPC
CREATE OR REPLACE FUNCTION public.increment_user_live_lookup(
  p_user_id TEXT,
  p_billing_cycle TEXT
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_new_count INTEGER;
BEGIN
  INSERT INTO public.user_monthly_usage (user_id, billing_cycle, live_lookups_count, updated_at)
  VALUES (p_user_id, p_billing_cycle, 1, NOW())
  ON CONFLICT (user_id, billing_cycle)
  DO UPDATE SET
    live_lookups_count = public.user_monthly_usage.live_lookups_count + 1,
    updated_at = NOW()
  RETURNING live_lookups_count INTO v_new_count;

  RETURN v_new_count;
END;
$$;

-- 7. Enable Row Level Security (only service-role Edge Functions access these tables)
ALTER TABLE public.venue_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_traffic_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_monthly_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rewarded_ad_tokens ENABLE ROW LEVEL SECURITY;
