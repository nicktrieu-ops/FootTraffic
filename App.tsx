import "./global.css";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  StatusBar,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import * as Location from "./src/services/native/locationShim";
import { Feather } from "@expo/vector-icons";
import { initCapacitorShell } from "./src/services/native/capacitor";
import { AdBanner } from "./src/components/AdBanner";
import { AdminDashboard } from "./src/components/AdminDashboard";
import { AuthModal } from "./src/components/AuthModal";
import { CrowdPreferenceBar } from "./src/components/CrowdPreferenceBar";
import {
  AuthUser,
  isAdminUser,
  signOutUser,
  subscribeToAuthState,
} from "./src/services/firebaseAuth";
import { LiveCrowdCard } from "./src/components/LiveCrowdCard";
import { PaywallModal } from "./src/components/PaywallModal";
import { PlaceDetailSheet } from "./src/components/PlaceDetailSheet";
import { PlaceListDrawer } from "./src/components/PlaceListDrawer";
import { ProfileMenuDrawer } from "./src/components/ProfileMenuDrawer";
import {
  INTROVERT_SPOT_SHORTCUTS,
  IntrovertSpotShortcut,
} from "./src/constants/introvertSpots";
import { SavedListsPanel } from "./src/components/SavedListsPanel";
import { SaveToListModal } from "./src/components/SaveToListModal";
import {
  CategoryChipsRow,
  SearchBarPill,
  SearchHeader,
} from "./src/components/SearchHeader";
import { TrafficMap } from "./src/components/TrafficMap";
import { setAnalyticsCity, trackEvent } from "./src/services/analytics";
import {
  getLiveTrafficViaProxy,
  isBackendProxyConfigured,
  LiveTrafficResponse,
  ProxyVenue,
  searchVenuesViaProxy,
} from "./src/services/backendProxy";
import {
  CommunityReportsMap,
  crowdStatusToLevel,
  getOrCreateUserId,
  loadCommunityReports,
  loadUserTier,
  persistCommunityReports,
  persistUserTier,
} from "./src/services/communityReports";
import {
  calculateDistanceKm,
  estimateCrowdForPlace,
  getCrowdTier,
  inferOpenNowByCategory,
  sortAndFilterPlaces,
} from "./src/services/crowdEngine";
import {
  DEFAULT_CENTER,
  detectIpLocation,
  fetchOsmPlacesTraffic,
  geocodeLocation,
  getDemoPlacesTraffic,
} from "./src/services/googlePlaces";
import {
  checkProEntitlement,
  FREE_MAX_SAVED_VENUES,
  initializeRevenueCat,
} from "./src/services/monetization";
import {
  createSavedList,
  getAllSavedMarkers,
  getSavedPlaceIds,
  loadSavedLists,
  persistSavedLists,
  toSavedPlaceItem,
} from "./src/services/savedListsStorage";
import {
  CommunityCrowdStatus,
  Coordinates,
  CrowdPreference,
  PlaceCategory,
  PlaceTraffic,
  UserTier,
  VibeMode,
} from "./src/types/place";
import {
  MarkerIconType,
  SavedList,
  SavedMapMarker,
  SavedPlaceItem,
} from "./src/types/savedList";

function mapProxyVenuesToTraffic(
  venues: ProxyVenue[],
  center: Coordinates
): PlaceTraffic[] {
  return venues.map((v) => {
    const inferredOpen = inferOpenNowByCategory(v.category);
    const crowd = estimateCrowdForPlace({
      id: v.id,
      category: v.category,
      isOpenNow: inferredOpen,
    });
    return {
      id: v.id,
      name: v.name,
      category: v.category,
      address: v.address,
      lat: v.lat,
      lng: v.lng,
      isOpenNow: inferredOpen,
      distanceKm: calculateDistanceKm(center, { lat: v.lat, lng: v.lng }),
      source: "osm_proxy",
      googleMapsUri: v.googleMapsDeepLink,
      ...crowd,
    };
  });
}

interface FootTrafficScreenProps {
  authUser: AuthUser | null;
  isAdmin: boolean;
  onOpenLogin: (reason?: string) => void;
  onSignOut: () => void;
}

