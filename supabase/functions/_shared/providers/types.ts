import { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

export type CrowdTier = "quiet" | "moderate" | "busy" | "packed";

export interface HourPoint { hour: number; label: string; level: number }

export interface TrafficPayload {
  venueId: string;
  venueName: string;
  address: string;
  lat: number;
  lng: number;
  crowdLevel: number;
  crowdTier: CrowdTier;
  estimatedWaitMins: number;
  isOpenNow: boolean | null;
  rating: number | null;
  userRatingCount: number | null;
  hourlyForecast: HourPoint[];
  quietestWindow: string;
  googleMapsUri: string;
  provider: string;
  // additive (older clients ignore these)
  quietScore?: number;
  tags?: string[];
  checkinCount?: number;
  recentCheckins?: Array<{ level: string; soloFriendly: boolean; minutesAgo: number }>;
  quietHours?: string[];
}

export interface AdapterContext {
  supabase: SupabaseClient;
  venueId: string;
  venueName: string;
  address: string;
  lat: number;
  lng: number;
  userId: string;
  category: string;
  isPro: boolean;
  billingCycle: string;
  freeDeepLink: string;
}

export type AdapterResult =
  | { ok: true; cached: boolean; updatedAt: string; expiresAt: string; traffic: TrafficPayload; chargedCheck?: boolean }
  | { ok: false; status: number; body: Record<string, unknown> };

/** Every provider implements this; swapping TRAFFIC_PROVIDER needs no frontend change. */
export interface TrafficAdapter {
  name: string;
  getTraffic(ctx: AdapterContext): Promise<AdapterResult>;
}
