import { Coordinates, PlaceCategory, PlaceTraffic } from "../types/place";
import {
  CATEGORIES,
  calculateDistanceKm,
  estimateCrowdForPlace,
} from "./crowdEngine";

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    google?: any;
  }
}

let loadedKey: string | null = null;
let sdkPromise: Promise<void> | null = null;

export function loadGoogleMapsSdk(apiKey: string): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  const trimmed = apiKey.trim();
  if (!trimmed) return Promise.reject(new Error("Missing Google Maps API key"));

  if (window.google?.maps?.places && loadedKey === trimmed) {
    return Promise.resolve();
  }

  if (sdkPromise && loadedKey === trimmed) {
    return sdkPromise;
  }

  loadedKey = trimmed;
  sdkPromise = new Promise((resolve, reject) => {
    const existing = document.getElementById("google-maps-sdk-script");
    if (existing) existing.remove();

    const script = document.createElement("script");
    script.id = "google-maps-sdk-script";
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      trimmed
    )}&libraries=places,visualization&v=weekly`;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.maps) {
        resolve();
      } else {
        reject(
          new Error(
            "Google Maps SDK loaded but window.google.maps is unavailable"
          )
        );
      }
    };
    script.onerror = () =>
      reject(new Error("Failed to load Google Maps JavaScript SDK"));
    document.head.appendChild(script);
  });

  return sdkPromise;
}

function inferCategoryFromTypes(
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

function formatPriceLevel(raw?: string | number | null): string | undefined {
  if (raw === undefined || raw === null) return undefined;
  const s = String(raw).toUpperCase();
  if (s.includes("FREE") || s === "0") return "Free";
  if (s.includes("INEXPENSIVE") || s === "1") return "$";
  if (s.includes("MODERATE") || s === "2") return "$$";
  if (s.includes("VERY_EXPENSIVE") || s === "4") return "$$$$";
  if (s.includes("EXPENSIVE") || s === "3") return "$$$";
  return undefined;
}

const RICH_SDK_FIELDS = [
  "id",
  "displayName",
  "formattedAddress",
  "location",
  "rating",
  "userRatingCount",
  "regularOpeningHours",
  "types",
  "primaryTypeDisplayName",
  "googleMapsURI",
  "priceLevel",
  "websiteURI",
  "nationalPhoneNumber",
  "editorialSummary",
  "photos",
  "hasOutdoorSeating",
  "isGoodForGroups",
  "businessStatus",
];

const CORE_SDK_FIELDS = [
  "id",
  "displayName",
  "formattedAddress",
  "location",
  "rating",
  "userRatingCount",
  "regularOpeningHours",
  "types",
  "googleMapsURI",
];

export async function searchPlacesViaGoogleSdk(params: {
  apiKey: string;
  center: Coordinates;
  category: PlaceCategory;
  searchQuery?: string;
  radiusMeters?: number;
}): Promise<{ places: PlaceTraffic[]; error?: string }> {
  const { apiKey, center, category, searchQuery, radiusMeters = 4500 } = params;

  try {
    await loadGoogleMapsSdk(apiKey);
    const google = window.google;
    const { Place } = await google.maps.importLibrary("places");

    const catObj = CATEGORIES.find((c) => c.id === category) ?? CATEGORIES[0];
    const trimmed = searchQuery?.trim();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const runQuery = async (fields: string[]): Promise<any[]> => {
      if (trimmed && trimmed.length > 0) {
        const textQuery =
          category === "all" ? trimmed : `${catObj.queryTerm} ${trimmed}`;
        const { places } = await Place.searchByText({
          textQuery,
          fields,
          maxResultCount: 20,
          locationBias: {
            center: { lat: center.lat, lng: center.lng },
            radius: radiusMeters,
          },
        });
        return places ?? [];
      }

      const { places } = await Place.searchNearby({
        fields,
        includedPrimaryTypes: catObj.googleTypes,
        maxResultCount: 20,
        locationRestriction: {
          center: { lat: center.lat, lng: center.lng },
          radius: radiusMeters,
        },
      });
      return places ?? [];
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let rawPlaces: any[] = [];
    try {
      rawPlaces = await runQuery(RICH_SDK_FIELDS);
    } catch {
      rawPlaces = await runQuery(CORE_SDK_FIELDS);
    }

    const mapped: PlaceTraffic[] = [];
    for (const p of rawPlaces) {
      if (!p.location || !p.displayName) continue;
      const lat =
        typeof p.location.lat === "function" ? p.location.lat() : p.location.lat;
      const lng =
        typeof p.location.lng === "function" ? p.location.lng() : p.location.lng;

      const cat = inferCategoryFromTypes(p.types ?? [], category);
      let isOpenNow: boolean | undefined = undefined;
      try {
        if (typeof p.isOpen === "function") {
          isOpenNow = await p.isOpen();
        }
      } catch {
        isOpenNow = undefined;
      }

      let photoUrl: string | undefined = undefined;
      try {
        if (Array.isArray(p.photos) && p.photos.length > 0) {
          photoUrl = p.photos[0].getURI?.({ maxWidth: 480 });
        }
      } catch {
        photoUrl = undefined;
      }

      const crowd = estimateCrowdForPlace({
        id: p.id,
        category: cat,
        rating: p.rating ?? undefined,
        userRatingCount: p.userRatingCount ?? undefined,
        isOpenNow,
      });

      mapped.push({
        id: p.id,
        name: p.displayName,
        category: cat,
        address: p.formattedAddress ?? "Address unavailable",
        lat,
        lng,
        rating: p.rating ?? undefined,
        userRatingCount: p.userRatingCount ?? undefined,
        isOpenNow,
        priceLevel: formatPriceLevel(p.priceLevel),
        primaryTypeLabel: p.primaryTypeDisplayName ?? undefined,
        editorialSummary: p.editorialSummary ?? undefined,
        websiteUri: p.websiteURI ?? undefined,
        phoneNumber: p.nationalPhoneNumber ?? undefined,
        photoUrl,
        weekdayHours: p.regularOpeningHours?.weekdayDescriptions ?? undefined,
        outdoorSeating:
          typeof p.hasOutdoorSeating === "boolean"
            ? p.hasOutdoorSeating
            : undefined,
        goodForGroups:
          typeof p.isGoodForGroups === "boolean"
            ? p.isGoodForGroups
            : undefined,
        businessStatus: p.businessStatus ?? undefined,
        distanceKm: calculateDistanceKm(center, { lat, lng }),
        source: "google_places",
        googleMapsUri: p.googleMapsURI ?? undefined,
        ...crowd,
      });
    }

    return { places: mapped };
  } catch (err) {
    return {
      places: [],
      error:
        err instanceof Error
          ? err.message
          : "Google Places SDK request failed",
    };
  }
}
