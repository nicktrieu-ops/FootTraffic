import {
  CategoryOption,
  Coordinates,
  CrowdPreference,
  CrowdTier,
  HourlyCrowdPoint,
  PlaceCategory,
  PlaceTraffic,
  VibeMode,
} from "../types/place";

export const CATEGORIES: CategoryOption[] = [
  {
    id: "all",
    label: "All Places",
    icon: "compass",
    googleTypes: [
      "cafe",
      "restaurant",
      "tourist_attraction",
      "museum",
      "shopping_mall",
      "park",
      "school",
      "gym",
      "library",
      "bar",
      "transit_station",
    ],
    queryTerm: "popular places",
  },
  {
    id: "coffee",
    label: "Coffee",
    icon: "coffee",
    googleTypes: ["cafe", "coffee_shop"],
    queryTerm: "coffee shop",
  },
  {
    id: "restaurant",
    label: "Restaurants",
    icon: "utensils",
    googleTypes: ["restaurant"],
    queryTerm: "restaurant",
  },
  {
    id: "attraction",
    label: "Attractions",
    icon: "camera",
    googleTypes: ["tourist_attraction", "amusement_park"],
    queryTerm: "tourist attraction landmark",
  },
  {
    id: "museum",
    label: "Museums",
    icon: "landmark",
    googleTypes: ["museum", "art_gallery"],
    queryTerm: "museum art gallery",
  },
  {
    id: "mall",
    label: "Malls",
    icon: "shopping-bag",
    googleTypes: ["shopping_mall", "department_store"],
    queryTerm: "shopping mall",
  },
  {
    id: "park",
    label: "Parks",
    icon: "trees",
    googleTypes: ["park"],
    queryTerm: "park",
  },
  {
    id: "school",
    label: "Schools",
    icon: "graduation-cap",
    googleTypes: ["school", "university"],
    queryTerm: "school university",
  },
  {
    id: "gym",
    label: "Gyms",
    icon: "dumbbell",
    googleTypes: ["gym", "fitness_center"],
    queryTerm: "gym fitness",
  },
  {
    id: "library",
    label: "Libraries",
    icon: "book-open",
    googleTypes: ["library"],
    queryTerm: "library",
  },
  {
    id: "nightlife",
    label: "Nightlife",
    icon: "moon",
    googleTypes: ["bar", "night_club"],
    queryTerm: "bar lounge nightlife",
  },
  {
    id: "transit",
    label: "Transit",
    icon: "train",
    googleTypes: ["transit_station", "subway_station", "train_station"],
    queryTerm: "transit station",
  },
];

// Typical 24-hour baseline curve (0-100) per category
const CATEGORY_CURVES: Record<Exclude<PlaceCategory, "all">, number[]> = {
  coffee: [
    4, 2, 2, 2, 5, 14, 38, 68, 86, 78, 62, 55, 58, 64, 60, 52, 42, 30, 22, 16, 10, 6, 4, 3,
  ],
  restaurant: [
    8, 4, 2, 2, 2, 4, 10, 22, 30, 28, 34, 62, 85, 78, 48, 32, 38, 64, 88, 92, 76, 52, 28, 14,
  ],
  attraction: [
    3, 2, 2, 2, 2, 5, 12, 26, 45, 64, 78, 86, 88, 86, 84, 78, 68, 52, 38, 28, 18, 10, 6, 4,
  ],
  museum: [
    1, 1, 1, 1, 1, 1, 3, 8, 20, 48, 72, 82, 78, 76, 74, 66, 48, 24, 10, 5, 2, 1, 1, 1,
  ],
  mall: [
    2, 1, 1, 1, 1, 2, 4, 8, 14, 26, 44, 60, 72, 78, 82, 85, 84, 78, 68, 52, 30, 14, 5, 2,
  ],
  school: [
    2, 1, 1, 1, 2, 5, 18, 65, 88, 82, 76, 80, 74, 72, 82, 68, 38, 20, 12, 8, 5, 3, 2, 2,
  ],
  park: [
    3, 2, 2, 2, 4, 12, 28, 42, 48, 52, 58, 62, 60, 56, 58, 66, 74, 72, 54, 32, 16, 8, 5, 4,
  ],
  gym: [
    6, 4, 3, 4, 10, 32, 68, 76, 58, 42, 36, 44, 52, 40, 38, 48, 72, 88, 84, 66, 42, 22, 12, 8,
  ],
  library: [
    1, 1, 1, 1, 1, 2, 4, 10, 26, 48, 64, 68, 62, 66, 72, 74, 66, 48, 32, 18, 8, 3, 1, 1,
  ],
  nightlife: [
    72, 54, 28, 10, 4, 2, 2, 2, 3, 4, 6, 10, 14, 16, 18, 22, 32, 48, 64, 78, 88, 94, 92, 84,
  ],
  transit: [
    8, 4, 3, 4, 10, 26, 58, 86, 92, 74, 52, 48, 54, 52, 56, 68, 84, 90, 78, 54, 36, 24, 16, 10,
  ],
};

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967295;
}