function FootTrafficScreen({
  authUser,
  isAdmin,
  onOpenLogin,
  onSignOut,
}: FootTrafficScreenProps) {
  const { width } = useWindowDimensions();
  const isWide = width >= 840;

  const userIdRef = useRef<string>(getOrCreateUserId());
  const [userTier, setUserTier] = useState<UserTier>(loadUserTier);
  const [center, setCenter] = useState<Coordinates>(DEFAULT_CENTER);
  const [areaLabel, setAreaLabel] = useState<string | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [category, setCategory] = useState<PlaceCategory>("all");
  const [preference, setPreference] = useState<CrowdPreference>("quiet");
  const [vibeMode, setVibeMode] = useState<VibeMode>("none");
  const [extrovertMinCrowd, setExtrovertMinCrowd] = useState<number>(50);
  const [showHeatmap, setShowHeatmap] = useState<boolean>(true);
  const [rawPlaces, setRawPlaces] = useState<PlaceTraffic[]>([]);
  const [communityReports, setCommunityReports] = useState<CommunityReportsMap>(
    loadCommunityReports
  );
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [selectedSavedOverride, setSelectedSavedOverride] =
    useState<PlaceTraffic | null>(null);
  const [mobileViewMode, setMobileViewMode] = useState<
    "map" | "list" | "saved"
  >("map");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [checkingLiveId, setCheckingLiveId] = useState<string | null>(null);
  const [crowdCard, setCrowdCard] = useState<{
    place: PlaceTraffic;
    data: LiveTrafficResponse | null;
    notice: string | null;
  } | null>(null);
  const [quietNowSort, setQuietNowSort] = useState(false);
  const [paywallOpen, setPaywallOpen] = useState<boolean>(false);
  const [paywallReason, setPaywallReason] = useState<string | null>(null);
  const [pendingLiveAfterUpgrade, setPendingLiveAfterUpgrade] =
    useState<PlaceTraffic | null>(null);
  const [searchPin, setSearchPin] = useState<Coordinates | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [sidebarTab, setSidebarTab] = useState<"explore" | "saved">("explore");
  const [profileMenuOpen, setProfileMenuOpen] = useState<boolean>(false);
  const [savedLists, setSavedLists] = useState<SavedList[]>(loadSavedLists);
  const [activeSavedListId, setActiveSavedListId] = useState<string | null>(
    null
  );
  const [saveModalPlace, setSaveModalPlace] = useState<PlaceTraffic | null>(
    null
  );
  const pendingRegionRef = useRef<Coordinates>(DEFAULT_CENTER);

  // Initialize RevenueCat SDK on native iOS/Android and sync active Pro entitlement
  useEffect(() => {
    let active = true;
    (async () => {
      void initCapacitorShell();
      await initializeRevenueCat(userIdRef.current);
      const isPro = await checkProEntitlement();
      if (active && isPro) {
        setUserTier("pro");
        persistUserTier("pro");
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  /**
   * Zero-waste venue discovery:
   * - Calls server-side /search-venues (7-day geohash cache + free OSM Overpass) when configured.
   * - Falls back to free OSM Overpass / cached local demo data.
   * - NEVER triggers paid Google Places API calls.
   */
  const loadFreeVenues = useCallback(
    async (opts?: {
      targetCenter?: Coordinates;
      query?: string;
      cat?: PlaceCategory;
      isNewSearch?: boolean;
      overrideLabel?: string;
      fromMapClick?: boolean;
      radiusMeters?: number;
    }) => {
      let targetCenter = opts?.targetCenter ?? center;
      const q = (opts?.query ?? searchQuery).trim();
      const cat = opts?.cat ?? category;
      let label = opts?.overrideLabel ?? areaLabel;
      const radius = opts?.radiusMeters ?? (opts?.fromMapClick ? 1800 : 2500);

      if (opts?.isNewSearch && q.length > 0) {
        setIsLoading(true);
        const geo = await geocodeLocation(q);
        if (geo) {
          targetCenter = geo.coords;
          label = geo.label;
          setCenter(geo.coords);
          setAreaLabel(geo.label);
        }
      }

      // 1. Prefer server-side /search-venues proxy (7-day geohash cache + free OSM)
      if (isBackendProxyConfigured()) {
        setIsLoading(true);
        try {
          const res = await searchVenuesViaProxy({
            lat: targetCenter.lat,
            lng: targetCenter.lng,
            radius,
            category: cat,
          });
          setIsLoading(false);
          if (res.venues.length > 0) {
            setRawPlaces(mapProxyVenuesToTraffic(res.venues, targetCenter));
            return;
          }
        } catch {
          setIsLoading(false);
        }
      }

      // 2. Direct free OpenStreetMap Overpass fallback when proxy isn't configured
      const distFromDefault = calculateDistanceKm(DEFAULT_CENTER, targetCenter);
      if (
        opts?.fromMapClick ||
        opts?.isNewSearch ||
        opts?.radiusMeters !== undefined ||
        distFromDefault > 5
      ) {
        setIsLoading(true);
        const osmPlaces = await fetchOsmPlacesTraffic({
          center: targetCenter,
          category: cat,
          radiusMeters: radius,
          locationLabel: label,
        });
        setIsLoading(false);
        if (osmPlaces.length > 0) {
          setRawPlaces(osmPlaces);
          return;
        }
      }

      setIsLoading(false);
      setRawPlaces(
        getDemoPlacesTraffic({
          center: targetCenter,
          category: cat,
          searchQuery: q,
          locationLabel: label,
        })
      );
    },
    [center, searchQuery, category, areaLabel]
  );

  // Startup: auto-detect city via GPS or IP using free venue discovery only
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === "granted") {
          const pos = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          });
          if (!active) return;
          const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          setCenter(next);
          setAreaLabel("Your Location");
          loadFreeVenues({ targetCenter: next, overrideLabel: "Your Location" });
          return;
        }
      } catch {
        // Fall through to IP geolocation
      }

      const ipLoc = await detectIpLocation();
      if (!active) return;
      if (ipLoc) {
        setCenter(ipLoc.coords);
        setAreaLabel(ipLoc.label);
        setAnalyticsCity(ipLoc.label);
        trackEvent("app_opened", { city: ipLoc.label });
        loadFreeVenues({ targetCenter: ipLoc.coords, overrideLabel: ipLoc.label });
      } else {
        trackEvent("app_opened", { city: "San Francisco" });
        loadFreeVenues();
      }
    })();

    return () => {
      active = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    loadFreeVenues();
  }, [category]); // eslint-disable-line react-hooks/exhaustive-deps

  // Merge community reports into venues before sorting/filtering
  const enrichedPlaces = useMemo(() => {
    return rawPlaces.map((p) => {
      const report = communityReports[p.id];
      if (!report) return p;
      const reportedLevel = p.liveTrafficVerified
        ? p.crowdLevel
        : crowdStatusToLevel(report.status);
      return {
        ...p,
        communityStatus: report.status,
        communityReportCount: report.count,
        crowdLevel: reportedLevel,
        crowdTier: getCrowdTier(reportedLevel),
      };
    });
  }, [rawPlaces, communityReports]);

  const displayedPlaces = useMemo(() => {
    const sorted = sortAndFilterPlaces(
      enrichedPlaces,
      preference,
      null,
      vibeMode,
      extrovertMinCrowd
    );
    // Pro: "Sort by Quietest Right Now"
    return quietNowSort
      ? [...sorted].sort((a, b) => a.crowdLevel - b.crowdLevel)
      : sorted;
  }, [enrichedPlaces, preference, vibeMode, extrovertMinCrowd, quietNowSort]);

  const selectedPlace = useMemo(() => {
    const fromDisplayed = displayedPlaces.find((p) => p.id === selectedPlaceId);
    if (fromDisplayed) return fromDisplayed;
    if (selectedSavedOverride && selectedSavedOverride.id === selectedPlaceId) {
      const report = communityReports[selectedSavedOverride.id];
      if (!report) return selectedSavedOverride;
      return {
        ...selectedSavedOverride,
        communityStatus: report.status,
        communityReportCount: report.count,
      };
    }
    return null;
  }, [displayedPlaces, selectedPlaceId, selectedSavedOverride, communityReports]);

  const savedMarkers = useMemo(
    () => getAllSavedMarkers(savedLists),
    [savedLists]
  );
  const savedPlaceIds = useMemo(
    () => getSavedPlaceIds(savedLists),
    [savedLists]
  );

  const openPaywall = useCallback(
    (reason?: string, pendingPlace?: PlaceTraffic | null) => {
      trackEvent("paywall_opened", { reason: reason ?? "manual" });
      setPaywallReason(reason ?? null);
      setPendingLiveAfterUpgrade(pendingPlace ?? null);
      setPaywallOpen(true);
    },
    []
  );

  const handleSelectIntrovertSpot = useCallback(
    (spot: IntrovertSpotShortcut) => {
      trackEvent("introvert_spot_selected", { spot: spot.id });
      setSidebarTab("explore");
      setSidebarOpen(true);
      setVibeMode("introvert");
      setCategory(spot.category);
      setSearchQuery(spot.searchTerm ?? "");
      setSelectedPlaceId(null);
      setSelectedSavedOverride(null);
      if (!isWide) setMobileViewMode("list");
      loadFreeVenues({ cat: spot.category, query: "", targetCenter: center });
    },
    [center, isWide, loadFreeVenues]
  );

  const handleTierPillPress = () => {
    if (userTier === "free") {
      openPaywall("Upgrade to FootTraffic Pro for ad-free browsing, 120 live checks/month, and unlimited saved venues.");
    } else {
      // Allow toggling back to Free during testing
      setUserTier("free");
      persistUserTier("free");
    }
  };

  const handlePressSavePlace = useCallback(
    (place: PlaceTraffic) => {
      const alreadySaved = savedPlaceIds.has(place.id);
      if (
        !alreadySaved &&
        userTier === "free" &&
        savedPlaceIds.size >= FREE_MAX_SAVED_VENUES
      ) {
        openPaywall(
          `Free tier includes up to ${FREE_MAX_SAVED_VENUES} saved favorite venues. Upgrade to Pro for unlimited saved places & custom lists!`
        );
        return;
      }
      setSaveModalPlace(place);
    },
    [savedPlaceIds, userTier, openPaywall]
  );

  const handleReportCrowd = useCallback(
    (placeId: string, status: CommunityCrowdStatus) => {
      trackEvent("crowd_reported", { venueId: placeId, status });
      setCommunityReports((prev) => {
        const existing = prev[placeId];
        const next: CommunityReportsMap = {
          ...prev,
          [placeId]: {
            status,
            reportedAt: Date.now(),
            count: (existing?.count ?? 0) + 1,
          },
        };
        persistCommunityReports(next);
        return next;
      });
    },
    []
  );

  /**
   * Explicit /get-live-traffic lookup (ONLY fires on explicit user tap).
   */
  const executeLiveTrafficLookup = useCallback(
    async (place: PlaceTraffic) => {
      setCheckingLiveId(place.id);
      try {
        if (isBackendProxyConfigured()) {
          const res = await getLiveTrafficViaProxy({
            venueId: place.id,
            venueName: place.name,
            address: place.address,
            lat: place.lat,
            lng: place.lng,
            userId: userIdRef.current,
            category: place.category,
          });

          if (!res.ok) {
            // Free user out of checks -> calm Pro paywall
            if (loadUserTier() === "free") {
              openPaywall(res.quotaError.message);
              setPendingLiveAfterUpgrade(place);
            } else {
              setCrowdCard({ place, data: null, notice: res.quotaError.message });
            }
            return;
          }

          const live = res.data.traffic;
          const isLive = live.provider === "besttime_live";
          setRawPlaces((prev) =>
            prev.map((p) =>
              p.id === place.id
                ? {
                    ...p,
                    crowdLevel: live.crowdLevel,
                    crowdTier: live.crowdTier,
                    estimatedWaitMins: live.estimatedWaitMins,
                    hourlyForecast:
                      live.hourlyForecast.length > 0 ? live.hourlyForecast : p.hourlyForecast,
                    quietestWindow: live.quietestWindow || p.quietestWindow,
                    liveTrafficVerified: isLive,
                    liveTrafficUpdatedAt: res.data.updatedAt,
                  }
                : p
            )
          );
          setCrowdCard({ place, data: res.data, notice: null });
          return;
        }

        // No backend configured = Phase 1 ($0): community vibes + baseline, nothing spent
        setCrowdCard({ place, data: null, notice: null });
      } finally {
        setCheckingLiveId(null);
      }
    },
    [openPaywall]
  );

  const handleCheckLiveTraffic = useCallback(
    (place: PlaceTraffic) => {
      executeLiveTrafficLookup(place);
    },
    [executeLiveTrafficLookup]
  );

  const handleSortQuietNow = useCallback(() => {
    if (userTier === "free") {
      openPaywall("Sorting by what's quietest right now is a Pro feature.");
      return;
    }
    setQuietNowSort((v) => !v);
  }, [userTier, openPaywall]);

  const handleSuccessPro = useCallback(() => {
    setUserTier("pro");
    persistUserTier("pro");
    setPaywallOpen(false);
    setPaywallReason(null);
    if (pendingLiveAfterUpgrade) {
      const target = pendingLiveAfterUpgrade;
      setPendingLiveAfterUpgrade(null);
      executeLiveTrafficLookup(target);
    }
  }, [pendingLiveAfterUpgrade, executeLiveTrafficLookup]);

  // Saved lists handlers
  const updateSavedLists = useCallback(
    (updater: (prev: SavedList[]) => SavedList[]) => {
      setSavedLists((prev) => {
        const next = updater(prev);
        persistSavedLists(next);
        return next;
      });
    },
    []
  );

  const handleCreateList = useCallback(
    (name: string, icon: MarkerIconType, color: string) => {
      const created = createSavedList(name, icon, color);
      updateSavedLists((prev) => [...prev, created]);
    },
    [updateSavedLists]
  );

  const handleDeleteList = useCallback(
    (listId: string) => {
      updateSavedLists((prev) => prev.filter((l) => l.id !== listId));
      if (activeSavedListId === listId) setActiveSavedListId(null);
    },
    [updateSavedLists, activeSavedListId]
  );

  const handleTogglePlaceInList = useCallback(
    (listId: string, place: PlaceTraffic) => {
      updateSavedLists((prev) =>
        prev.map((l) => {
          if (l.id !== listId) return l;
          const exists = l.places.some((p) => p.id === place.id);
          return {
            ...l,
            places: exists
              ? l.places.filter((p) => p.id !== place.id)
              : [toSavedPlaceItem(place), ...l.places],
          };
        })
      );
    },
    [updateSavedLists]
  );

  const handleCreateListAndSave = useCallback(
    (
      name: string,
      icon: MarkerIconType,
      color: string,
      place: PlaceTraffic
    ) => {
      const created = createSavedList(name, icon, color);
      created.places = [toSavedPlaceItem(place)];
      updateSavedLists((prev) => [...prev, created]);
    },
    [updateSavedLists]
  );

  const handleRemovePlaceFromList = useCallback(
    (listId: string, placeId: string) => {
      updateSavedLists((prev) =>
        prev.map((l) =>
          l.id === listId
            ? { ...l, places: l.places.filter((p) => p.id !== placeId) }
            : l
        )
      );
    },
    [updateSavedLists]
  );

  const handleSelectSavedItem = useCallback(
    (item: SavedPlaceItem) => {
      const existing = displayedPlaces.find((p) => p.id === item.id);
      if (existing) {
        setSelectedSavedOverride(null);
        setSelectedPlaceId(existing.id);
      } else {
        const inferredOpen = inferOpenNowByCategory(item.category);
        const crowd = estimateCrowdForPlace({
          id: item.id,
          category: item.category,
          rating: item.rating,
          userRatingCount: item.userRatingCount,
          isOpenNow: inferredOpen,
        });
        const rebuilt: PlaceTraffic = {
          id: item.id,
          name: item.name,
          category: item.category,
          address: item.address,
          lat: item.lat,
          lng: item.lng,
          rating: item.rating,
          userRatingCount: item.userRatingCount,
          isOpenNow: inferredOpen,
          distanceKm: calculateDistanceKm(center, {
            lat: item.lat,
            lng: item.lng,
          }),
          source: "osm_proxy",
          googleMapsUri: item.googleMapsUri,
          ...crowd,
        };
        setSelectedSavedOverride(rebuilt);
        setSelectedPlaceId(rebuilt.id);
      }
      setCenter({ lat: item.lat, lng: item.lng });
      if (!isWide) setMobileViewMode("map");
    },
    [displayedPlaces, center, isWide]
  );

  const handleSelectSavedMarker = useCallback(
    (marker: SavedMapMarker) => {
      handleSelectSavedItem(marker.place);
    },
    [handleSelectSavedItem]
  );

  const handleLocateMe = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") return;
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      setCenter(next);
      setAreaLabel("Your Location");
      loadFreeVenues({ targetCenter: next, overrideLabel: "Your Location" });
    } catch {
      // Ignore if location unavailable
    }
  };

  const handleSelectPlace = (place: PlaceTraffic) => {
    setSelectedSavedOverride(null);
    setSelectedPlaceId(place.id);
    setCenter({ lat: place.lat, lng: place.lng });
    if (!isWide) setMobileViewMode("map");
  };

  // Track map center on pan WITHOUT triggering any paid API calls
  const handleRegionChange = useCallback((coords: Coordinates) => {
    pendingRegionRef.current = coords;
  }, []);

  // Explicit "Search This Area" button tap -> calls /search-venues (free OSM + 7-day cache)
  const handleSearchThisArea = () => {
    const next = pendingRegionRef.current;
    setSearchPin(null);
    setCenter(next);
    setAreaLabel(undefined);
    loadFreeVenues({ targetCenter: next, query: "", overrideLabel: undefined });
  };

  // "Near Me" button -> searches close by (900m) around clicked spot or user's live geolocation
  const handleNearMe = useCallback(async () => {
    setSelectedPlaceId(null);
    setSelectedSavedOverride(null);

    if (searchPin) {
      setCenter(searchPin);
      setAreaLabel("near clicked spot");
      loadFreeVenues({
        targetCenter: searchPin,
        query: "",
        overrideLabel: "near clicked spot",
        fromMapClick: true,
        radiusMeters: 900,
      });
      return;
    }

    let target: Coordinates | null = null;
    let label = "Your Location";

    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === "granted") {
        const pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        target = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      }
    } catch {
      // Fall back to IP geolocation
    }

    if (!target) {
      const ipLoc = await detectIpLocation();
      if (ipLoc) {
        target = ipLoc.coords;
        label = ipLoc.label;
      }
    }

    const finalCoords = target ?? center;
    setSearchPin(finalCoords);
    setCenter(finalCoords);
    setAreaLabel(label);
    loadFreeVenues({
      targetCenter: finalCoords,
      query: "",
      overrideLabel: label,
      fromMapClick: true,
      radiusMeters: 900,
    });
  }, [searchPin, center, loadFreeVenues]);

  const handleMapClick = useCallback(
    (coords: Coordinates) => {
      setSearchPin(coords);
      setCenter(coords);
      setSelectedPlaceId(null);
      setSelectedSavedOverride(null);
      setAreaLabel("selected area");
      loadFreeVenues({
        targetCenter: coords,
        query: "",
        overrideLabel: "selected area",
        fromMapClick: true,
      });
    },
    [loadFreeVenues]
  );

  return (
    <SafeAreaView className="flex-1 bg-white" edges={["top", "left", "right"]}>
      <StatusBar barStyle="dark-content" />

      <View className="flex-1 flex-row">
        {/* Google Maps Style Slim Navigation Rail (Desktop/Tablet) */}
        {isWide && (
          <View className="w-[68px] bg-[#f8fafd] border-r border-slate-200/80 items-center pt-4 gap-4 z-30">
            <Pressable
              onPress={() => setProfileMenuOpen(true)}
              className="w-10 h-10 rounded-full items-center justify-center active:bg-slate-200"
              accessibilityLabel="Open menu and profile"
            >
              <Feather name="menu" size={22} color="#5f6368" />
            </Pressable>
            <Pressable
              onPress={() => {
                setSidebarTab("explore");
                setSidebarOpen(true);
              }}
              className="items-center w-full"
              accessibilityLabel="Explore places"
            >
              <View
                className={`w-12 h-8 rounded-full items-center justify-center ${
                  sidebarTab === "explore" && sidebarOpen
                    ? "bg-[#c2e7ff]"
                    : "bg-transparent"
                }`}
              >
                <Feather
                  name="compass"
                  size={18}
                  color={
                    sidebarTab === "explore" && sidebarOpen
                      ? "#004a77"
                      : "#5f6368"
                  }
                />
              </View>
              <Text
                className={`text-[11px] mt-1 ${
                  sidebarTab === "explore" && sidebarOpen
                    ? "font-semibold text-[#004a77]"
                    : "font-medium text-[#5f6368]"
                }`}
              >
                Explore
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                setSidebarTab("saved");
                setSidebarOpen(true);
              }}
              className="items-center w-full"
              accessibilityLabel="Saved lists"
            >
              <View
                className={`w-12 h-8 rounded-full items-center justify-center ${
                  sidebarTab === "saved" && sidebarOpen
                    ? "bg-[#c2e7ff]"
                    : "bg-transparent"
                }`}
              >
                <Feather
                  name="bookmark"
                  size={18}
                  color={
                    sidebarTab === "saved" && sidebarOpen
                      ? "#004a77"
                      : "#5f6368"
                  }
                />
              </View>
              <Text
                className={`text-[11px] mt-1 ${
                  sidebarTab === "saved" && sidebarOpen
                    ? "font-semibold text-[#004a77]"
                    : "font-medium text-[#5f6368]"
                }`}
              >
                Saved
              </Text>
            </Pressable>

            {/* Common introvert searches */}
            <View className="w-8 h-px bg-slate-200" />
            <ScrollView
              className="w-full flex-1"
              contentContainerStyle={{ alignItems: "center", gap: 14, paddingBottom: 16 }}
              showsVerticalScrollIndicator={false}
            >
              {INTROVERT_SPOT_SHORTCUTS.map((sc) => (
                <Pressable
                  key={sc.id}
                  onPress={() => handleSelectIntrovertSpot(sc)}
                  className="items-center w-full"
                  accessibilityLabel={sc.label}
                >
                  <View
                    className="w-10 h-10 rounded-full items-center justify-center"
                    style={{ backgroundColor: sc.bg }}
                  >
                    <Feather name={sc.icon} size={17} color={sc.color} />
                  </View>
                  <Text
                    className="text-[10px] mt-1 font-medium text-[#5f6368] text-center"
                    numberOfLines={1}
                  >
                    {sc.shortLabel}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Google Maps Style Collapsible Left Panel (Desktop/Tablet) */}
        {isWide && sidebarOpen && (
          <View
            className="w-[384px] border-r border-slate-200/80 bg-white flex-col z-20 relative"
            style={{
              shadowColor: "#000",
              shadowOpacity: 0.12,
              shadowRadius: 12,
              elevation: 6,
            }}
          >
            <View className="p-3.5 pb-2.5 bg-white">
              <SearchBarPill
                searchQuery={searchQuery}
                onChangeSearch={setSearchQuery}
                onSubmitSearch={() => {
                  setSearchPin(null);
                  setSidebarTab("explore");
                  loadFreeVenues({ isNewSearch: true });
                }}
                onLocateMe={handleLocateMe}
                userTier={userTier}
                onToggleTier={handleTierPillPress}
                isLoading={isLoading}
              />
            </View>

            {sidebarTab === "saved" ? (
              <SavedListsPanel
                lists={savedLists}
                activeListId={activeSavedListId}
                onSelectList={setActiveSavedListId}
                onCreateList={handleCreateList}
                onDeleteList={handleDeleteList}
                onSelectSavedPlace={handleSelectSavedItem}
                onRemovePlaceFromList={handleRemovePlaceFromList}
                onSelectIntrovertSpot={handleSelectIntrovertSpot}
              />
            ) : (
              <>
                <View className="px-3.5 pb-3 border-b border-slate-100">
                  <CrowdPreferenceBar
                    preference={preference}
                    onChangePreference={setPreference}
                    vibeMode={vibeMode}
                    onChangeVibeMode={setVibeMode}
                    extrovertMinCrowd={extrovertMinCrowd}
                    onChangeExtrovertMinCrowd={setExtrovertMinCrowd}
                    wrap
                  />
                </View>

                <PlaceListDrawer
                showAds={userTier === "free"}
                onPressRemoveAds={() => openPaywall("Go 100% ad-free with FootTraffic Pro.")}
                quietNowActive={quietNowSort}
                onPressSortQuietNow={handleSortQuietNow}
                  places={displayedPlaces}
                  selectedPlaceId={selectedPlaceId}
                  preference={preference}
                  vibeMode={vibeMode}
                  extrovertMinCrowd={extrovertMinCrowd}
                  savedPlaceIds={savedPlaceIds}
                  checkingLiveId={checkingLiveId}
                  onSelectPlace={handleSelectPlace}
                  onReportCrowd={handleReportCrowd}
                  onCheckLiveTraffic={handleCheckLiveTraffic}
                />

                <AdBanner
                  visible={userTier === "free"}
                  onPressRemoveAds={() =>
                    openPaywall("Go 100% ad-free with FootTraffic Pro.")
                  }
                />
              </>
            )}
          </View>
        )}

        {/* Main Map + Floating Controls (Free OpenStreetMap / Native Tiles) */}
        <View className="flex-1 relative">
          {(isWide || mobileViewMode === "map") && (
            <TrafficMap
              center={center}
              places={displayedPlaces}
              selectedPlaceId={selectedPlaceId}
              showHeatmap={showHeatmap}
              searchPin={searchPin}
              savedMarkers={savedMarkers}
              onSelectPlace={handleSelectPlace}
              onSelectSavedMarker={handleSelectSavedMarker}
              onRegionChange={handleRegionChange}
              onMapClick={handleMapClick}
            />
          )}

          {/* Left-edge collapse/expand notch tab */}
          {isWide && (
            <Pressable
              onPress={() => setSidebarOpen((o) => !o)}
              className="absolute left-0 top-1/2 -mt-6 z-30 w-6 h-12 bg-white rounded-r-lg items-center justify-center border border-l-0 border-slate-200/80"
              style={{
                shadowColor: "#000",
                shadowOpacity: 0.14,
                shadowRadius: 5,
                shadowOffset: { width: 1, height: 0 },
                elevation: 4,
              }}
              accessibilityLabel={
                sidebarOpen ? "Collapse side panel" : "Expand side panel"
              }
            >
              <Feather
                name={sidebarOpen ? "chevron-left" : "chevron-right"}
                size={15}
                color="#5f6368"
              />
            </Pressable>
          )}

          {!isWide && mobileViewMode === "list" && (
            <View className="flex-1 pt-36">
              <PlaceListDrawer
                showAds={userTier === "free"}
                onPressRemoveAds={() => openPaywall("Go 100% ad-free with FootTraffic Pro.")}
                quietNowActive={quietNowSort}
                onPressSortQuietNow={handleSortQuietNow}
                places={displayedPlaces}
                selectedPlaceId={selectedPlaceId}
                preference={preference}
                vibeMode={vibeMode}
                extrovertMinCrowd={extrovertMinCrowd}
                savedPlaceIds={savedPlaceIds}
                checkingLiveId={checkingLiveId}
                onSelectPlace={handleSelectPlace}
                onReportCrowd={handleReportCrowd}
                onCheckLiveTraffic={handleCheckLiveTraffic}
              />
              <AdBanner
                visible={userTier === "free"}
                onPressRemoveAds={() =>
                  openPaywall("Go 100% ad-free with FootTraffic Pro.")
                }
              />
            </View>
          )}

          {!isWide && mobileViewMode === "saved" && (
            <View className="flex-1 pt-20">
              <SavedListsPanel
                lists={savedLists}
                activeListId={activeSavedListId}
                onSelectList={setActiveSavedListId}
                onCreateList={handleCreateList}
                onDeleteList={handleDeleteList}
                onSelectSavedPlace={handleSelectSavedItem}
                onRemovePlaceFromList={handleRemovePlaceFromList}
                onSelectIntrovertSpot={handleSelectIntrovertSpot}
              />
            </View>
          )}

          {/* Floating Top Controls + "Search This Area" Button (/search-venues) */}
          {isWide ? (
            <View
              className="absolute top-3 left-3 right-4 z-30 gap-2"
              pointerEvents="box-none"
            >
              <View
                className="flex-row items-center gap-3"
                pointerEvents="box-none"
              >
                {!sidebarOpen && (
                  <View className="w-[340px]">
                    <SearchBarPill
                      searchQuery={searchQuery}
                      onChangeSearch={setSearchQuery}
                      onSubmitSearch={() => {
                        setSearchPin(null);
                        setSidebarTab("explore");
                        setSidebarOpen(true);
                        loadFreeVenues({ isNewSearch: true });
                      }}
                      onLocateMe={handleLocateMe}
                      userTier={userTier}
                      onToggleTier={handleTierPillPress}
                      isLoading={isLoading}
                    />
                  </View>
                )}

                <View className="flex-1" pointerEvents="box-none">
                  <CategoryChipsRow
                    selectedCategory={category}
                    onSelectCategory={(cat) => {
                      setCategory(cat);
                      setSelectedPlaceId(null);
                    }}
                  />
                </View>
              </View>

              <View
                className="self-center flex-row items-center gap-2"
                pointerEvents="box-none"
              >
                <Pressable
                  onPress={handleNearMe}
                  className="bg-[#1a73e8] active:bg-[#1557b0] px-4 py-2 rounded-full flex-row items-center"
                  style={{
                    shadowColor: "#000",
                    shadowOpacity: 0.18,
                    shadowRadius: 8,
                    elevation: 4,
                  }}
                  accessibilityLabel="Search places near me or clicked location"
                >
                  <Feather name="navigation" size={12} color="#ffffff" />
                  <Text className="text-xs font-semibold text-white ml-1.5">
                    Near Me
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handleSearchThisArea}
                  className="bg-white px-4 py-2 rounded-full flex-row items-center"
                  style={{
                    shadowColor: "#000",
                    shadowOpacity: 0.16,
                    shadowRadius: 8,
                    elevation: 4,
                  }}
                >
                  <Feather name="search" size={12} color="#1a73e8" />
                  <Text className="text-xs font-semibold text-[#1a73e8] ml-1.5">
                    {isLoading ? "Searching area…" : "Search This Area"}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View
              className="absolute top-3 left-3 right-3 z-30 gap-2"
              pointerEvents="box-none"
            >
              <SearchHeader
                searchQuery={searchQuery}
                onChangeSearch={setSearchQuery}
                onSubmitSearch={() => {
                  setMobileViewMode("map");
                  loadFreeVenues({ isNewSearch: true });
                }}
                selectedCategory={category}
                onSelectCategory={(cat) => {
                  setCategory(cat);
                  setSelectedPlaceId(null);
                }}
                onLocateMe={handleLocateMe}
                userTier={userTier}
                onToggleTier={handleTierPillPress}
                isLoading={isLoading}
                showCategories={mobileViewMode !== "saved"}
              />
              {mobileViewMode !== "saved" && (
                <CrowdPreferenceBar
                  preference={preference}
                  onChangePreference={setPreference}
                  vibeMode={vibeMode}
                  onChangeVibeMode={setVibeMode}
                  extrovertMinCrowd={extrovertMinCrowd}
                  onChangeExtrovertMinCrowd={setExtrovertMinCrowd}
                />
              )}
              {mobileViewMode === "map" && (
                <View className="self-center flex-row items-center gap-2">
                  <Pressable
                    onPress={handleNearMe}
                    className="bg-[#1a73e8] active:bg-[#1557b0] px-3.5 py-2 rounded-full flex-row items-center shadow-md"
                    accessibilityLabel="Search places near me or clicked location"
                  >
                    <Feather name="navigation" size={12} color="#ffffff" />
                    <Text className="text-xs font-semibold text-white ml-1.5">
                      Near Me
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={handleSearchThisArea}
                    className="bg-white px-3.5 py-2 rounded-full flex-row items-center shadow-md"
                  >
                    <Feather name="search" size={12} color="#1a73e8" />
                    <Text className="text-xs font-semibold text-[#1a73e8] ml-1.5">
                      {isLoading ? "Searching area…" : "Search This Area"}
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>
          )}

          {/* Bottom-Left Layers Tile + Live Traffic Scale */}
          {(isWide || (mobileViewMode === "map" && !selectedPlace)) && (
            <View className="absolute bottom-5 left-4 z-20 flex-row items-end gap-2.5">
              <Pressable
                onPress={() => setShowHeatmap((v) => !v)}
                className={`w-14 h-14 rounded-xl bg-white p-1.5 items-center justify-center border-2 ${
                  showHeatmap ? "border-[#1a73e8]" : "border-white"
                }`}
                style={{
                  shadowColor: "#000",
                  shadowOpacity: 0.2,
                  shadowRadius: 6,
                  shadowOffset: { width: 0, height: 2 },
                  elevation: 5,
                }}
                accessibilityLabel="Toggle traffic heatmap layer"
              >
                <View
                  className={`w-full h-full rounded-lg items-center justify-center ${
                    showHeatmap ? "bg-[#e8f0fe]" : "bg-[#f1f3f4]"
                  }`}
                >
                  <Feather
                    name="layers"
                    size={16}
                    color={showHeatmap ? "#1a73e8" : "#5f6368"}
                  />
                  <Text
                    className={`text-[9px] font-semibold mt-0.5 ${
                      showHeatmap ? "text-[#1a73e8]" : "#5f6368"
                    }`}
                  >
                    Layers
                  </Text>
                </View>
              </Pressable>

              <View
                className="bg-white px-3 py-2 rounded-xl flex-row items-center gap-2"
                style={{
                  shadowColor: "#000",
                  shadowOpacity: 0.14,
                  shadowRadius: 6,
                  elevation: 4,
                }}
              >
                <Text className="text-[11px] font-medium text-[#3c4043]">
                  Live traffic
                </Text>
                <View className="flex-row items-center gap-1">
                  <Text className="text-[10px] text-[#70757a]">Low</Text>
                  <View className="w-3.5 h-1.5 rounded-l-full bg-[#10B981]" />
                  <View className="w-3.5 h-1.5 bg-[#F59E0B]" />
                  <View className="w-3.5 h-1.5 bg-[#F97316]" />
                  <View className="w-3.5 h-1.5 rounded-r-full bg-[#EF4444]" />
                  <Text className="text-[10px] text-[#70757a]">Busy</Text>
                </View>
              </View>
            </View>
          )}

          {/* Mobile Map / List / Saved Pills */}
          {!isWide && !selectedPlace && (
            <View className="absolute bottom-5 right-4 z-30 flex-row gap-2">
              <Pressable
                onPress={() =>
                  setMobileViewMode((m) => (m === "saved" ? "map" : "saved"))
                }
                className={`px-3.5 py-2.5 rounded-full shadow-lg flex-row items-center ${
                  mobileViewMode === "saved"
                    ? "bg-[#00796b]"
                    : "bg-white border border-slate-200"
                }`}
              >
                <Feather
                  name="bookmark"
                  size={14}
                  color={mobileViewMode === "saved" ? "#ffffff" : "#00796b"}
                />
                <Text
                  className={`text-xs font-medium ml-1.5 ${
                    mobileViewMode === "saved" ? "text-white" : "text-[#00796b]"
                  }`}
                >
                  Saved
                </Text>
              </Pressable>

              <Pressable
                onPress={() =>
                  setMobileViewMode((m) => (m === "map" ? "list" : "map"))
                }
                className="bg-[#1a73e8] px-4 py-2.5 rounded-full shadow-lg flex-row items-center"
              >
                <Feather
                  name={mobileViewMode === "map" ? "list" : "map"}
                  size={15}
                  color="#ffffff"
                />
                <Text className="text-white text-xs font-medium ml-1.5">
                  {mobileViewMode === "map"
                    ? `List (${displayedPlaces.length})`
                    : "Map"}
                </Text>
              </Pressable>
            </View>
          )}

          {/* Selected Place Detail Card */}
          {selectedPlace && (
            <View
              className={`absolute z-40 ${
                isWide
                  ? "bottom-5 right-5 w-[390px]"
                  : "bottom-0 left-0 right-0"
              }`}
            >
              <PlaceDetailSheet
                place={selectedPlace}
                isSaved={savedPlaceIds.has(selectedPlace.id)}
                extrovertMinCrowd={extrovertMinCrowd}
                isCheckingLive={checkingLiveId === selectedPlace.id}
                onReportCrowd={handleReportCrowd}
                onCheckLiveTraffic={handleCheckLiveTraffic}
                onPressSave={handlePressSavePlace}
                userTier={userTier}
                onRequestPaywall={(r) => openPaywall(r)}
                onClose={() => {
                  setSelectedPlaceId(null);
                  setSelectedSavedOverride(null);
                }}
              />
            </View>
          )}
        </View>
      </View>

      <SaveToListModal
        visible={saveModalPlace !== null}
        place={saveModalPlace}
        lists={savedLists}
        onTogglePlaceInList={handleTogglePlaceInList}
        onCreateListAndSave={handleCreateListAndSave}
        onClose={() => setSaveModalPlace(null)}
      />

      <LiveCrowdCard
        visible={crowdCard !== null}
        place={crowdCard?.place ?? null}
        data={crowdCard?.data}
        notice={crowdCard?.notice}
        onClose={() => setCrowdCard(null)}
      />

      <ProfileMenuDrawer
        visible={profileMenuOpen}
        userId={userIdRef.current}
        userTier={userTier}
        authUser={authUser}
        isAdmin={isAdmin}
        areaLabel={areaLabel}
        savedCount={savedLists.reduce((n, l) => n + l.places.length, 0)}
        reportsCount={Object.keys(communityReports).length}
        sidebarOpen={sidebarOpen}
        preference={preference}
        onToggleSidebar={setSidebarOpen}
        onSelectSaved={() => {
          setSidebarTab("saved");
          setSidebarOpen(true);
          if (!isWide) setMobileViewMode("saved");
        }}
        onSelectExplore={() => {
          setSidebarTab("explore");
          setSidebarOpen(true);
          if (!isWide) setMobileViewMode("map");
        }}
        onSelectIntrovertMode={() => {
          setSidebarTab("explore");
          setSidebarOpen(true);
          setVibeMode("introvert");
          if (!isWide) setMobileViewMode("map");
        }}
        onChangePreference={setPreference}
        onOpenPaywall={() => openPaywall("Upgrade to FootTraffic Pro")}
        onOpenLogin={() => onOpenLogin()}
        onSignOut={onSignOut}
        onOpenAdmin={() => {
          if (isAdmin && typeof window !== "undefined") {
            window.location.hash = "#/admin";
          }
        }}
        onClose={() => setProfileMenuOpen(false)}
      />

      <PaywallModal
        visible={paywallOpen}
        triggerReason={paywallReason}
        onSuccessPro={handleSuccessPro}
        onClose={() => {
          setPaywallOpen(false);
          setPaywallReason(null);
          setPendingLiveAfterUpgrade(null);
        }}
      />
    </SafeAreaView>
  );
}

function detectAdminRoute(): boolean {
  if (typeof window === "undefined") return false;
  const path = window.location?.pathname ?? "";
  const hash = window.location?.hash ?? "";
  const search = window.location?.search ?? "";
  return (
    path.startsWith("/admin") ||
    hash.startsWith("#/admin") ||
    search.includes("admin=1")
  );
}

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(detectAdminRoute);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalReason, setAuthModalReason] = useState<string | null>(null);

  const isAdmin = isAdminUser(authUser);

  useEffect(() => {
    const unsub = subscribeToAuthState((user) => {
      setAuthUser(user);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onRouteChange = () => setIsAdminRoute(detectAdminRoute());
    window.addEventListener("popstate", onRouteChange);
    window.addEventListener("hashchange", onRouteChange);
    return () => {
      window.removeEventListener("popstate", onRouteChange);
      window.removeEventListener("hashchange", onRouteChange);
    };
  }, []);

  const handleBackToMap = () => {
    if (typeof window !== "undefined" && window.history?.pushState) {
      window.history.pushState({}, "", "/");
    }
    setIsAdminRoute(false);
  };

  const handleOpenLogin = (reason?: string) => {
    setAuthModalReason(reason ?? null);
    setAuthModalOpen(true);
  };

  const handleSignOut = () => {
    signOutUser().catch(() => {});
  };

  return (
    <SafeAreaProvider>
      {isAdminRoute ? (
        isAdmin ? (
          <AdminDashboard onBackToMap={handleBackToMap} />
        ) : (
          <SafeAreaView className="flex-1 bg-[#f8fafd] items-center justify-center p-6">
            <View
              className="w-full max-w-sm bg-white rounded-3xl p-6 border border-slate-200 items-center"
              style={{
                shadowColor: "#000",
                shadowOpacity: 0.08,
                shadowRadius: 16,
                elevation: 4,
              }}
            >
              <View className="w-12 h-12 rounded-full bg-indigo-50 items-center justify-center mb-3">
                <Feather name="lock" size={22} color="#4f46e5" />
              </View>
              <Text className="text-lg font-semibold text-[#202124] text-center">
                Admin Access Restricted
              </Text>
              <Text className="text-xs text-[#5f6368] text-center mt-1.5 leading-5">
                {authUser
                  ? `Signed in as ${authUser.email ?? "account"}. This account does not have permission to view the Admin & CRM Dashboard.`
                  : "Sign in with the authorized owner account to access the Admin & CRM Dashboard."}
              </Text>

              {!authUser ? (
                <Pressable
                  onPress={() =>
                    handleOpenLogin("Sign in with your authorized admin account.")
                  }
                  className="mt-5 w-full py-2.5 rounded-full bg-[#1a73e8] active:bg-[#1558b0] items-center"
                >
                  <Text className="text-sm font-semibold text-white">
                    Log in with Firebase
                  </Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={handleSignOut}
                  className="mt-5 w-full py-2.5 rounded-full bg-slate-100 active:bg-slate-200 items-center"
                >
                  <Text className="text-sm font-medium text-[#202124]">
                    Sign out
                  </Text>
                </Pressable>
              )}

              <Pressable
                onPress={handleBackToMap}
                className="mt-3 py-2 items-center"
              >
                <Text className="text-xs font-medium text-[#1a73e8]">
                  Back to Map
                </Text>
              </Pressable>
            </View>
          </SafeAreaView>
        )
      ) : (
        <FootTrafficScreen
          authUser={authUser}
          isAdmin={isAdmin}
          onOpenLogin={handleOpenLogin}
          onSignOut={handleSignOut}
        />
      )}

      <AuthModal
        visible={authModalOpen}
        reason={authModalReason}
        onClose={() => {
          setAuthModalOpen(false);
          setAuthModalReason(null);
        }}
      />
    </SafeAreaProvider>
  );
}
