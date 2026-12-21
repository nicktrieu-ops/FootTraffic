import { Platform } from "react-native";
import {
  Coordinates,
  PlaceCategory,
  PlaceTraffic,
} from "../types/place";
import {
  CATEGORIES,
  calculateDistanceKm,
  estimateCrowdForPlace,
  inferOpenNowByCategory,
} from "./crowdEngine";
import { searchPlacesViaGoogleSdk } from "./googleMapsSdk";

const GOOGLE_PLACES_BASE = "https://places.googleapis.com/v1";

const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.location",
  "places.rating",
  "places.userRatingCount",
  "places.currentOpeningHours.openNow",
  "places.regularOpeningHours.weekdayDescriptions",
  "places.types",
  "places.primaryTypeDisplayName",
  "places.googleMapsUri",
  "places.priceLevel",
  "places.editorialSummary",
  "places.websiteUri",
  "places.nationalPhoneNumber",
  "places.photos",
  "places.outdoorSeating",
  "places.goodForGroups",
  "places.businessStatus",
].join(",");

interface GooglePlaceRaw {
  id: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude: number; longitude: number };
  rating?: number;
  userRatingCount?: number;
  currentOpeningHours?: { openNow?: boolean };
  regularOpeningHours?: { weekdayDescriptions?: string[] };
  types?: string[];
  primaryTypeDisplayName?: { text?: string };
  googleMapsUri?: string;
  priceLevel?: string;
  editorialSummary?: { text?: string };
  websiteUri?: string;
  nationalPhoneNumber?: string;
  photos?: Array<{ name?: string }>;
  outdoorSeating?: boolean;
  goodForGroups?: boolean;
  businessStatus?: string;
}

export interface GeocodedLocation {
  coords: Coordinates;
  label: string;
}

