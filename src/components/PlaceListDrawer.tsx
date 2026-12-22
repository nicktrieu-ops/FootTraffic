import React from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import {
  getCrowdColor,
  inferOpenNowByCategory,
} from "../services/crowdEngine";
import {
  CommunityCrowdStatus,
  CrowdPreference,
  PlaceTraffic,
  VibeMode,
} from "../types/place";

interface PlaceListDrawerProps {
  places: PlaceTraffic[];
  selectedPlaceId: string | null;
  preference: CrowdPreference;
  vibeMode?: VibeMode;
  extrovertMinCrowd?: number;
  savedPlaceIds?: Set<string>;
  checkingLiveId?: string | null;
  onSelectPlace: (place: PlaceTraffic) => void;
  onReportCrowd?: (placeId: string, status: CommunityCrowdStatus) => void;
  onCheckLiveTraffic?: (place: PlaceTraffic) => void;
  /** Free tier only: shows one subtle sponsored in-feed card */
  showAds?: boolean;
  onPressRemoveAds?: () => void;
  quietNowActive?: boolean;
  onPressSortQuietNow?: () => void;
}

type ListRow = PlaceTraffic | { id: string; __ad: true };
const AD_POSITION = 4; // after the 4th venue

export const PlaceListDrawer: React.FC<PlaceListDrawerProps> = ({
  places,
  selectedPlaceId,
  preference,
  vibeMode = "none",
  extrovertMinCrowd = 50,
  savedPlaceIds,
  onSelectPlace,
  showAds = false,
  onPressRemoveAds,
  quietNowActive = false,
  onPressSortQuietNow,
}) => {
  const rows: ListRow[] = React.useMemo(() => {
    if (!showAds || places.length <= AD_POSITION) return places;
    return [
      ...places.slice(0, AD_POSITION),
      { id: "in-feed-ad", __ad: true as const },
      ...places.slice(AD_POSITION),
    ];
  }, [places, showAds]);

  const heading =
    vibeMode === "introvert"
      ? "Introvert picks · Quiet & top-rated"
      : vibeMode === "extrovert"
        ? `Extrovert picks · ${extrovertMinCrowd}%+ busy`
        : preference === "quiet"
          ? "Quietest spots nearby"
          : preference === "lively"
            ? "Liveliest hotspots"
            : "Balanced crowd spots";

  return (
    <View className="flex-1 bg-white">
      <View className="px-4 py-2.5 border-b border-slate-100 flex-row items-center justify-between">
        <View className="flex-row items-center gap-1.5">
          {vibeMode === "introvert" && (
            <Feather name="headphones" size={12} color="#4f46e5" />
          )}
          {vibeMode === "extrovert" && (
            <Feather name="zap" size={12} color="#e11d48" />
          )}
          <Text
            className={`text-xs font-semibold uppercase tracking-wider ${
              vibeMode === "introvert"
                ? "text-indigo-700"
                : vibeMode === "extrovert"
                  ? "text-rose-700"
                  : "text-[#5f6368]"
            }`}
          >
            {heading}
          </Text>
        </View>
        <Text className="text-xs font-medium text-[#5f6368]">
          {places.length} {places.length === 1 ? "result" : "results"}
        </Text>
      </View>

      {onPressSortQuietNow && (
        <Pressable
          onPress={onPressSortQuietNow}
          className="px-4 py-2 border-b border-slate-100 flex-row items-center"
          accessibilityLabel="Sort by quietest right now"
        >
          <Feather name="clock" size={12} color="#4f46e5" />
          <Text className="ml-1.5 text-xs font-medium text-indigo-700">
            Sort by Quietest Right Now{quietNowActive ? " ✓" : ""}
          </Text>
        </Pressable>
      )}

      {places.length === 0 ? (
        <View className="flex-1 items-center justify-center p-6">
          <Feather name="wind" size={28} color="#9aa0a6" />
          <Text className="text-sm font-medium text-[#3c4043] mt-2 text-center">
            No spots match this crowd filter
          </Text>
          <Text className="text-xs text-[#70757a] mt-1 text-center">
            Try switching categories or tapping &quot;Search This Area&quot;.
          </Text>
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(item) => item.id}
          renderItem={({ item: row }) => {
            if ("__ad" in row) {
              return (
                <View className="mx-4 my-2.5 px-3 py-2.5 rounded-xl bg-[#f8fafd] border border-slate-200/80 flex-row items-center justify-between">
                  <View className="flex-1 pr-2">
                    <View className="flex-row items-center">
                      <View className="px-1.5 py-0.5 rounded bg-amber-100 mr-1.5">
                        <Text className="text-[9px] font-bold text-amber-800">AD</Text>
                      </View>
                      <Text className="text-xs font-medium text-[#202124]" numberOfLines={1}>
                        Sponsored · a calm local pick
                      </Text>
                    </View>
                    <Text className="text-[10px] text-[#70757a] mt-0.5">
                      Quiet ads only. Go Pro to remove them.
                    </Text>
                  </View>
                  {onPressRemoveAds && (
                    <Pressable onPress={onPressRemoveAds}>
                      <Text className="text-[11px] font-semibold text-indigo-600">Remove ads</Text>
                    </Pressable>
                  )}
                </View>
              );
            }
            const item = row;
            const selected = item.id === selectedPlaceId;
            const circleColor = getCrowdColor(item.crowdTier);
            const isOpen =
              item.isOpenNow ?? inferOpenNowByCategory(item.category);

            return (
              <Pressable
                onPress={() => onSelectPlace(item)}
                className={`px-4 py-3.5 border-b border-slate-100 flex-row items-center justify-between ${
                  selected ? "bg-[#e8f0fe]/55" : "bg-white active:bg-slate-50"
                }`}
              >
                {/* Left Info Column */}
                <View className="flex-1 pr-3">
                  {/* Title + Saved / Vibe Match */}
                  <View className="flex-row items-center gap-1.5 flex-wrap">
                    <Text
                      className="text-[15px] font-medium text-[#202124] flex-shrink"
                      numberOfLines={1}
                    >
                      {item.name}
                    </Text>
                    {savedPlaceIds?.has(item.id) && (
                      <Feather name="bookmark" size={12} color="#00796b" />
                    )}
                    {vibeMode === "introvert" &&
                      item.introvertScore !== undefined && (
                        <View className="px-1.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200">
                          <Text className="text-[10px] font-bold text-indigo-700">
                            {item.introvertScore}% match
                          </Text>
                        </View>
                      )}
                    {vibeMode === "extrovert" &&
                      item.extrovertScore !== undefined && (
                        <View className="px-1.5 py-0.5 rounded-full bg-rose-50 border border-rose-200">
                          <Text className="text-[10px] font-bold text-rose-700">
                            {item.extrovertScore}% buzz
                          </Text>
                        </View>
                      )}
                  </View>

                  {/* Google Maps-style Rating + Category + Distance */}
                  <View className="flex-row items-center flex-wrap mt-0.5 gap-1">
                    {item.rating !== undefined && (
                      <>
                        <Text className="text-xs font-medium text-[#202124]">
                          {item.rating.toFixed(1)}
                        </Text>
                        <Text className="text-xs text-[#fbbc04]">★</Text>
                        {item.userRatingCount !== undefined && (
                          <Text className="text-xs text-[#70757a]">
                            ({item.userRatingCount.toLocaleString()})
                          </Text>
                        )}
                        <Text className="text-xs text-[#70757a]">·</Text>
                      </>
                    )}
                    <Text className="text-xs text-[#70757a] capitalize">
                      {item.primaryTypeLabel ?? item.category}
                    </Text>
                    <Text className="text-xs text-[#70757a]">·</Text>
                    <Text className="text-xs text-[#70757a]">
                      {item.distanceKm.toFixed(1)} km
                    </Text>
                  </View>

                  {/* Address */}
                  <Text
                    className="text-xs text-[#70757a] mt-0.5"
                    numberOfLines={1}
                  >
                    {item.address}
                  </Text>

                  {/* Open / Closed Status */}
                  <View className="flex-row items-center mt-1">
                    <View
                      className={`w-1.5 h-1.5 rounded-full mr-1.5 ${
                        isOpen ? "bg-[#188038]" : "bg-[#d93025]"
                      }`}
                    />
                    <Text
                      className={`text-xs font-semibold ${
                        isOpen ? "text-[#188038]" : "text-[#d93025]"
                      }`}
                    >
                      {isOpen ? "Open" : "Closed"}
                    </Text>
                  </View>
                </View>

                {/* Right Crowd Percentage Circle (Green -> Orange -> Red) */}
                <View
                  className="w-12 h-12 rounded-full items-center justify-center shrink-0"
                  style={{
                    backgroundColor: circleColor,
                    // White ring + soft shadow, matching the search window
                    borderWidth: 3,
                    borderColor: "#ffffff",
                    shadowColor: "#000",
                    shadowOpacity: 0.22,
                    shadowRadius: 6,
                    shadowOffset: { width: 0, height: 2 },
                    elevation: 3,
                  }}
                >
                  <Text className="text-xs font-bold text-white">
                    {item.crowdLevel}%
                  </Text>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
};
