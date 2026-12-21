-- RevenueCat Subscription Sync & Monthly Allowance Reset

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS is_pro BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS pro_plan TEXT,
  ADD COLUMN IF NOT EXISTS revenuecat_app_user_id TEXT;

CREATE INDEX IF NOT EXISTS idx_user_profiles_is_pro
  ON public.user_profiles (is_pro);

-- Resets a Pro user's 150-lookup monthly allowance on subscription start or renewal
CREATE OR REPLACE FUNCTION public.reset_user_monthly_usage(
  p_user_id TEXT,
  p_billing_cycle TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO public.user_monthly_usage (user_id, billing_cycle, live_lookups_count, updated_at)
  VALUES (p_user_id, p_billing_cycle, 0, NOW())
  ON CONFLICT (user_id, billing_cycle)
  DO UPDATE SET
    live_lookups_count = 0,
    updated_at = NOW();
END;
$$;