function formatHourLabel(hour: number): string {
  if (hour === 0) return "12a";
  if (hour < 12) return `${hour}a`;
  if (hour === 12) return "12p";
  return `${hour - 12}p`;
}

function formatHourRange(startHour: number, endHour: number): string {
  const fmt = (h: number) => {
    const norm = ((h % 24) + 24) % 24;
    if (norm === 0) return "12:00 AM";
    if (norm < 12) return `${norm}:00 AM`;
    if (norm === 12) return "12:00 PM";
    return `${norm - 12}:00 PM`;
  };
  return `${fmt(startHour)} – ${fmt(endHour)}`;
}

export function getCrowdTier(level: number): CrowdTier {
  if (level <= 30) return "quiet";
  if (level <= 55) return "moderate";
  if (level <= 78) return "busy";
  return "packed";
}

export function getCrowdColor(tier: CrowdTier): string {
  switch (tier) {
    case "quiet":
      return "#10B981"; // emerald-500
    case "moderate":
      return "#F59E0B"; // amber-500
    case "busy":
      return "#F97316"; // orange-500
    case "packed":
      return "#EF4444"; // red-500
  }
}

export function getCrowdLabel(tier: CrowdTier): string {
  switch (tier) {
    case "quiet":
      return "Low crowd";
    case "moderate":
      return "Moderate";
    case "busy":
      return "Peak hours";
    case "packed":
      return "Very busy";
  }
}

export function calculateDistanceKm(a: Coordinates, b: Coordinates): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const c =
    sinDLat * sinDLat +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      sinDLng *
      sinDLng;
  return R * 2 * Math.atan2(Math.sqrt(c), Math.sqrt(1 - c));
}

export function inferOpenNowByCategory(
  category: Exclude<PlaceCategory, "all">,
  now: Date = new Date()
): boolean {
  const hour = now.getHours();
  const day = now.getDay();
  const isWeekend = day === 0 || day === 6;

  switch (category) {
    case "coffee":
      return hour >= 6 && hour < 21;
    case "restaurant":
      return hour >= 10 && hour < 23;
    case "mall":
      return hour >= 9 && hour < 22;
    case "school":
      return !isWeekend && hour >= 7 && hour < 17;
    case "museum":
      return hour >= 9 && hour < 18;
    case "library":
      return hour >= 9 && hour < 20;
    case "gym":
      return hour >= 5 && hour < 23;
    case "nightlife":
      return hour >= 17 || hour < 2;
    case "park":
    case "transit":
    case "attraction":
      return hour >= 6 && hour < 23;
  }
}

