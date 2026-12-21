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
  VibeMode,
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
  const [vibeMode, setVibeMode] = useState<VibeMode>("none");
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
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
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
    () => sortAndFilterPlaces(rawPlaces, preference, maxCrowdFilter, vibeMode),
    [rawPlaces, preference, maxCrowdFilter, vibeMode]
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
        {/* Google Maps Style Collapsible Left Panel (Desktop/Tablet) */}
        {isWide && sidebarOpen && (
          <View
            className="w-[368px] border-r border-slate-200/80 bg-white flex-col z-20 relative"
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
                vibeMode={vibeMode}
                onChangeVibeMode={setVibeMode}
                wrap
              />
            </View>

            <PlaceListDrawer
              places={displayedPlaces}
              selectedPlaceId={selectedPlaceId}
              preference={preference}
              vibeMode={vibeMode}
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

          {/* Google Maps style left-edge collapse/expand notch tab */}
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
                places={displayedPlaces}
                selectedPlaceId={selectedPlaceId}
                preference={preference}
                vibeMode={vibeMode}
                onSelectPlace={handleSelectPlace}
              />
            </View>
          )}

          {/* Floating Top Controls */}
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
                        setSidebarOpen(true);
                        loadPlaces({ isNewSearch: true });
                      }}
                      onLocateMe={handleLocateMe}
                      isLiveGoogle={apiKey.trim().length > 0 && !apiError}
                      onOpenSettings={() => setSettingsOpen(true)}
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

              {showSearchAreaBtn && (
                <Pressable
                  onPress={handleSearchThisArea}
                  className="self-center bg-white px-4 py-2 rounded-full flex-row items-center"
                  style={{
                    shadowColor: "#000",
                    shadowOpacity: 0.16,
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
                vibeMode={vibeMode}
                onChangeVibeMode={setVibeMode}
              />
              {showSearchAreaBtn && (
                <Pressable
                  onPress={handleSearchThisArea}
                  className="self-center bg-white px-4 py-2 rounded-full flex-row items-center shadow-md"
                >
                  <Feather name="refresh-cw" size={12} color="#1a73e8" />
                  <Text className="text-xs font-medium text-[#1a73e8] ml-1.5">
                    Search this area
                  </Text>
                </Pressable>
              )}
            </View>
          )}

          {/* Google Maps Style Bottom-Left Layers Tile + Live Traffic Scale */}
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
                  <Text className="text-[10px] text-[#70757a]">Quiet</Text>
                  <View className="w-3.5 h-1.5 rounded-l-full bg-[#10B981]" />
                  <View className="w-3.5 h-1.5 bg-[#F59E0B]" />
                  <View className="w-3.5 h-1.5 bg-[#F97316]" />
                  <View className="w-3.5 h-1.5 rounded-r-full bg-[#EF4444]" />
                  <Text className="text-[10px] text-[#70757a]">Packed</Text>
                </View>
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
