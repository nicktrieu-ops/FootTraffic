import React from "react";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { getCrowdColor, getCrowdLabel } from "../services/crowdEngine";
import { PlaceTraffic } from "../types/place";

interface PlaceDetailSheetProps {
  place: PlaceTraffic;
  onClose: () => void;
}

export const PlaceDetailSheet: React.FC<PlaceDetailSheetProps> = ({
  place,
  onClose,
}) => {
  const color = getCrowdColor(place.crowdTier);
  const label = getCrowdLabel(place.crowdTier);
  const currentHour = new Date().getHours();

  const handleOpenDirections = () => {
    const url =
      place.googleMapsUri ??
      `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}`;
    Linking.openURL(url).catch(() => {});
  };

  return (
    <View
      className="bg-white rounded-t-3xl md:rounded-2xl border border-slate-200/80 p-5"
      style={{
        shadowColor: "#000",
        shadowOpacity: 0.18,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 4 },
        elevation: 8,
      }}
    >
      {/* Header */}
      <View className="flex-row items-start justify-between">
        <View className="flex-1 pr-3">
          <Text className="text-lg font-medium text-[#202124]" numberOfLines={2}>
            {place.name}
          </Text>

          <View className="flex-row items-center flex-wrap gap-1.5 mt-1">
            {place.rating !== undefined && (
              <View className="flex-row items-center">
                <Text className="text-xs font-medium text-[#202124]">
                  {place.rating.toFixed(1)}
                </Text>
                <Text className="text-xs text-[#fbbc04] mx-0.5">★</Text>
                {place.userRatingCount !== undefined && (
                  <Text className="text-xs text-[#70757a]">
                    ({place.userRatingCount.toLocaleString()})
                  </Text>
                )}
              </View>
            )}
            <Text className="text-xs text-[#70757a]">·</Text>
            <Text className="text-xs text-[#70757a] capitalize">
              {place.category}
            </Text>
            <Text className="text-xs text-[#70757a]">·</Text>
            <Text className="text-xs text-[#70757a]">
              {place.distanceKm.toFixed(1)} km
            </Text>
          </View>

          <Text className="text-xs text-[#70757a] mt-0.5" numberOfLines={1}>
            {place.address}
          </Text>
        </View>

        <Pressable
          onPress={onClose}
          className="p-2 rounded-full bg-[#f1f3f4] active:bg-slate-200"
          accessibilityLabel="Close details"
        >
          <Feather name="x" size={16} color="#5f6368" />
        </Pressable>
      </View>

      {/* Live Status Row */}
      <View className="flex-row items-center flex-wrap gap-2 mt-3">
        <View
          className="px-2.5 py-1 rounded-full flex-row items-center"
          style={{ backgroundColor: `${color}1a` }}
        >
          <View
            className="w-2 h-2 rounded-full mr-1.5"
            style={{ backgroundColor: color }}
          />
          <Text className="text-xs font-semibold" style={{ color }}>
            Live: {place.crowdLevel}% {label}
          </Text>
        </View>

        <Text className="text-xs text-[#5f6368]">
          {place.estimatedWaitMins === 0
            ? "No wait"
            : `~${place.estimatedWaitMins} min wait`}
        </Text>

        {place.isOpenNow !== undefined && (
          <Text
            className={`text-xs font-medium ${
              place.isOpenNow ? "text-[#188038]" : "text-[#d93025]"
            }`}
          >
            · {place.isOpenNow ? "Open now" : "Closed"}
          </Text>
        )}
      </View>

      {/* Popular Times Bar Chart */}
      <View className="mt-4 pt-3.5 border-t border-slate-100">
        <View className="flex-row justify-between items-center mb-2">
          <Text className="text-xs font-semibold text-[#202124]">
            Popular times
          </Text>
          <Text className="text-[11px] text-[#5f6368]">
            Quietest:{" "}
            <Text className="font-semibold text-[#188038]">
              {place.quietestWindow}
            </Text>
          </Text>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View className="flex-row items-end h-20 gap-1.5 px-0.5 pt-2">
            {place.hourlyForecast
              .filter((pt) => pt.hour >= 6 && pt.hour <= 22)
              .map((pt) => {
                const isNow = pt.hour === currentHour;
                const barHeight = Math.max(6, Math.round((pt.level / 100) * 52));
                return (
                  <View key={pt.hour} className="items-center w-4">
                    <View
                      className="w-3 rounded-t-sm"
                      style={{
                        height: barHeight,
                        backgroundColor: isNow ? color : "#8ab4f8",
                      }}
                    />
                    <Text
                      className={`text-[10px] mt-1 ${
                        isNow
                          ? "font-bold text-[#202124]"
                          : "text-[#70757a]"
                      }`}
                    >
                      {pt.hour % 3 === 0 || isNow ? pt.label : ""}
                    </Text>
                  </View>
                );
              })}
          </View>
        </ScrollView>
      </View>

      {/* Google Blue Directions Button */}
      <Pressable
        onPress={handleOpenDirections}
        className="mt-4 bg-[#1a73e8] active:bg-[#1557b0] rounded-full py-2.5 flex-row items-center justify-center"
      >
        <Feather name="navigation" size={14} color="#ffffff" />
        <Text className="text-white font-medium text-sm ml-2">
          Directions in Google Maps
        </Text>
      </Pressable>
    </View>
  );
};
