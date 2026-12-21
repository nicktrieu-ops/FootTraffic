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
import { SavedListsPanel } from "./src/components/SavedListsPanel";
import { SaveToListModal } from "./src/components/SaveToListModal";
import {
  CategoryChipsRow,
  SearchBarPill,
  SearchHeader,
} from "./src/components/SearchHeader";
import { TrafficMap } from "./src/components/TrafficMap";
import {
  calculateDistanceKm,
  estimateCrowdForPlace,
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
  createSavedList,
  getAllSavedMarkers,
  getSavedPlaceIds,
  loadSavedLists,
  persistSavedLists,
  toSavedPlaceItem,
} from "./src/services/savedListsStorage";
import {
  Coordinates,
  CrowdPreference,
  PlaceCategory,
  PlaceTraffic,
  VibeMode,
} from "./src/types/place";
import {
  MarkerIconType,
  SavedList,
  SavedMapMarker,
  SavedPlaceItem,
} from "./src/types/savedList";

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
  const [extrovertMinCrowd, setExtrovertMinCrowd] = useState<number>(50);
  const [maxCrowdFilter, setMaxCrowdFilter] = useState<number | null>(null);
  const [showHeatmap, setShowHeatmap] = useState<boolean>(true);
  const [rawPlaces, setRawPlaces] = useState<PlaceTraffic[]>([]);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [selectedSavedOverride, setSelectedSavedOverride] =
    useState<PlaceTraffic | null>(null);
  const [mobileViewMode, setMobileViewMode] = useState<
    "map" | "list" | "saved"
  >("map");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [showSearchAreaBtn, setShowSearchAreaBtn] = useState<boolean>(false);
  const [searchPin, setSearchPin] = useState<Coordinates | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [sidebarTab, setSidebarTab] = useState<"explore" | "saved">("explore");
  const [savedLists, setSavedLists] = useState<SavedList[]>(loadSavedLists);
  const [activeSavedListId, setActiveSavedListId] = useState<string | null>(
    null
  );
  const [saveModalPlace, setSaveModalPlace] = useState<PlaceTraffic | null>(
    null
  );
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
      sortAndFilterPlaces(
        rawPlaces,
        preference,
        maxCrowdFilter,
        vibeMode,
        extrovertMinCrowd
      ),
    [rawPlaces, preference, maxCrowdFilter, vibeMode, extrovertMinCrowd]
  );

  const selectedPlace = useMemo(() => {
    const fromDisplayed = displayedPlaces.find((p) => p.id === selectedPlaceId);
    if (fromDisplayed) return fromDisplayed;
    if (selectedSavedOverride && selectedSavedOverride.id === selectedPlaceId) {
      return selectedSavedOverride;
    }
    return null;
  }, [displayedPlaces, selectedPlaceId, selectedSavedOverride]);

  const savedMarkers = useMemo(
    () => getAllSavedMarkers(savedLists),
    [savedLists]
  );

  const savedPlaceIds = useMemo(
    () => getSavedPlaceIds(savedLists),
    [savedLists]
  );

  const updateSavedLists = useCallback((updater: (prev: SavedList[]) => SavedList[]) => {
    setSavedLists((prev) => {
      const next = updater(prev);
      persistSavedLists(next);
      return next;
    });
  }, []);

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
        const crowd = estimateCrowdForPlace({
          id: item.id,
          category: item.category,
          rating: item.rating,
          userRatingCount: item.userRatingCount,
          isOpenNow: true,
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
          isOpenNow: true,
          distanceKm: calculateDistanceKm(center, {
            lat: item.lat,
            lng: item.lng,
          }),
          source: "demo",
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
      loadPlaces({ targetCenter: next, overrideLabel: "Your Location" });
    } catch {
      // Ignore if location unavailable in headless browser
    }
  };

  const handleSelectPlace = (place: PlaceTraffic) => {
    setSelectedSavedOverride(null);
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
      setSelectedSavedOverride(null);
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
        {/* Google Maps Style Slim Navigation Rail (Desktop/Tablet) */}
        {isWide && (
          <View className="w-[68px] bg-[#f8fafd] border-r border-slate-200/80 items-center pt-4 gap-4 z-30">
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
          </View>
        )}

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
                  setSidebarTab("explore");
                  loadPlaces({ isNewSearch: true });
                }}
                onLocateMe={handleLocateMe}
                isLiveGoogle={apiKey.trim().length > 0 && !apiError}
                onOpenSettings={() => setSettingsOpen(true)}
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
                  places={displayedPlaces}
                  selectedPlaceId={selectedPlaceId}
                  preference={preference}
                  vibeMode={vibeMode}
                  extrovertMinCrowd={extrovertMinCrowd}
                  savedPlaceIds={savedPlaceIds}
                  onSelectPlace={handleSelectPlace}
                />
              </>
            )}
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
              savedMarkers={savedMarkers}
              onSelectPlace={handleSelectPlace}
              onSelectSavedMarker={handleSelectSavedMarker}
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
                extrovertMinCrowd={extrovertMinCrowd}
                savedPlaceIds={savedPlaceIds}
                onSelectPlace={handleSelectPlace}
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
                        setSidebarTab("explore");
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
                onSubmitSearch={() => {
                  setMobileViewMode("map");
                  loadPlaces({ isNewSearch: true });
                }}
                selectedCategory={category}
                onSelectCategory={(cat) => {
                  setCategory(cat);
                  setSelectedPlaceId(null);
                }}
                onLocateMe={handleLocateMe}
                isLiveGoogle={apiKey.trim().length > 0 && !apiError}
                onOpenSettings={() => setSettingsOpen(true)}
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
              {showSearchAreaBtn && mobileViewMode === "map" && (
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

          {/* Mobile Map / List / Saved Pills */}
          {!isWide && !selectedPlace && (
            <View className="absolute bottom-5 right-4 z-30 flex-row gap-2">
              <Pressable
                onPress={() =>
                  setMobileViewMode((m) => (m === "saved" ? "map" : "saved"))
                }
                className={`px-3.5 py-2.5 rounded-full shadow-lg flex-row items-center ${
                  mobileViewMode === "saved" ? "bg-[#00796b]" : "bg-white border border-slate-200"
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
                  ? "bottom-5 right-5 w-[380px]"
                  : "bottom-0 left-0 right-0"
              }`}
            >
              <PlaceDetailSheet
                place={selectedPlace}
                isSaved={savedPlaceIds.has(selectedPlace.id)}
                extrovertMinCrowd={extrovertMinCrowd}
                onPressSave={(p) => setSaveModalPlace(p)}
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
