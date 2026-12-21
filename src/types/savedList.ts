import { PlaceTraffic } from "./place";

export type MarkerIconType =
  | "bookmark"
  | "heart"
  | "star"
  | "flag"
  | "coffee"
  | "map-pin";

export interface SavedPlaceItem {
  id: string;
  name: string;
  category: PlaceTraffic["category"];
  address: string;
  lat: number;
  lng: number;
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  savedAt: number;
}

export interface SavedList {
  id: string;
  name: string;
  icon: MarkerIconType;
  color: string;
  isDefault?: boolean;
  places: SavedPlaceItem[];
}

export interface SavedMapMarker {
  place: SavedPlaceItem;
  listId: string;
  listName: string;
  icon: MarkerIconType;
  color: string;
}

export const MARKER_ICON_OPTIONS: {
  id: MarkerIconType;
  label: string;
  emoji: string;
}[] = [
  { id: "bookmark", label: "Bookmark", emoji: "🔖" },
  { id: "heart", label: "Heart", emoji: "♥" },
  { id: "star", label: "Star", emoji: "★" },
  { id: "flag", label: "Flag", emoji: "⚑" },
  { id: "coffee", label: "Coffee", emoji: "☕" },
  { id: "map-pin", label: "Pin", emoji: "📍" },
];

export const MARKER_COLOR_OPTIONS: string[] = [
  "#00796b", // Google Maps Saved teal
  "#e11d48", // Rose / Favorites
  "#10b981", // Emerald / Want to go
  "#d97706", // Amber / Starred
  "#4f46e5", // Indigo
  "#1a73e8", // Google Blue
];
