import "./global.css";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Pressable,
  StatusBar,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import * as Location from "expo-location";
import { Feather } from "@expo/vector-icons";
import { ApiKeyModal } from "./src/components/ApiKeyModal";
import { CrowdPreferenceBar } from "./src/components/CrowdPreferenceBar";
import { PlaceDetailSheet } from "./src/components/PlaceDetailSheet";
import { PlaceListDrawer } from "./src/components/PlaceListDrawer";
import {
  CategoryChipsRow,
  SearchBarPill,
  SearchHeader,
} from "./src/components/SearchHeader";
import { TrafficMap } from "./src/components/TrafficMap";
import {
  calculateDistanceKm,
  sortAndFilterPlaces,
} from "./src/services/crowdEngine";
import {
  DEFAULT_CENTER,
  detectIpLocation,
  fetchGooglePlacesTraffic,
  fetchOsmPlacesTraffic,
  geocodeLocation,
  getDemoPlacesTraffic,
} from "./src/services/googlePlaces";
import {
  Coordinates,
  CrowdPreference,
  PlaceCategory,
  PlaceTraffic,
} from "./src/types/place";

const ENV_API_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ?? "";
const STORAGE_KEY = "foottraffic_google_maps_api_key";

function getInitialApiKey(): string {
  if (ENV_API_KEY) return ENV_API_KEY;
  if (typeof window !== "undefined" && window.localStorage) {
    try {
      return window.localStorage.getItem(STORAGE_KEY) ?? "";
    } catch {
      return "";
    }
  }
  return "";
}

