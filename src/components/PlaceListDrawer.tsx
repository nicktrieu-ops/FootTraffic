import React from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { getCrowdColor, getCrowdLabel } from "../services/crowdEngine";
import { CrowdPreference, PlaceTraffic, VibeMode } from "../types/place";

interface PlaceListDrawerProps {
  places: PlaceTraffic[];
  selectedPlaceId: string | null;
  preference: CrowdPreference;
  vibeMode?: VibeMode;
  extrovertMinCrowd?: number;
  savedPlaceIds?: Set<string>;
  onSelectPlace: (place: PlaceTraffic) => void;
}

export const PlaceListDrawer: React.FC<PlaceListDrawerProps> = ({
  places,
  selectedPlaceId,
  preference,
  vibeMode = "none",
  extrovertMinCrowd = 50,
  savedPlaceIds,
  onSelectPlace,
}) => {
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

      {places.length === 0 ? (
        <View className="flex-1 items-center justify-center p-6">
          <Feather name="wind" size={28} color="#9aa0a6" />
          <Text className="text-sm font-medium text-[#3c4043] mt-2 text-center">
            No spots match this crowd filter
          </Text>
          <Text className="text-xs text-[#70757a] mt-1 text-center">
            Try switching categories or clearing filters.
          </Text>
        </View>
      ) : (
        <FlatList
          data={places}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => {
            const color = getCrowdColor(item.crowdTier);
            const label = getCrowdLabel(item.crowdTier);
            const selected = item.id === selectedPlaceId;

            return (
              <Pressable
                onPress={() => onSelectPlace(item)}
                className={`px-4 py-3.5 border-b border-slate-100 ${
                  selected ? "bg-[#e8f0fe]/60" : "bg-white active:bg-slate-50"
                }`}
              >
                <View className="flex-row items-start justify-between">
                  <View className="flex-1 pr-3">
                    <View className="flex-row items-center gap-1.5">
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

                    <View className="flex-row items-center flex-wrap mt-0.5 gap-1.5">
                      {item.rating !== undefined && (
                        <View className="flex-row items-center">
                          <Text className="text-xs font-medium text-[#202124]">
                            {item.rating.toFixed(1)}
                          </Text>
                          <Text className="text-xs text-[#fbbc04] mx-0.5">
                            ★
                          </Text>
                          {item.userRatingCount !== undefined && (
                            <Text className="text-xs text-[#70757a]">
                              ({item.userRatingCount.toLocaleString()})
                            </Text>
                          )}
                        </View>
                      )}
                      {item.priceLevel && (
                        <>
                          <Text className="text-xs text-[#70757a]">·</Text>
                          <Text className="text-xs text-[#70757a]">
                            {item.priceLevel}
                          </Text>
                        </>
                      )}
                      <Text className="text-xs text-[#70757a]">·</Text>
                      <Text className="text-xs text-[#70757a] capitalize">
                        {item.primaryTypeLabel ?? item.category}
                      </Text>
                      <Text className="text-xs text-[#70757a]">·</Text>
                      <Text className="text-xs text-[#70757a]">
                        {item.distanceKm.toFixed(1)} km
                      </Text>
                    </View>

                    <Text
                      className="text-xs text-[#70757a] mt-0.5"
                      numberOfLines={1}
                    >
                      {item.address}
                    </Text>

                    {item.editorialSummary && (
                      <Text
                        className="text-[11px] text-[#5f6368] mt-1"
                        numberOfLines={1}
                      >
                        {item.editorialSummary}
                      </Text>
                    )}

                    <View className="flex-row items-center mt-1.5 gap-2">
                      {item.isOpenNow !== undefined && (
                        <Text
                          className={`text-xs font-medium ${
                            item.isOpenNow
                              ? "text-[#188038]"
                              : "text-[#d93025]"
                          }`}
                        >
                          {item.isOpenNow ? "Open" : "Closed"}
                        </Text>
                      )}
                      <Text className="text-xs text-[#70757a]">
                        · Quietest {item.quietestWindow}
                      </Text>
                    </View>
                  </View>

                  <View
                    className="px-2.5 py-1.5 rounded-xl items-center min-w-[64px]"
                    style={{ backgroundColor: `${color}18` }}
                  >
                    <Text className="text-sm font-bold" style={{ color }}>
                      {item.crowdLevel}%
                    </Text>
                    <Text
                      className="text-[10px] font-semibold"
                      style={{ color }}
                    >
                      {label}
                    </Text>
                  </View>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
};
