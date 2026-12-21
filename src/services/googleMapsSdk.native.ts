import { Coordinates, PlaceCategory, PlaceTraffic } from "../types/place";

export async function loadGoogleMapsSdk(_apiKey: string): Promise<void> {
  // Native platforms use react-native-maps + REST Places API
}

export async function searchPlacesViaGoogleSdk(_params: {
  apiKey: string;
  center: Coordinates;
  category: PlaceCategory;
  searchQuery?: string;
  radiusMeters?: number;
}): Promise<{ places: PlaceTraffic[]; error?: string }> {
  return { places: [], error: "Web SDK not applicable on native" };
}