export function estimateCrowdForPlace(params: {
  id: string;
  category: Exclude<PlaceCategory, "all">;
  rating?: number;
  userRatingCount?: number;
  isOpenNow?: boolean;
  now?: Date;
}): {
  crowdLevel: number;
  crowdTier: CrowdTier;
  estimatedWaitMins: number;
  hourlyForecast: HourlyCrowdPoint[];
  quietestWindow: string;
} {
  const now = params.now ?? new Date();
  const currentHour = now.getHours();
  const day = now.getDay(); // 0 Sun, 6 Sat
  const isWeekend = day === 0 || day === 6;

  const baseCurve = CATEGORY_CURVES[params.category];
  const seed = hashString(params.id); // 0..1 unique personality per venue

  // Popularity factor from Google rating & review volume
  const reviewBoost = params.userRatingCount
    ? Math.min(18, Math.log10(Math.max(10, params.userRatingCount)) * 4.5 - 4)
    : 4;
  const ratingBoost = params.rating ? (params.rating - 4.0) * 6 : 0;

  // Venue-specific offset (-24 to +20) so nearby venues visibly differ (quiet gems vs hotspots)
  const venueOffset = (seed - 0.52) * 44;

  // Weekend adjustment
  const weekendDelta =
    params.category === "school"
      ? isWeekend
        ? -45
        : 6
      : params.category === "transit"
        ? isWeekend
          ? -18
          : 8
        : params.category === "mall" ||
            params.category === "park" ||
            params.category === "restaurant" ||
            params.category === "attraction" ||
            params.category === "museum" ||
            params.category === "nightlife"
          ? isWeekend
            ? 14
            : 0
          : 0;

  const hourlyForecast: HourlyCrowdPoint[] = baseCurve.map((base, hour) => {
    const wave = Math.sin((hour + seed * 10) * 0.7) * 5;
    const raw = base + venueOffset + reviewBoost + ratingBoost + weekendDelta + wave;
    const level = Math.max(3, Math.min(98, Math.round(raw)));
    return {
      hour,
      label: formatHourLabel(hour),
      level,
    };
  });

  let crowdLevel = hourlyForecast[currentHour].level;
  if (params.isOpenNow === false) {
    crowdLevel = Math.max(2, Math.round(crowdLevel * 0.08));
  }

  const crowdTier = getCrowdTier(crowdLevel);
  const estimatedWaitMins =
    crowdTier === "quiet"
      ? 0
      : crowdTier === "moderate"
        ? Math.round((crowdLevel - 30) * 0.25)
        : crowdTier === "busy"
          ? Math.round(6 + (crowdLevel - 55) * 0.45)
          : Math.round(18 + (crowdLevel - 78) * 0.7);

  // Find quietest 2-hour daytime window (between 7am and 9pm)
  let bestStart = 14;
  let bestSum = Infinity;
  for (let h = 7; h <= 20; h++) {
    const pairSum = hourlyForecast[h].level + hourlyForecast[(h + 1) % 24].level;
    if (pairSum < bestSum) {
      bestSum = pairSum;
      bestStart = h;
    }
  }

  return {
    crowdLevel,
    crowdTier,
    estimatedWaitMins,
    hourlyForecast,
    quietestWindow: formatHourRange(bestStart, bestStart + 2),
  };
}

export function calculateIntrovertScore(place: PlaceTraffic): number {
  // Quietness contributes up to 60 points (lower crowd = higher score)
  const quietPoints = Math.max(0, 100 - place.crowdLevel) * 0.6;
  // High Google rating contributes up to 35 points (4.0 -> 14, 4.5 -> 24.5, 5.0 -> 35)
  const rating = place.rating ?? 4.2;
  const ratingPoints = Math.max(0, Math.min(5, rating) - 3.3) * (35 / 1.7);
  // Subtle hidden-gem bonus (+5) for places that aren't mega-crowded tourist traps
  const gemBonus =
    place.userRatingCount !== undefined &&
    place.userRatingCount >= 25 &&
    place.userRatingCount <= 1500
      ? 5
      : 0;
  return Math.max(1, Math.min(99, Math.round(quietPoints + ratingPoints + gemBonus)));
}

