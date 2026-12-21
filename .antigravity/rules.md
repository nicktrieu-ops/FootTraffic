# FootTraffic Architectural Rules

These rules are mandatory for all changes to the FootTraffic codebase (web, Android, iOS, and backend endpoints).

## 1. Secret & API Key Isolation
- **NEVER** expose Google Maps, Google Places, or third-party foot-traffic API keys in frontend/client code, public environment variables (`EXPO_PUBLIC_*`), or client bundles.
- All paid API calls **MUST** be routed through server-side edge functions or backend API endpoints where secrets are stored securely in server-only environment variables.

## 2. Explicit User-Triggered Paid Lookups Only
- **NEVER** trigger a paid Places or foot-traffic API call automatically on:
  - map pan
  - map zoom
  - initial screen load
  - background timers or polling
- Paid lookups may **ONLY** fire in response to an explicit user button tap (e.g., tapping a "Check Live Crowd" or "Search" action).

## 3. Free-Tier Default & Free Google Maps Deep Links
- For free-tier users, default to cached venue data (OpenStreetMap / local database) for browsing and discovery.
- Always provide a free Google Maps deep link for viewing live Google Maps data directly without incurring API charges:
  ```
  https://www.google.com/maps/search/?api=1&query={encodedNameAndAddress}
  ```

## 4. Server-Side Caching Policy
- Enforce server-side caching keyed by **venue ID** or **rounded geohash**:
  - **Live busyness / crowd data**: `15-minute` TTL (`900s`).
  - **Static venue metadata** (name, address, coordinates, category): `7-day` TTL (`604800s`).
- Always check the server-side cache before issuing any upstream paid API request.

## 5. Per-User Backend Rate Limits
- Enforce per-user rate limits on the backend:
  - **Free users**: `0` direct paid API calls unless they present a verified **Rewarded Ad token**.
  - **Pro users**: soft fair-use cap of `120` live lookups per `30-day` billing cycle.
- Reject or gracefully downgrade requests exceeding quota to cached data + the free Google Maps deep link.
