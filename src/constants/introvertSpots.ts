import { Feather } from "@expo/vector-icons";
import { PlaceCategory } from "../types/place";

export interface IntrovertSpotShortcut {
  id: string;
  label: string;
  shortLabel: string;
  icon: keyof typeof Feather.glyphMap;
  bg: string;
  color: string;
  category: PlaceCategory;
  searchTerm?: string;
}

export const INTROVERT_SPOT_SHORTCUTS: IntrovertSpotShortcut[] = [
  {
    id: "quiet-cafes",
    label: "Quiet Cafes",
    shortLabel: "Cafes",
    icon: "coffee",
    bg: "#eef2ff",
    color: "#4f46e5",
    category: "coffee",
  },
  {
    id: "libraries",
    label: "Libraries",
    shortLabel: "Libraries",
    icon: "book-open",
    bg: "#ecfdf5",
    color: "#059669",
    category: "library",
  },
  {
    id: "bookstores",
    label: "Bookstores",
    shortLabel: "Books",
    icon: "book",
    bg: "#fef3c7",
    color: "#d97706",
    category: "all",
    searchTerm: "bookstore",
  },
  {
    id: "parks",
    label: "Quiet Parks",
    shortLabel: "Parks",
    icon: "sun",
    bg: "#f0fdf4",
    color: "#16a34a",
    category: "park",
  },
  {
    id: "museums",
    label: "Museums & Art",
    shortLabel: "Museums",
    icon: "image",
    bg: "#f5f3ff",
    color: "#7c3aed",
    category: "museum",
  },
  {
    id: "gardens",
    label: "Botanical Gardens",
    shortLabel: "Gardens",
    icon: "wind",
    bg: "#ecfeff",
    color: "#0891b2",
    category: "park",
    searchTerm: "garden",
  },
  {
    id: "tea-houses",
    label: "Tea Houses",
    shortLabel: "Tea",
    icon: "droplet",
    bg: "#fdf2f8",
    color: "#db2777",
    category: "coffee",
    searchTerm: "tea house",
  },
  {
    id: "study-spots",
    label: "Study & Cowork",
    shortLabel: "Study",
    icon: "headphones",
    bg: "#eff6ff",
    color: "#2563eb",
    category: "library",
    searchTerm: "study cafe",
  },
];