export function calculateExtrovertScore(place: PlaceTraffic): number {
  // Lively crowd energy contributes up to 55 points (higher crowd = higher score)
  const energyPoints = Math.min(100, place.crowdLevel) * 0.55;
  // High Google rating contributes up to 35 points
  const rating = place.rating ?? 4.2;
  const ratingPoints = Math.max(0, Math.min(5, rating) - 3.3) * (35 / 1.7);
  // Social popularity bonus (+10) for busy, well-known or group-friendly spots
  const socialBonus =
    (place.goodForGroups ? 5 : 0) +
    (place.userRatingCount !== undefined && place.userRatingCount >= 500 ? 5 : 0);
  return Math.max(
    1,
    Math.min(99, Math.round(energyPoints + ratingPoints + socialBonus))
  );
}

export function sortAndFilterPlaces(
  places: PlaceTraffic[],
  preference: CrowdPreference,
  maxCrowdFilter: number | null,
  vibeMode: VibeMode = "none",
  extrovertMinCrowd = 50
): PlaceTraffic[] {
  let filtered = places.map((p) => ({
    ...p,
    introvertScore: calculateIntrovertScore(p),
    extrovertScore: calculateExtrovertScore(p),
  }));

  if (vibeMode === "introvert") {
    // Introverts mode: quiet spots (not a lot of people) that are highly rated on Google Maps
    const hasRatings = filtered.some((p) => p.rating !== undefined);
    const strict = filtered.filter(
      (p) => p.crowdLevel <= 45 && (!hasRatings || (p.rating ?? 0) >= 4.4)
    );
    filtered =
      strict.length > 0
        ? strict
        : filtered.filter((p) => !hasRatings || (p.rating ?? 0) >= 4.2);

    filtered.sort(
      (a, b) => (b.introvertScore ?? 0) - (a.introvertScore ?? 0)
    );
    return filtered;
  }

  if (vibeMode === "extrovert") {
    // Extroverts mode: find anything at or above the user's chosen crowd percentage
    filtered = filtered.filter((p) => p.crowdLevel >= extrovertMinCrowd);
    filtered.sort(
      (a, b) => (b.extrovertScore ?? 0) - (a.extrovertScore ?? 0)
    );
    return filtered;
  }

  if (maxCrowdFilter !== null) {
    filtered = filtered.filter((p) => p.crowdLevel <= maxCrowdFilter);
  }

  const copy = [...filtered];
  if (preference === "quiet") {
    copy.sort((a, b) => a.crowdLevel - b.crowdLevel);
  } else if (preference === "lively") {
    copy.sort((a, b) => b.crowdLevel - a.crowdLevel);
  } else {
    // Balanced: prefer moderate (around 45%) and closer distance
    copy.sort((a, b) => {
      const scoreA = Math.abs(a.crowdLevel - 45) + a.distanceKm * 5;
      const scoreB = Math.abs(b.crowdLevel - 45) + b.distanceKm * 5;
      return scoreA - scoreB;
    });
  }
  return copy;
}

export interface BellCurveStats {
  mean: number;
  stdDev: number;
  /** Threshold above which a bar exceeds +1 standard deviation of the bell curve (introverts should avoid). */
  upperDeviationThreshold: number;
}

export function computeHourlyBellCurveStats(
  points: HourlyCrowdPoint[]
): BellCurveStats {
  const active = points.filter((p) => p.level > 0);
  if (active.length === 0) {
    return { mean: 40, stdDev: 15, upperDeviationThreshold: 55 };
  }
  const mean =
    active.reduce((sum, p) => sum + p.level, 0) / active.length;
  const variance =
    active.reduce((sum, p) => sum + (p.level - mean) ** 2, 0) / active.length;
  const stdDev = Math.sqrt(variance);
  const upperDeviationThreshold = Math.min(
    92,
    Math.max(35, Math.round(mean + stdDev))
  );
  return {
    mean: Math.round(mean),
    stdDev: Math.round(stdDev),
    upperDeviationThreshold,
  };
}