export async function geocodeLocation(
  query: string
): Promise<GeocodedLocation | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;

  // Support queries like "coffee in Tokyo" or "attractions near Eiffel Tower"
  const inMatch = trimmed.match(/\b(?:in|near|at)\s+(.+)$/i);
  const locationQuery = inMatch ? inMatch[1].trim() : trimmed;

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
      locationQuery
    )}&limit=1&addressdetails=1`;

    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
      },
    });
    if (!res.ok) return null;

    const items = (await res.json()) as Array<{
      lat: string;
      lon: string;
      display_name?: string;
      name?: string;
    }>;
    if (!items || items.length === 0) return null;

    const first = items[0];
    const lat = parseFloat(first.lat);
    const lng = parseFloat(first.lon);
    if (Number.isNaN(lat) || Number.isNaN(lng)) return null;

    const label =
      first.name ||
      first.display_name?.split(",").slice(0, 2).join(",").trim() ||
      locationQuery;

    return { coords: { lat, lng }, label };
  } catch {
    return null;
  }
}

export async function detectIpLocation(): Promise<GeocodedLocation | null> {
  const endpoints = [
    {
      url: "https://ipwho.is/",
      parse: (d: Record<string, unknown>) =>
        d.success !== false && typeof d.latitude === "number" && typeof d.longitude === "number"
          ? {
              coords: { lat: d.latitude, lng: d.longitude },
              label: (d.city as string) || (d.region as string) || "Your Area",
            }
          : null,
    },
    {
      url: "https://ipapi.co/json/",
      parse: (d: Record<string, unknown>) =>
        typeof d.latitude === "number" && typeof d.longitude === "number"
          ? {
              coords: { lat: d.latitude, lng: d.longitude },
              label: (d.city as string) || (d.region as string) || "Your Area",
            }
          : null,
    },
  ];

  for (const ep of endpoints) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(ep.url, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) continue;
      const data = (await res.json()) as Record<string, unknown>;
      const parsed = ep.parse(data);
      if (parsed) return parsed;
    } catch {
      // try next provider
    }
  }
  return null;
}

function inferCategory(
  types: string[] = [],
  requestedCategory: PlaceCategory
): Exclude<PlaceCategory, "all"> {
  if (requestedCategory !== "all") return requestedCategory;
  if (types.some((t) => t.includes("coffee") || t === "cafe")) return "coffee";
  if (types.some((t) => t.includes("restaurant") || t === "food"))
    return "restaurant";
  if (
    types.some(
      (t) =>
        t.includes("tourist_attraction") ||
        t.includes("amusement_park") ||
        t.includes("landmark")
    )
  )
    return "attraction";
  if (types.some((t) => t.includes("museum") || t.includes("art_gallery")))
    return "museum";
  if (
    types.some(
      (t) => t.includes("shopping_mall") || t.includes("department_store")
    )
  )
    return "mall";
  if (types.some((t) => t.includes("school") || t.includes("university")))
    return "school";
  if (types.some((t) => t === "park")) return "park";
  if (types.some((t) => t === "gym" || t === "fitness_center")) return "gym";
  if (types.some((t) => t === "library")) return "library";
  if (types.some((t) => t === "bar" || t === "night_club")) return "nightlife";
  if (types.some((t) => t.includes("station") || t === "transit_station"))
    return "transit";
  return "attraction";
}

function formatPriceLevel(raw?: string): string | undefined {
  if (!raw) return undefined;
  if (raw.includes("FREE")) return "Free";
  if (raw.includes("INEXPENSIVE")) return "$";
  if (raw.includes("MODERATE")) return "$$";
  if (raw.includes("VERY_EXPENSIVE")) return "$$$$";
  if (raw.includes("EXPENSIVE")) return "$$$";
  return undefined;
}

function mapGooglePlace(
  raw: GooglePlaceRaw,
  center: Coordinates,
  requestedCategory: PlaceCategory,
  apiKey: string
): PlaceTraffic | null {
  if (!raw.location || !raw.displayName?.text) return null;
  const category = inferCategory(raw.types, requestedCategory);
  const crowd = estimateCrowdForPlace({
    id: raw.id,
    category,
    rating: raw.rating,
    userRatingCount: raw.userRatingCount,
    isOpenNow: raw.currentOpeningHours?.openNow,
  });

  const coords: Coordinates = {
    lat: raw.location.latitude,
    lng: raw.location.longitude,
  };

  const photoName = raw.photos?.[0]?.name;
  const photoUrl = photoName
    ? `${GOOGLE_PLACES_BASE}/${photoName}/media?maxWidthPx=480&key=${encodeURIComponent(
        apiKey
      )}`
    : undefined;

  return {
    id: raw.id,
    name: raw.displayName.text,
    category,
    address: raw.formattedAddress ?? "Address unavailable",
    lat: coords.lat,
    lng: coords.lng,
    rating: raw.rating,
    userRatingCount: raw.userRatingCount,
    isOpenNow: raw.currentOpeningHours?.openNow,
    priceLevel: formatPriceLevel(raw.priceLevel),
    primaryTypeLabel: raw.primaryTypeDisplayName?.text,
    editorialSummary: raw.editorialSummary?.text,
    websiteUri: raw.websiteUri,
    phoneNumber: raw.nationalPhoneNumber,
    photoUrl,
    weekdayHours: raw.regularOpeningHours?.weekdayDescriptions,
    outdoorSeating: raw.outdoorSeating,
    goodForGroups: raw.goodForGroups,
    businessStatus: raw.businessStatus,
    distanceKm: calculateDistanceKm(center, coords),
    source: "google_places",
    googleMapsUri: raw.googleMapsUri,
    ...crowd,
  };
}

export async function fetchGooglePlacesTraffic(params: {
  apiKey: string;
  center: Coordinates;
  category: PlaceCategory;
  searchQuery?: string;
  radiusMeters?: number;
}): Promise<{ places: PlaceTraffic[]; error?: string }> {
  const { apiKey, center, category, searchQuery, radiusMeters = 4500 } = params;

  if (Platform.OS === "web") {
    const sdkRes = await searchPlacesViaGoogleSdk({
      apiKey,
      center,
      category,
      searchQuery,
      radiusMeters,
    });
    if (!sdkRes.error && sdkRes.places.length > 0) {
      return sdkRes;
    }
  }

  const trimmedQuery = searchQuery?.trim();
  const catOption = CATEGORIES.find((c) => c.id === category) ?? CATEGORIES[0];

  try {
    let response: Response;

    if (trimmedQuery && trimmedQuery.length > 0) {
      const textQuery =
        category === "all"
          ? trimmedQuery
          : `${catOption.queryTerm} ${trimmedQuery}`;

      response = await fetch(`${GOOGLE_PLACES_BASE}/places:searchText`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask": FIELD_MASK,
        },
        body: JSON.stringify({
          textQuery,
          maxResultCount: 20,
          locationBias: {
            circle: {
              center: { latitude: center.lat, longitude: center.lng },
              radius: radiusMeters,
            },
          },
        }),
      });
    } else {
      response = await fetch(`${GOOGLE_PLACES_BASE}/places:searchNearby`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask": FIELD_MASK,
        },
        body: JSON.stringify({
          includedTypes: catOption.googleTypes,
          maxResultCount: 20,
          locationRestriction: {
            circle: {
              center: { latitude: center.lat, longitude: center.lng },
              radius: radiusMeters,
            },
          },
        }),
      });
    }

    if (!response.ok) {
      const errBody = await response.text();
      return {
        places: [],
        error: `Google Places API error (${response.status}): ${errBody.slice(0, 140)}`,
      };
    }

    const data = (await response.json()) as { places?: GooglePlaceRaw[] };
    const mapped = (data.places ?? [])
      .map((raw) => mapGooglePlace(raw, center, category, apiKey))
      .filter((p): p is PlaceTraffic => p !== null);

    return { places: mapped };
  } catch (err) {
    return {
      places: [],
      error:
        err instanceof Error
          ? err.message
          : "Network error contacting Google Places",
    };
  }
}

// Worldwide OpenStreetMap Overpass query for real POIs anywhere on Earth (used when no Google API key is set)
const OVERPASS_FILTERS: Record<PlaceCategory, string[]> = {
  all: [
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
  library: ['node["amenity"="library"]', 'way["amenity"="library"]'],
  nightlife: ['node["amenity"="bar"]', 'node["amenity"="nightclub"]'],
  transit: [
    'node["railway"="station"]',
    'node["public_transport"="station"]',
  ],
};

function mapOsmTagsToCategory(
  tags: Record<string, string> = {},
  requested: PlaceCategory
): Exclude<PlaceCategory, "all"> {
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
  if (tags.amenity === "library") return "library";
  if (tags.amenity === "bar" || tags.amenity === "nightclub")
    return "nightlife";
  if (tags.railway === "station" || tags.public_transport === "station")
    return "transit";
  return "attraction";
}

export async function fetchOsmPlacesTraffic(params: {
  center: Coordinates;
  category: PlaceCategory;
  radiusMeters?: number;
  locationLabel?: string;
}): Promise<PlaceTraffic[]> {
  const { center, category, radiusMeters = 2600, locationLabel } = params;
  const selectors = OVERPASS_FILTERS[category] ?? OVERPASS_FILTERS.all;

  const queryBody = selectors
    .map(
      (sel) =>
        `${sel}(around:${radiusMeters},${center.lat},${center.lng})["name"];`
    )
    .join("");
  const overpassQuery = `[out:json][timeout:5];(${queryBody});out center 24;`;

  const overpassMirrors = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
  ];

  for (const endpoint of overpassMirrors) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);

      const res = await fetch(endpoint, {
        method: "POST",
        body: overpassQuery,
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

      const seenNames = new Set<string>();
      const results: PlaceTraffic[] = [];

      for (const el of data.elements ?? []) {
        const name = el.tags?.name?.trim();
        const lat = el.lat ?? el.center?.lat;
        const lng = el.lon ?? el.center?.lon;
        if (!name || lat === undefined || lng === undefined) continue;
        if (seenNames.has(name.toLowerCase())) continue;
        seenNames.add(name.toLowerCase());

        const cat = mapOsmTagsToCategory(el.tags, category);
        const id = `osm-${el.id}`;
        const inferredOpen = inferOpenNowByCategory(cat);
        const crowd = estimateCrowdForPlace({
          id,
          category: cat,
          isOpenNow: inferredOpen,
        });

        const street = [el.tags?.["addr:housenumber"], el.tags?.["addr:street"]]
          .filter(Boolean)
          .join(" ");
        const city = el.tags?.["addr:city"] ?? locationLabel ?? "";
        const address =
          [street, city].filter(Boolean).join(", ") ||
          `${lat.toFixed(4)}, ${lng.toFixed(4)}`;

        results.push({
          id,
          name,
          category: cat,
          address,
          lat,
          lng,
          isOpenNow: inferredOpen,
          distanceKm: calculateDistanceKm(center, { lat, lng }),
          source: "demo",
          ...crowd,
        });

        if (results.length >= 20) break;
      }

      if (results.length > 0) return results;
    } catch {
      // try next mirror
    }
  }

  // Reliable fallback: Nominatim bounded search around the map viewport
  try {
    const catOption = CATEGORIES.find((c) => c.id === category) ?? CATEGORIES[0];
    const searchTerm =
      category === "all" ? "cafe" : catOption.queryTerm.split(" ")[0];
    const dLat = 0.035;
    const dLng = 0.035;
    const viewbox = `${center.lng - dLng},${center.lat + dLat},${center.lng + dLng},${center.lat - dLat}`;
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
      searchTerm
    )}&bounded=1&viewbox=${viewbox}&limit=16&addressdetails=1`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) return [];
    const items = (await res.json()) as Array<{
      place_id: number;
      lat: string;
      lon: string;
      name?: string;
      display_name?: string;
    }>;

    const fallbackCat: Exclude<PlaceCategory, "all"> =
      category === "all" ? "coffee" : category;

    return items
      .filter((it) => it.name || it.display_name)
      .map((it) => {
        const lat = parseFloat(it.lat);
        const lng = parseFloat(it.lon);
        const name =
          it.name || it.display_name?.split(",")[0]?.trim() || "Local Spot";
        const address =
          it.display_name?.split(",").slice(1, 3).join(",").trim() ||
          locationLabel ||
          `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
        const inferredOpen = inferOpenNowByCategory(fallbackCat);
        const crowd = estimateCrowdForPlace({
          id: `nom-${it.place_id}`,
          category: fallbackCat,
          isOpenNow: inferredOpen,
        });
        return {
          id: `nom-${it.place_id}`,
          name,
          category: fallbackCat,
          address,
          lat,
          lng,
          isOpenNow: inferredOpen,
          distanceKm: calculateDistanceKm(center, { lat, lng }),
          source: "demo" as const,
          ...crowd,
        };
      });
  } catch {
    return [];
  }
}

// Curated demo dataset (used as instant initial load & offline fallback)
interface DemoSeed {
  id: string;
  name: string;
  category: Exclude<PlaceCategory, "all">;
  address: string;
  dLat: number;
  dLng: number;
  rating: number;
  userRatingCount: number;
  isOpenNow: boolean;
}

const DEMO_SEEDS: DemoSeed[] = [
  {
    id: "demo-coffee-1",
    name: "Sightglass Coffee Roasters",
    category: "coffee",
    address: "270 7th St, San Francisco",
    dLat: 0.0042,
    dLng: -0.0061,
    rating: 4.6,
    userRatingCount: 1840,
    isOpenNow: true,
  },
  {
    id: "demo-coffee-2",
    name: "Sextant Coffee Roasters",
    category: "coffee",
    address: "1415 Folsom St, San Francisco",
    dLat: -0.0038,
    dLng: -0.0085,
    rating: 4.5,
    userRatingCount: 720,
    isOpenNow: true,
  },
  {
    id: "demo-coffee-3",
    name: "Hidden Courtyard Espresso",
    category: "coffee",
    address: "412 Natoma St, San Francisco",
    dLat: 0.0021,
    dLng: 0.0039,
    rating: 4.7,
    userRatingCount: 145,
    isOpenNow: true,
  },
  {
    id: "demo-rest-1",
    name: "Tartine Manufactory",
    category: "restaurant",
    address: "595 Alabama St, San Francisco",
    dLat: -0.0112,
    dLng: -0.0048,
    rating: 4.6,
    userRatingCount: 2890,
    isOpenNow: true,
  },
  {
    id: "demo-rest-2",
    name: "Quiet Noodle Bar",
    category: "restaurant",
    address: "648 Larkin St, San Francisco",
    dLat: 0.0088,
    dLng: -0.0102,
    rating: 4.5,
    userRatingCount: 310,
    isOpenNow: true,
  },
  {
    id: "demo-attr-1",
    name: "Ferry Building Waterfront",
    category: "attraction",
    address: "1 Ferry Building, Embarcadero",
    dLat: 0.0145,
    dLng: 0.0172,
    rating: 4.7,
    userRatingCount: 18900,
    isOpenNow: true,
  },
  {
    id: "demo-attr-2",
    name: "Salesforce Transit Rooftop Park",
    category: "attraction",
    address: "425 Mission St, San Francisco",
    dLat: 0.0104,
    dLng: 0.0088,
    rating: 4.7,
    userRatingCount: 4100,
    isOpenNow: true,
  },
  {
    id: "demo-mus-1",
    name: "SFMOMA Modern Art Museum",
    category: "museum",
    address: "151 3rd St, San Francisco",
    dLat: 0.0072,
    dLng: 0.0045,
    rating: 4.6,
    userRatingCount: 11200,
    isOpenNow: true,
  },
  {
    id: "demo-mus-2",
    name: "Museum of Craft & Design",
    category: "museum",
    address: "2569 3rd St, San Francisco",
    dLat: -0.0135,
    dLng: 0.0142,
    rating: 4.5,
    userRatingCount: 320,
    isOpenNow: true,
  },
  {
    id: "demo-mall-1",
    name: "San Francisco Centre",
    category: "mall",
    address: "865 Market St, San Francisco",
    dLat: 0.0078,
    dLng: -0.0012,
    rating: 4.1,
    userRatingCount: 14500,
    isOpenNow: true,
  },
  {
    id: "demo-mall-2",
    name: "Metreon Shopping & Cinema",
    category: "mall",
    address: "135 4th St, San Francisco",
    dLat: 0.0056,
    dLng: 0.0024,
    rating: 4.2,
    userRatingCount: 6800,
    isOpenNow: true,
  },
  {
    id: "demo-school-1",
    name: "UC Law San Francisco",
    category: "school",
    address: "200 McAllister St, San Francisco",
    dLat: 0.0049,
    dLng: -0.0074,
    rating: 4.4,
    userRatingCount: 180,
    isOpenNow: true,
  },
  {
    id: "demo-park-1",
    name: "Yerba Buena Gardens",
    category: "park",
    address: "750 Howard St, San Francisco",
    dLat: 0.0048,
    dLng: 0.0046,
    rating: 4.6,
    userRatingCount: 5200,
    isOpenNow: true,
  },
  {
    id: "demo-park-2",
    name: "South Park Meadow",
    category: "park",
    address: "64 South Park St, San Francisco",
    dLat: 0.0015,
    dLng: 0.0112,
    rating: 4.7,
    userRatingCount: 410,
    isOpenNow: true,
  },
  {
    id: "demo-gym-1",
    name: "Equinox SoMa",
    category: "gym",
    address: "747 Market St, San Francisco",
    dLat: 0.0092,
    dLng: 0.0052,
    rating: 4.4,
    userRatingCount: 540,
    isOpenNow: true,
  },
  {
    id: "demo-lib-1",
    name: "SF Public Library Main",
    category: "library",
    address: "100 Larkin St, San Francisco",
    dLat: 0.0036,
    dLng: -0.0092,
    rating: 4.6,
    userRatingCount: 1290,
    isOpenNow: true,
  },
  {
    id: "demo-night-1",
    name: "The View Lounge",
    category: "nightlife",
    address: "780 Mission St, San Francisco",
    dLat: 0.0068,
    dLng: 0.0012,
    rating: 4.4,
    userRatingCount: 2340,
    isOpenNow: true,
  },
  {
    id: "demo-transit-1",
    name: "Powell St BART Station",
    category: "transit",
    address: "899 Market St, San Francisco",
    dLat: 0.0061,
    dLng: -0.0024,
    rating: 3.9,
    userRatingCount: 980,
    isOpenNow: true,
  },
];

export const DEFAULT_CENTER: Coordinates = {
  lat: 37.7786,
  lng: -122.4056,
};

export function getDemoPlacesTraffic(params: {
  center: Coordinates;
  category: PlaceCategory;
  searchQuery?: string;
  locationLabel?: string;
}): PlaceTraffic[] {
  const { center, category, searchQuery, locationLabel } = params;
  const q = searchQuery?.trim().toLowerCase() ?? "";
  const isOutsideDefault =
    calculateDistanceKm(DEFAULT_CENTER, center) > 5;
  const effectiveLabel =
    locationLabel || (isOutsideDefault ? "this area" : undefined);

  return DEMO_SEEDS.filter((seed) => {
    if (category !== "all" && seed.category !== category) return false;
    if (q.length > 0 && !effectiveLabel) {
      const hay = `${seed.name} ${seed.category} ${seed.address}`.toLowerCase();
      return hay.includes(q);
    }
    return true;
  }).map((seed) => {
    const lat = center.lat + seed.dLat;
    const lng = center.lng + seed.dLng;
    const inferredOpen = inferOpenNowByCategory(seed.category);
    const crowd = estimateCrowdForPlace({
      id: `${seed.id}-${center.lat.toFixed(2)}`,
      category: seed.category,
      rating: seed.rating,
      userRatingCount: seed.userRatingCount,
      isOpenNow: inferredOpen,
    });

    const catLabel =
      seed.category.charAt(0).toUpperCase() + seed.category.slice(1);

    return {
      id: seed.id,
      name: effectiveLabel
        ? `${seed.name.split(" ")[0]} ${catLabel} (${effectiveLabel})`
        : seed.name,
      category: seed.category,
      address: effectiveLabel
        ? `Near ${effectiveLabel}`
        : seed.address,
      lat,
      lng,
      rating: seed.rating,
      userRatingCount: seed.userRatingCount,
      isOpenNow: inferredOpen,
      distanceKm: calculateDistanceKm(center, { lat, lng }),
      source: "demo",
      ...crowd,
    };
  });
}
