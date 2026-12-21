import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import {
  buildFreeGoogleMapsDeepLink,
  corsHeaders,
  jsonResponse,
} from "../_shared/cors.ts";
import { encodeGeohash } from "../_shared/geohash.ts";
import { getTrafficProvider } from "../_shared/provider.ts";
import { createSupabaseAdmin } from "../_shared/supabaseAdmin.ts";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const OVERPASS_MIRRORS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

// Phase 1 ($0) venue discovery: cafés, restaurants, libraries, bookstores, parks, gyms.
const PHASE1_ALL: string[] = [
  'node["amenity"="cafe"]',
  'way["amenity"="cafe"]',
  'node["amenity"="restaurant"]',
  'node["amenity"="library"]',
  'way["amenity"="library"]',
  'node["shop"="books"]',
  'way["shop"="books"]',
  'node["leisure"="park"]',
  'way["leisure"="park"]',
  'node["leisure"="fitness_centre"]',
  'way["leisure"="fitness_centre"]',
];

const OVERPASS_SELECTORS: Record<string, string[]> = {
  all: PHASE1_ALL,
  all_extended: [
    'node["amenity"="cafe"]',
    'node["amenity"="restaurant"]',
    'node["tourism"="attraction"]',
    'node["tourism"="museum"]',
    'node["shop"="mall"]',
    'node["leisure"="park"]',
    'node["amenity"="library"]',
    'node["amenity"="bar"]',
  ],
  coffee: ['node["amenity"="cafe"]', 'way["amenity"="cafe"]'],
  restaurant: ['node["amenity"="restaurant"]', 'way["amenity"="restaurant"]'],
  attraction: [
    'node["tourism"="attraction"]',
    'way["tourism"="attraction"]',
    'node["tourism"="viewpoint"]',
  ],
  museum: [
    'node["tourism"="museum"]',
    'way["tourism"="museum"]',
    'node["tourism"="gallery"]',
  ],
  mall: ['node["shop"="mall"]', 'way["shop"="mall"]'],
  park: ['node["leisure"="park"]', 'way["leisure"="park"]'],
  school: [
    'node["amenity"="school"]',
    'way["amenity"="school"]',
    'node["amenity"="university"]',
    'way["amenity"="university"]',
  ],
  gym: ['node["leisure"="fitness_centre"]', 'way["leisure"="fitness_centre"]'],
  library: [
    'node["amenity"="library"]',
    'way["amenity"="library"]',
    'node["shop"="books"]',
    'way["shop"="books"]',
  ],
  nightlife: ['node["amenity"="bar"]', 'node["amenity"="nightclub"]'],
  transit: [
    'node["railway"="station"]',
    'node["public_transport"="station"]',
  ],
};

interface CachedVenue {
  id: string;
  name: string;
  address: string;
  category: string;
  lat: number;
  lng: number;
  googleMapsDeepLink: string;
}

function inferCategory(
  tags: Record<string, string> = {},
  requested: string
): string {
  if (requested !== "all") return requested;
  if (tags.amenity === "cafe") return "coffee";
  if (tags.amenity === "restaurant") return "restaurant";
  if (tags.tourism === "attraction" || tags.tourism === "viewpoint")
    return "attraction";
  if (tags.tourism === "museum" || tags.tourism === "gallery") return "museum";
  if (tags.shop === "mall") return "mall";
  if (tags.leisure === "park") return "park";
  if (tags.amenity === "school" || tags.amenity === "university")
    return "school";
  if (tags.leisure === "fitness_centre") return "gym";
  if (tags.amenity === "library" || tags.shop === "books") return "library";
  if (tags.amenity === "bar" || tags.amenity === "nightclub")
    return "nightlife";
  if (tags.railway === "station" || tags.public_transport === "station")
    return "transit";
  return "attraction";
}

