import React from "react";
import { Image, Linking, Pressable, ScrollView, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { getCrowdColor, getCrowdLabel } from "../services/crowdEngine";
import { PlaceTraffic } from "../types/place";

interface PlaceDetailSheetProps {
  place: PlaceTraffic;
  isSaved?: boolean;
  extrovertMinCrowd?: number;
  onPressSave?: (place: PlaceTraffic) => void;
  onClose: () => void;
}

export const PlaceDetailSheet: React.FC<PlaceDetailSheetProps> = ({
  place,
  isSaved = false,
  extrovertMinCrowd = 50,
  onPressSave,
  onClose,
}) => {
  const color = getCrowdColor(place.crowdTier);
  const label = getCrowdLabel(place.crowdTier);
  const currentHour = new Date().getHours();
  const isIntrovertGem =
    place.crowdLevel <= 45 && (place.rating ?? 0) >= 4.4;
  const isExtrovertHotspot = place.crowdLevel >= extrovertMinCrowd;

  // Today's hours from Google Maps regularOpeningHours.weekdayDescriptions (0=Sun -> index 6)
  const dayIdx = (new Date().getDay() + 6) % 7;
  const todayHours = place.weekdayHours?.[dayIdx];

  const handleOpenDirections = () => {
    const url =
      place.googleMapsUri ??
      `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}`;
    Linking.openURL(url).catch(() => {});
  };

  return (
    <View
      className="bg-white rounded-t-3xl md:rounded-2xl border border-slate-200/80 overflow-hidden max-h-[82vh]"
      style={{
        shadowColor: "#000",
        shadowOpacity: 0.18,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 4 },
        elevation: 8,
      }}
    >
      {place.photoUrl && (
        <Image
          source={{ uri: place.photoUrl }}
          className="w-full h-36 bg-slate-100"
          resizeMode="cover"
        />
      )}

      <ScrollView className="p-5" showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View className="flex-row items-start justify-between">
          <View className="flex-1 pr-3">
            <View className="flex-row items-center flex-wrap gap-1.5">
              <Text
                className="text-lg font-medium text-[#202124]"
                numberOfLines={2}
              >
                {place.name}
              </Text>
              {isIntrovertGem && (
                <View className="flex-row items-center px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200">
                  <Feather name="headphones" size={10} color="#4f46e5" />
                  <Text className="text-[10px] font-bold text-indigo-700 ml-1">
                    Introvert Pick
                  </Text>
                </View>
              )}
              {isExtrovertHotspot && (
                <View className="flex-row items-center px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200">
                  <Feather name="zap" size={10} color="#e11d48" />
                  <Text className="text-[10px] font-bold text-rose-700 ml-1">
                    Extrovert Pick
                  </Text>
                </View>
              )}
            </View>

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
              {place.priceLevel && (
                <>
                  <Text className="text-xs text-[#70757a]">·</Text>
                  <Text className="text-xs text-[#70757a]">
                    {place.priceLevel}
                  </Text>
                </>
              )}
              <Text className="text-xs text-[#70757a]">·</Text>
              <Text className="text-xs text-[#70757a] capitalize">
                {place.primaryTypeLabel ?? place.category}
              </Text>
              <Text className="text-xs text-[#70757a]">·</Text>
              <Text className="text-xs text-[#70757a]">
                {place.distanceKm.toFixed(1)} km
              </Text>
            </View>

            <Text className="text-xs text-[#70757a] mt-0.5" numberOfLines={2}>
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

        {place.editorialSummary && (
          <Text className="text-xs text-[#3c4043] leading-5 mt-2.5">
            {place.editorialSummary}
          </Text>
        )}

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

        {/* Google Maps Attributes & Hours */}
        {(todayHours || place.outdoorSeating || place.goodForGroups === false) && (
          <View className="mt-2.5 gap-1">
            {todayHours && (
              <Text className="text-[11px] text-[#5f6368]">{todayHours}</Text>
            )}
            <View className="flex-row flex-wrap gap-1.5 mt-0.5">
              {place.outdoorSeating && (
                <View className="px-2 py-0.5 rounded-md bg-slate-100">
                  <Text className="text-[10px] font-medium text-[#3c4043]">
                    Outdoor seating
                  </Text>
                </View>
              )}
              {place.goodForGroups === false && (
                <View className="px-2 py-0.5 rounded-md bg-indigo-50">
                  <Text className="text-[10px] font-medium text-indigo-700">
                    Solo-friendly
                  </Text>
                </View>
              )}
            </View>
          </View>
        )}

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
                  const barHeight = Math.max(
                    6,
                    Math.round((pt.level / 100) * 52)
                  );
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

        {/* Action Buttons Row */}
        <View className="flex-row gap-2 mt-4">
          <Pressable
            onPress={handleOpenDirections}
            className="flex-1 bg-[#1a73e8] active:bg-[#1557b0] rounded-full py-2.5 flex-row items-center justify-center"
          >
            <Feather name="navigation" size={14} color="#ffffff" />
            <Text className="text-white font-medium text-sm ml-2">
              Directions
            </Text>
          </Pressable>

          {onPressSave && (
            <Pressable
              onPress={() => onPressSave(place)}
              className={`px-3.5 py-2.5 rounded-full border flex-row items-center justify-center ${
                isSaved
                  ? "bg-[#c2e7ff] border-[#7fcfff]"
                  : "bg-white border-slate-200 active:bg-slate-50"
              }`}
              accessibilityLabel={isSaved ? "Saved in list" : "Save place to list"}
            >
              <Feather
                name="bookmark"
                size={14}
                color={isSaved ? "#004a77" : "#1a73e8"}
              />
              <Text
                className={`font-medium text-xs ml-1.5 ${
                  isSaved ? "text-[#004a77]" : "text-[#1a73e8]"
                }`}
              >
                {isSaved ? "Saved" : "Save"}
              </Text>
            </Pressable>
          )}

          {place.websiteUri && (
            <Pressable
              onPress={() => Linking.openURL(place.websiteUri!).catch(() => {})}
              className="px-3.5 py-2.5 rounded-full border border-slate-200 bg-white active:bg-slate-50 flex-row items-center justify-center"
              accessibilityLabel="Open website"
            >
              <Feather name="globe" size={14} color="#1a73e8" />
              <Text className="text-[#1a73e8] font-medium text-xs ml-1.5">
                Website
              </Text>
            </Pressable>
          )}

          {place.phoneNumber && (
            <Pressable
              onPress={() =>
                Linking.openURL(`tel:${place.phoneNumber}`).catch(() => {})
              }
              className="px-3.5 py-2.5 rounded-full border border-slate-200 bg-white active:bg-slate-50 flex-row items-center justify-center"
              accessibilityLabel="Call place"
            >
              <Feather name="phone" size={14} color="#1a73e8" />
            </Pressable>
          )}
        </View>
      </ScrollView>
    </View>
  );
};
