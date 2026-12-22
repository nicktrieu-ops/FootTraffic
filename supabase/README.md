# FootTraffic Server-Side Proxy (Supabase Edge Functions)

Server-side backend proxy enforcing FootTraffic's caching, secret-isolation, and per-user rate-limiting rules.

## Endpoints

### 1. `POST /functions/v1/search-venues`
- **Input**: `{ "lat": 10.7769, "lng": 106.7009, "radius": 2200, "category": "coffee" }`
- **Behavior**:
  - Computes precision-6 geohash + category cache key (`venue_cache`, **7-day TTL**).
  - On cache miss, queries **OpenStreetMap Overpass API** (free), stores results in Postgres, and returns venues with free Google Maps deep links.
  - **Never calls paid Google Places API.**

### 2. `POST /functions/v1/get-live-traffic`
- **Input**: `{ "venueId": "osm-123", "venueName": "Cafe Name", "address": "District 1, HCMC", "lat": 10.7769, "lng": 106.7009, "userId": "user_123", "rewardedAdToken": "..." }`
- **Behavior**:
  - Verifies user tier in `user_profiles`:
    - **`pro`** (active & under **120 live lookups / 30-day cycle** soft cap): allowed.
    - **`free`**: requires a valid single-use HMAC-SHA256 `rewardedAdToken` (verified via `REWARDED_AD_SECRET` and recorded in `rewarded_ad_tokens`).
    - Unauthorized / over-cap requests receive **HTTP 402** + a free Google Maps deep link.
  - Checks `live_traffic_cache` for `venueId` updated within the last **15 minutes**. Returns cached data immediately without calling external APIs.
  - On cache miss/stale, fetches live data using server-only secrets (`BESTTIME_API_KEY_PRIVATE` and/or `GOOGLE_PLACES_API_KEY`), saves to `live_traffic_cache` (15-min TTL), increments `user_monthly_usage` atomically, and returns the result.

### 3. `POST /functions/v1/revenuecat-webhook`
- **Authorization**: `Bearer <REVENUECAT_WEBHOOK_AUTH_KEY>` (configure in RevenueCat Dashboard → Project Settings → Integrations → Webhooks).
- **Behavior**:
  - Syncs `user_profiles.is_pro`, `tier`, `pro_plan`, and `pro_expires_at` on `INITIAL_PURCHASE`, `RENEWAL`, `CANCELLATION`, `EXPIRATION`, and `BILLING_ISSUE`.
  - Automatically resets the user's `120` monthly live lookup allowance (`reset_user_monthly_usage`) on `INITIAL_PURCHASE` and `RENEWAL`.

### 4. `POST /functions/v1/track-event`
- Receives batched frontend events from `trackEvent(eventName, metadata)`, upserts `users_crm` (updating `last_active_at`, `city`, `platform`, `acquisition_source`, and `crowd_reports_count`), and bulk-inserts into `analytics_events`.

### 5. `GET / POST /functions/v1/admin-crm`
- Protected admin endpoint (requires Supabase JWT with `role = 'admin'` or `X-Admin-Secret` header matching `ADMIN_DASHBOARD_SECRET`).
- `GET`: Returns KPIs (Total Users, Active Pro, MRR, MTD API Spend, Cache Hit Rate %, Net Margin), `users_crm`, Top 10 Cities, and Acquisition Sources.
- `POST`: Executes `grant_trial` (7-day Pro Trial), `reset_quota`, and `toggle_flag` (throttle abusive accounts).

## Deployment

```bash
# 1. Link your Supabase project
npx supabase login
npx supabase link --project-ref <YOUR_PROJECT_REF>

# 2. Apply database schema & RPC migrations
npx supabase db push

# 3. Set server-only secrets (NEVER expose these in frontend EXPO_PUBLIC_* vars)
npx supabase secrets set \
  GOOGLE_PLACES_API_KEY="your-server-google-places-key" \
  REWARDED_AD_SECRET="your-random-32-byte-hmac-secret" \
  REVENUECAT_WEBHOOK_AUTH_KEY="your-revenuecat-webhook-bearer-secret" \
  ADMIN_DASHBOARD_SECRET="your-strong-admin-dashboard-passcode"
# Optional:
# npx supabase secrets set BESTTIME_API_KEY_PRIVATE="your-besttime-private-key"

# 4. Deploy all Edge Functions
npx supabase functions deploy search-venues --no-verify-jwt
npx supabase functions deploy get-live-traffic --no-verify-jwt
npx supabase functions deploy revenuecat-webhook --no-verify-jwt
npx supabase functions deploy track-event --no-verify-jwt
npx supabase functions deploy admin-crm --no-verify-jwt
```

## Frontend Configuration (`.env` / Vercel)

```env
EXPO_PUBLIC_SUPABASE_FUNCTIONS_URL=https://<YOUR_PROJECT_REF>.supabase.co/functions/v1
EXPO_PUBLIC_SUPABASE_ANON_KEY=<YOUR_SUPABASE_ANON_KEY>
```

## `TRAFFIC_PROVIDER` rollout (single env var)

`supabase secrets set TRAFFIC_PROVIDER=phase1_free|phase2_forecast|phase3_live`

| Phase | Cost | Behavior |
|---|---|---|
| `phase1_free` (default) | $0 | OSM Overpass venues (cafés, restaurants, libraries, bookstores, parks, gyms) cached by geohash-6 for 7 days; Quiet Score = recent `venue_checkins` (3× weight within 90 min) blended with a category/hour baseline; free Google Maps deep links. |
| `phase2_forecast` | ~$0 | Same as phase 1 (forecast providers plug in here; no live calls). |
| `phase3_live` | paid | `get-live-traffic` calls BestTime/Google Places on explicit taps (15-min cache, Pro cap 120/mo, rewarded-ad or bonus-credit gate for Free). |

Each verified Vibe Check (`submit-checkin`) awards +1 bonus Live Check credit (1 per venue per 90 min, 10/day max).
Deploy: `supabase db push && supabase functions deploy submit-checkin search-venues get-live-traffic`.

### Provider adapter layout (`get-live-traffic`)

`get-live-traffic/index.ts` is a thin dispatcher over `_shared/providers/{phase1,phase2,phase3}.ts`; the response shape is identical across phases, so upgrading means changing only `TRAFFIC_PROVIDER` (+ `BESTTIME_API_KEY`).

- **phase1_free** – check-ins + baseline; spends nothing.
- **phase2_forecast** – BestTime `/forecasts`, cached 7 days in `forecast_cache`.
- **phase3_live** – 15-min `live_traffic_cache` → on miss: quota gate → BestTime `/forecasts/live` → log \$0.009 → decrement (Free: 2 per rolling 30 days, then bonus credits; Pro: 120/mo). Out of checks returns HTTP 402 `FREE_QUOTA_EXHAUSTED` and the app shows the Pro paywall.