async function queryOverpass(
  lat: number,
  lng: number,
  radius: number,
  category: string
): Promise<CachedVenue[]> {
  const selectors = OVERPASS_SELECTORS[category] ?? OVERPASS_SELECTORS.all;
  const body = selectors
    .map((sel) => `${sel}(around:${radius},${lat},${lng})["name"];`)
    .join("");
  const query = `[out:json][timeout:8];(${body});out center 40;`;

  for (const endpoint of OVERPASS_MIRRORS) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      const res = await fetch(endpoint, {
        method: "POST",
        body: query,
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!res.ok) continue;

      const data = (await res.json()) as {
        elements?: Array<{
          id: number;
          lat?: number;
          lon?: number;
          center?: { lat: number; lon: number };
          tags?: Record<string, string>;
        }>;
      };

      const seen = new Set<string>();
      const venues: CachedVenue[] = [];

      for (const el of data.elements ?? []) {
        const name = el.tags?.name?.trim();
        const vLat = el.lat ?? el.center?.lat;
        const vLng = el.lon ?? el.center?.lon;
        if (!name || vLat === undefined || vLng === undefined) continue;

        const key = name.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);

        const street = [
          el.tags?.["addr:housenumber"],
          el.tags?.["addr:street"],
        ]
          .filter(Boolean)
          .join(" ");
        const city =
          el.tags?.["addr:city"] ?? el.tags?.["addr:district"] ?? "";
        const address =
          [street, city].filter(Boolean).join(", ") ||
          `${vLat.toFixed(4)}, ${vLng.toFixed(4)}`;

        venues.push({
          id: `osm-${el.id}`,
          name,
          address,
          category: inferCategory(el.tags, category),
          lat: vLat,
          lng: vLng,
          googleMapsDeepLink: buildFreeGoogleMapsDeepLink(name, address),
        });

        if (venues.length >= 30) break;
      }

      if (venues.length > 0) return venues;
    } catch {
      // Try next Overpass mirror
    }
  }

  return [];
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    let lat: number;
    let lng: number;
    let radius = 2200;
    let category = "all";

    if (req.method === "GET") {
      const url = new URL(req.url);
      lat = Number(url.searchParams.get("lat"));
      lng = Number(url.searchParams.get("lng"));
      radius = Number(url.searchParams.get("radius") ?? 2200);
      category = (url.searchParams.get("category") ?? "all").toLowerCase();
    } else {
      const payload = (await req.json()) as {
        lat?: number;
        lng?: number;
        radius?: number;
        category?: string;
      };
      lat = Number(payload.lat);
      lng = Number(payload.lng);
      radius = Number(payload.radius ?? 2200);
      category = (payload.category ?? "all").toLowerCase();
    }

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return jsonResponse({ error: "Valid lat and lng are required" }, 400);
    }

    const safeRadius = Math.max(200, Math.min(5000, Math.round(radius || 2200)));
    const safeCategory = OVERPASS_SELECTORS[category] ? category : "all";
    const geohash = encodeGeohash(lat, lng, 6);
    const cacheKey = `${geohash}:${safeCategory}`;

    const supabase = createSupabaseAdmin();
    const nowIso = new Date().toISOString();

    // 1. Check 7-day static venue cache by rounded geohash (precision 6) + category
    const { data: cachedRow } = await supabase
      .from("venue_cache")
      .select("venues, updated_at, expires_at")
      .eq("cache_key", cacheKey)
      .gt("expires_at", nowIso)
      .maybeSingle();

    if (cachedRow && Array.isArray(cachedRow.venues)) {
      return jsonResponse({
        cached: true,
        geohash,
        category: safeCategory,
        provider: getTrafficProvider(),
        updatedAt: cachedRow.updated_at,
        expiresAt: cachedRow.expires_at,
        venues: cachedRow.venues,
      });
    }

    // 2. Cache miss -> query free OpenStreetMap Overpass API (NEVER paid Google Places)
    const venues = await queryOverpass(lat, lng, safeRadius, safeCategory);
    const expiresAt = new Date(Date.now() + SEVEN_DAYS_MS).toISOString();

    if (venues.length > 0) {
      await supabase.from("venue_cache").upsert({
        cache_key: cacheKey,
        geohash,
        category: safeCategory,
        venues,
        updated_at: nowIso,
        expires_at: expiresAt,
      });
    }

    return jsonResponse({
      cached: false,
      geohash,
      category: safeCategory,
      provider: getTrafficProvider(),
      updatedAt: nowIso,
      expiresAt,
      venues,
    });
  } catch (err) {
    return jsonResponse(
      {
        error: err instanceof Error ? err.message : "Internal server error",
      },
      500
    );
  }
});
