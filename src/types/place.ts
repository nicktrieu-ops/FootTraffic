export type PlaceCategory =
  | "all"
  | "coffee"
  | "restaurant"
  | "attraction"
  | "museum"
  | "mall"
  | "park"
  | "school"
  | "gym"
  | "library"
  | "nightlife"
  | "transit";

export type CrowdPreference = "quiet" | "balanced" | "lively";

export type VibeMode = "none" | "introvert" | "extrovert";

export type CrowdTier = "quiet" | "moderate" | "busy" | "packed";

export interface HourlyCrowdPoint {
  hour: number; // 0 - 23
  label: string; // e.g. "9a"
  level: number; // 0 - 100
}

export type CommunityCrowdStatus = "low" | "moderate" | "busy";

export type UserTier = "free" | "pro";

export interface PlaceTraffic {
  id: string;
  name: string;
  category: Exclude<PlaceCategory, "all">;
  address: string;
  lat: number;
  lng: number;
  rating?: number;
  userRatingCount?: number;
  isOpenNow?: boolean;
  priceLevel?: string;
  /** 0 (empty) to 100 (packed) */
  crowdLevel: number;
  crowdTier: CrowdTier;
  /** Community-reported status (Low / Moderate / Busy) */
  communityStatus?: CommunityCrowdStatus;
  communityReportCount?: number;
  /** True after an explicit /get-live-traffic lookup succeeded */
  liveTrafficVerified?: boolean;
  liveTrafficUpdatedAt?: string;
  /** Estimated wait time in minutes */
  estimatedWaitMins: number;
  /** 24-hour crowd curve for today */
  hourlyForecast: HourlyCrowdPoint[];
  /** Best upcoming quiet window, e.g. "2:00 PM – 4:00 PM" */
  quietestWindow: string;
  /** Distance from map center in km */
  distanceKm: number;
  /** Whether this place came from live proxy, Google Places, or free OSM/demo data */
  source: "google_places" | "demo" | "osm_proxy";
  googleMapsUri?: string;
  primaryTypeLabel?: string;
  editorialSummary?: string;
  websiteUri?: string;
  phoneNumber?: string;
  photoUrl?: string;
  weekdayHours?: string[];
  outdoorSeating?: boolean;
  goodForGroups?: boolean;
  businessStatus?: string;
  /** 0 - 100 score combining high rating + low crowd density */
  introvertScore?: number;
  /** 0 - 100 score combining high rating + lively crowd energy */
  extrovertScore?: number;
}

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface CategoryOption {
  id: PlaceCategory;
  label: string;
  icon: string;
  googleTypes: string[];
  queryTerm: string;
}
