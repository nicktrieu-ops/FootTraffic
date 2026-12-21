import { PlaceTraffic } from "../types/place";
import {
  MarkerIconType,
  SavedList,
  SavedMapMarker,
  SavedPlaceItem,
} from "../types/savedList";

const STORAGE_KEY = "foottraffic_saved_lists_v1";

export const DEFAULT_SAVED_LISTS: SavedList[] = [
  {
    id: "saved-places",
    name: "Saved places",
    icon: "bookmark",
    color: "#00796b",
    isDefault: true,
    places: [],
  },
  {
    id: "favorites",
    name: "Favorites",
    icon: "heart",
    color: "#e11d48",
    isDefault: true,
    places: [],
  },
  {
    id: "want-to-go",
    name: "Want to go",
    icon: "flag",
    color: "#10b981",
    isDefault: true,
    places: [],
  },
];

export function loadSavedLists(): SavedList[] {
  if (typeof window !== "undefined" && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedList[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {
      // Fall back to defaults
    }
  }
  return DEFAULT_SAVED_LISTS;
}

export function persistSavedLists(lists: SavedList[]): void {
  if (typeof window !== "undefined" && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(lists));
    } catch {
      // Ignore storage quota errors
    }
  }
}

export function toSavedPlaceItem(place: PlaceTraffic): SavedPlaceItem {
  return {
    id: place.id,
    name: place.name,
    category: place.category,
    address: place.address,
    lat: place.lat,
    lng: place.lng,
    rating: place.rating,
    userRatingCount: place.userRatingCount,
    googleMapsUri: place.googleMapsUri,
    savedAt: Date.now(),
  };
}

export function createSavedList(
  name: string,
  icon: MarkerIconType,
  color: string
): SavedList {
  return {
    id: `list-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim(),
    icon,
    color,
    isDefault: false,
    places: [],
  };
}

export function getAllSavedMarkers(lists: SavedList[]): SavedMapMarker[] {
  const seen = new Set<string>();
  const markers: SavedMapMarker[] = [];

  for (const list of lists) {
    for (const place of list.places) {
      if (seen.has(place.id)) continue;
      seen.add(place.id);
      markers.push({
        place,
        listId: list.id,
        listName: list.name,
        icon: list.icon,
        color: list.color,
      });
    }
  }
  return markers;
}

export function getSavedPlaceIds(lists: SavedList[]): Set<string> {
  const ids = new Set<string>();
  for (const list of lists) {
    for (const p of list.places) ids.add(p.id);
  }
  return ids;
}