function FootTrafficScreen() {
  const { width } = useWindowDimensions();
  const isWide = width >= 840;

  const [apiKey, setApiKey] = useState<string>(getInitialApiKey);
  const [center, setCenter] = useState<Coordinates>(DEFAULT_CENTER);
  const [areaLabel, setAreaLabel] = useState<string | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [category, setCategory] = useState<PlaceCategory>("all");
  const [preference, setPreference] = useState<CrowdPreference>("quiet");
  const [introvertMode, setIntrovertMode] = useState<boolean>(false);
  const [maxCrowdFilter, setMaxCrowdFilter] = useState<number | null>(null);
  const [showHeatmap, setShowHeatmap] = useState<boolean>(true);
  const [rawPlaces, setRawPlaces] = useState<PlaceTraffic[]>([]);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [mobileViewMode, setMobileViewMode] = useState<"map" | "list">("map");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [showSearchAreaBtn, setShowSearchAreaBtn] = useState<boolean>(false);
  const [searchPin, setSearchPin] = useState<Coordinates | null>(null);
  const pendingRegionRef = useRef<Coordinates>(DEFAULT_CENTER);

  const loadPlaces = useCallback(
    async (opts?: {
      targetCenter?: Coordinates;
      query?: string;
      cat?: PlaceCategory;
      isNewSearch?: boolean;
      overrideLabel?: string;
      fromMapClick?: boolean;
    }) => {
      let targetCenter = opts?.targetCenter ?? center;
      const q = (opts?.query ?? searchQuery).trim();
      const cat = opts?.cat ?? category;
      let label = opts?.overrideLabel ?? areaLabel;

      setShowSearchAreaBtn(false);

      if (apiKey.trim().length > 0) {
        setIsLoading(true);
        setApiError(null);
        const res = await fetchGooglePlacesTraffic({
          apiKey: apiKey.trim(),
          center: targetCenter,
          category: cat,
          searchQuery: q,
          radiusMeters: opts?.fromMapClick ? 2200 : 4500,
        });
        setIsLoading(false);

        if (res.error) {
          setApiError(res.error);
          setRawPlaces(
            getDemoPlacesTraffic({
              center: targetCenter,
              category: cat,
              searchQuery: q,
              locationLabel: label,
            })
          );
          return;
        }
        if (opts?.isNewSearch && res.places.length > 0) {
          setCenter({ lat: res.places[0].lat, lng: res.places[0].lng });
        }
        setRawPlaces(res.places);
        return;
      }

      setApiError(null);

      // Global geocoding when user submits a search query in Demo/OSM mode
      if (opts?.isNewSearch && q.length > 0) {
        setIsLoading(true);
        const geo = await geocodeLocation(q);
        if (geo) {
          targetCenter = geo.coords;
          label = geo.label;
          setCenter(geo.coords);
          setAreaLabel(geo.label);
        }
        const osmPlaces = await fetchOsmPlacesTraffic({
          center: targetCenter,
          category: cat,
          locationLabel: label,
        });
        setIsLoading(false);

        if (osmPlaces.length > 0) {
          setRawPlaces(osmPlaces);
          return;
        }
        setRawPlaces(
          getDemoPlacesTraffic({
            center: targetCenter,
            category: cat,
            searchQuery: q,
            locationLabel: label,
          })
        );
        return;
      }

      // If user clicked an area on the map or panned outside default region
      const distFromDefault = calculateDistanceKm(DEFAULT_CENTER, targetCenter);
      if (opts?.fromMapClick || distFromDefault > 5) {
        setIsLoading(true);
        const osmPlaces = await fetchOsmPlacesTraffic({
          center: targetCenter,
          category: cat,
          radiusMeters: opts?.fromMapClick ? 1800 : 2600,
          locationLabel: label,
        });
        setIsLoading(false);
        if (osmPlaces.length > 0) {
          setRawPlaces(osmPlaces);
          return;
        }
      }

      setRawPlaces(
        getDemoPlacesTraffic({
          center: targetCenter,
          category: cat,
          searchQuery: q,
          locationLabel: label,
        })
      );
    },
    [apiKey, center, searchQuery, category, areaLabel]
  );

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
          loadPlaces({ targetCenter: next, overrideLabel: "Your Location" });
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
        loadPlaces({ targetCenter: ipLoc.coords, overrideLabel: ipLoc.label });
      } else {
        loadPlaces();
      }
    })();

    return () => {
      active = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    loadPlaces();
  }, [apiKey, category]); // eslint-disable-line react-hooks/exhaustive-deps

  const displayedPlaces = useMemo(
    () =>
      sortAndFilterPlaces(rawPlaces, preference, maxCrowdFilter, introvertMode),
    [rawPlaces, preference, maxCrowdFilter, introvertMode]
  );

  const selectedPlace = useMemo(
    () => displayedPlaces.find((p) => p.id === selectedPlaceId) ?? null,
    [displayedPlaces, selectedPlaceId]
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
      loadPlaces({ targetCenter: next, overrideLabel: "Your Location" });
    } catch {
      // Ignore if location unavailable in headless browser
    }
  };

  const handleSelectPlace = (place: PlaceTraffic) => {
    setSelectedPlaceId(place.id);
    setCenter({ lat: place.lat, lng: place.lng });
    if (!isWide) {
      setMobileViewMode("map");
    }
  };

  const handleRegionChange = useCallback(
    (coords: Coordinates) => {
      pendingRegionRef.current = coords;
      const movedKm = calculateDistanceKm(center, coords);
      if (movedKm > 1.5) {
        setShowSearchAreaBtn(true);
      }
    },
    [center]
  );

  const handleSearchThisArea = () => {
    const next = pendingRegionRef.current;
    setSearchPin(null);
    setCenter(next);
    setAreaLabel(undefined);
    loadPlaces({ targetCenter: next, query: "", overrideLabel: undefined });
  };

  const handleMapClick = useCallback(
    (coords: Coordinates) => {
      setSearchPin(coords);
      setCenter(coords);
      setSelectedPlaceId(null);
      setAreaLabel("selected area");
      loadPlaces({
        targetCenter: coords,
        query: "",
        overrideLabel: "selected area",
        fromMapClick: true,
      });
    },
    [loadPlaces]
  );

  return (
    <SafeAreaView className="flex-1 bg-white" edges={["top", "left", "right"]}>
      <StatusBar barStyle="dark-content" />

      <View className="flex-1 flex-row">
        {/* Google Maps Style Left Panel (Desktop/Tablet) */}
        {isWide && (
          <View
            className="w-[380px] border-r border-slate-200 bg-white flex-col z-20"
            style={{
              shadowColor: "#000",
              shadowOpacity: 0.1,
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
                  loadPlaces({ isNewSearch: true });
                }}
                onLocateMe={handleLocateMe}
                isLiveGoogle={apiKey.trim().length > 0 && !apiError}
                onOpenSettings={() => setSettingsOpen(true)}
                isLoading={isLoading}
              />
            </View>

            <View className="px-3.5 pb-3 border-b border-slate-100">
              <CrowdPreferenceBar
                preference={preference}
                onChangePreference={setPreference}
                introvertMode={introvertMode}
                onToggleIntrovertMode={() => setIntrovertMode((v) => !v)}
                maxCrowdFilter={maxCrowdFilter}
                onChangeMaxCrowd={setMaxCrowdFilter}
                showHeatmap={showHeatmap}
                onToggleHeatmap={() => setShowHeatmap((v) => !v)}
                wrap
              />
            </View>

            <PlaceListDrawer
              places={displayedPlaces}
              selectedPlaceId={selectedPlaceId}
              preference={preference}
              introvertMode={introvertMode}
              onSelectPlace={handleSelectPlace}
            />
          </View>
        )}

        {/* Main Map + Floating Google Maps Controls */}
        <View className="flex-1 relative">
          {(isWide || mobileViewMode === "map") && (
            <TrafficMap
              center={center}
              places={displayedPlaces}
              selectedPlaceId={selectedPlaceId}
              showHeatmap={showHeatmap}
              googleMapsApiKey={apiKey}
              searchPin={searchPin}
              onSelectPlace={handleSelectPlace}
              onRegionChange={handleRegionChange}
              onMapClick={handleMapClick}
            />
          )}

          {!isWide && mobileViewMode === "list" && (
            <View className="flex-1 pt-36">
              <PlaceListDrawer
                places={displayedPlaces}
                selectedPlaceId={selectedPlaceId}
                preference={preference}
                introvertMode={introvertMode}
                onSelectPlace={handleSelectPlace}
              />
            </View>
          )}

          {/* Floating Category Chips on Desktop, Full SearchHeader on Mobile */}
          {isWide ? (
            <View
              className="absolute top-3.5 left-4 right-4 z-30 items-start gap-2"
              pointerEvents="box-none"
            >
              <CategoryChipsRow
                selectedCategory={category}
                onSelectCategory={(cat) => {
                  setCategory(cat);
                  setSelectedPlaceId(null);
                }}
              />
              {showSearchAreaBtn && (
                <Pressable
                  onPress={handleSearchThisArea}
                  className="self-center bg-white px-4 py-2 rounded-full border border-slate-200 flex-row items-center"
                  style={{
                    shadowColor: "#000",
                    shadowOpacity: 0.14,
                    shadowRadius: 8,
                    elevation: 4,
                  }}
                >
                  <Feather name="refresh-cw" size={12} color="#1a73e8" />
                  <Text className="text-xs font-medium text-[#1a73e8] ml-1.5">
                    Search this area
                  </Text>
                </Pressable>
              )}
            </View>
          ) : (
            <View
              className="absolute top-3 left-3 right-3 z-30 gap-2"
              pointerEvents="box-none"
            >
              <SearchHeader
                searchQuery={searchQuery}
                onChangeSearch={setSearchQuery}
                onSubmitSearch={() => loadPlaces({ isNewSearch: true })}
                selectedCategory={category}
                onSelectCategory={(cat) => {
                  setCategory(cat);
                  setSelectedPlaceId(null);
                }}
                onLocateMe={handleLocateMe}
                isLiveGoogle={apiKey.trim().length > 0 && !apiError}
                onOpenSettings={() => setSettingsOpen(true)}
                isLoading={isLoading}
              />
              <CrowdPreferenceBar
                preference={preference}
                onChangePreference={setPreference}
                introvertMode={introvertMode}
                onToggleIntrovertMode={() => setIntrovertMode((v) => !v)}
                maxCrowdFilter={maxCrowdFilter}
                onChangeMaxCrowd={setMaxCrowdFilter}
                showHeatmap={showHeatmap}
                onToggleHeatmap={() => setShowHeatmap((v) => !v)}
              />
              {showSearchAreaBtn && (
                <Pressable
                  onPress={handleSearchThisArea}
                  className="self-center bg-white px-4 py-2 rounded-full border border-slate-200 flex-row items-center shadow-md"
                >
                  <Feather name="refresh-cw" size={12} color="#1a73e8" />
                  <Text className="text-xs font-medium text-[#1a73e8] ml-1.5">
                    Search this area
                  </Text>
                </Pressable>
              )}
            </View>
          )}

          {/* Google Maps Style Live Traffic Legend Bar */}
          {(isWide || (mobileViewMode === "map" && !selectedPlace)) && (
            <View
              className="absolute bottom-5 left-4 z-20 bg-white px-3.5 py-2 rounded-xl border border-slate-200/80 flex-row items-center gap-2.5"
              style={{
                shadowColor: "#000",
                shadowOpacity: 0.12,
                shadowRadius: 8,
                elevation: 4,
              }}
            >
              <Text className="text-[11px] font-medium text-[#3c4043]">
                Live foot traffic
              </Text>
              <View className="flex-row items-center gap-1">
                <Text className="text-[10px] text-[#70757a]">Quiet</Text>
                <View className="w-4 h-2 rounded-l-full bg-[#10B981]" />
                <View className="w-4 h-2 bg-[#F59E0B]" />
                <View className="w-4 h-2 bg-[#F97316]" />
                <View className="w-4 h-2 rounded-r-full bg-[#EF4444]" />
                <Text className="text-[10px] text-[#70757a]">Packed</Text>
              </View>
            </View>
          )}

          {/* Mobile Map / List Toggle Pill */}
          {!isWide && !selectedPlace && (
            <Pressable
              onPress={() =>
                setMobileViewMode((m) => (m === "map" ? "list" : "map"))
              }
              className="absolute bottom-5 right-4 z-30 bg-[#1a73e8] px-4 py-2.5 rounded-full shadow-lg flex-row items-center"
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
          )}

          {/* Selected Place Detail Card */}
          {selectedPlace && (
            <View
              className={`absolute z-40 ${
                isWide
                  ? "bottom-5 right-5 w-[380px]"
                  : "bottom-0 left-0 right-0"
              }`}
            >
              <PlaceDetailSheet
                place={selectedPlace}
                onClose={() => setSelectedPlaceId(null)}
              />
            </View>
          )}
        </View>
      </View>

      <ApiKeyModal
        visible={settingsOpen}
        currentKey={apiKey}
        lastError={apiError}
        onSave={(k) => {
          setApiKey(k);
          if (typeof window !== "undefined" && window.localStorage) {
            try {
              if (k) window.localStorage.setItem(STORAGE_KEY, k);
              else window.localStorage.removeItem(STORAGE_KEY);
            } catch {
              // ignore storage errors
            }
          }
        }}
        onClose={() => setSettingsOpen(false)}
      />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <FootTrafficScreen />
    </SafeAreaProvider>
  );
}
