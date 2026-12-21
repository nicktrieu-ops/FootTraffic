import React, { useState } from "react";
import { Image, Linking, Pressable, ScrollView, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { buildFreeGoogleMapsDeepLink } from "../services/backendProxy";
import {
  crowdLevelToCommunityStatus,
  getCommunityStatusMeta,
} from "../services/communityReports";
import {
  getCrowdColor,
  getCrowdLabel,
  inferOpenNowByCategory,
} from "../services/crowdEngine";
import { CommunityCrowdStatus, PlaceTraffic } from "../types/place";

interface PlaceDetailSheetProps {
  place: PlaceTraffic;
  isSaved?: boolean;
  extrovertMinCrowd?: number;
  isCheckingLive?: boolean;
  onReportCrowd: (placeId: string, status: CommunityCrowdStatus) => void;
  onCheckLiveTraffic: (place: PlaceTraffic) => void;
  onPressSave?: (place: PlaceTraffic) => void;
  onClose: () => void;
}

const REPORT_OPTIONS: { id: CommunityCrowdStatus; label: string; color: string }[] = [
  { id: "low", label: "Low", color: "#059669" },
  { id: "moderate", label: "Moderate", color: "#d97706" },
  { id: "busy", label: "Busy", color: "#dc2626" },
];

export const PlaceDetailSheet: React.FC<PlaceDetailSheetProps> = ({
  place,
  isSaved = false,
  extrovertMinCrowd = 50,
  isCheckingLive = false,
  onReportCrowd,
  onCheckLiveTraffic,
  onPressSave,
  onClose,
}) => {
  const [showReportPicker, setShowReportPicker] = useState(false);

  const color = getCrowdColor(place.crowdTier);
  const label = getCrowdLabel(place.crowdTier);
  const currentHour = new Date().getHours();
  const isOpen = place.isOpenNow ?? inferOpenNowByCategory(place.category);
  const isIntrovertGem =
    place.crowdLevel <= 45 && (place.rating ?? 0) >= 4.4;
  const isExtrovertHotspot = place.crowdLevel >= extrovertMinCrowd;

  const communityStatus =
    place.communityStatus ?? crowdLevelToCommunityStatus(place.crowdLevel);
  const communityMeta = getCommunityStatusMeta(communityStatus);

  const dayIdx = (new Date().getDay() + 6) % 7;
  const todayHours = place.weekdayHours?.[dayIdx];

  const handleOpenGoogleMapsFree = () => {
    const url = buildFreeGoogleMapsDeepLink(place.name, place.address);
    Linking.openURL(url).catch(() => {});
  };

  return (
    <View
      className="bg-white rounded-t-3xl md:rounded-2xl border border-slate-200/80 overflow-hidden max-h-[84vh]"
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
          className="w-full h-32 bg-slate-100"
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
              <View className="flex-row items-center">
                <View
                  className={`w-1.5 h-1.5 rounded-full mr-1 ${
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
              {place.rating !== undefined && (
                <>
                  <Text className="text-xs text-[#70757a]">·</Text>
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
                </>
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

        {/* Community-Reported Crowd Status + Quick Report Button */}
        <View className="mt-3 p-3 rounded-2xl bg-[#f8f9fa] border border-slate-200/80">
          <View className="flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-2 flex-1">
              <View
                className="px-2.5 py-1 rounded-full flex-row items-center"
                style={{ backgroundColor: communityMeta.bg }}
              >
                <View
                  className="w-2 h-2 rounded-full mr-1.5"
                  style={{ backgroundColor: communityMeta.color }}
                />
                <Text
                  className="text-xs font-semibold"
                  style={{ color: communityMeta.color }}
                >
                  Community: {communityMeta.label}
                </Text>
              </View>
              {place.liveTrafficVerified && (
                <View className="px-2 py-0.5 rounded-full bg-emerald-100">
                  <Text className="text-[10px] font-bold text-emerald-800">
                    Live {place.crowdLevel}%
                  </Text>
                </View>
              )}
            </View>

            <Pressable
              onPress={() => setShowReportPicker((v) => !v)}
              className="px-2.5 py-1 rounded-full bg-white border border-slate-200 active:bg-slate-100 flex-row items-center"
            >
              <Feather name="users" size={11} color="#1a73e8" />
              <Text className="text-[11px] font-medium text-[#1a73e8] ml-1">
                Report Current Crowd
              </Text>
            </Pressable>
          </View>

          {showReportPicker && (
            <View className="flex-row gap-2 mt-2.5 pt-2.5 border-t border-slate-200/70">
              {REPORT_OPTIONS.map((opt) => {
                const active = communityStatus === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => {
                      onReportCrowd(place.id, opt.id);
                      setShowReportPicker(false);
                    }}
                    className={`flex-1 py-1.5 rounded-full items-center border ${
                      active ? "border-transparent" : "bg-white border-slate-200"
                    }`}
                    style={
                      active ? { backgroundColor: opt.color } : undefined
                    }
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        active ? "text-white" : "text-[#3c4043]"
                      }`}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        {todayHours && (
          <Text className="text-[11px] text-[#5f6368] mt-2">{todayHours}</Text>
        )}

        {/* Popular Times Bar Chart */}
        <View className="mt-3.5 pt-3 border-t border-slate-100">
          <View className="flex-row justify-between items-center mb-1.5">
            <Text className="text-xs font-semibold text-[#202124]">
              {place.liveTrafficVerified
                ? `Live traffic (${place.crowdLevel}% ${label})`
                : "Typical crowd pattern"}
            </Text>
            <Text className="text-[11px] text-[#5f6368]">
              Quietest:{" "}
              <Text className="font-semibold text-[#188038]">
                {place.quietestWindow}
              </Text>
            </Text>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View className="flex-row items-end h-16 gap-1.5 px-0.5 pt-1">
              {place.hourlyForecast
                .filter((pt) => pt.hour >= 6 && pt.hour <= 22)
                .map((pt) => {
                  const isNow = pt.hour === currentHour;
                  const barHeight = Math.max(
                    5,
                    Math.round((pt.level / 100) * 44)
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

        {/* Primary Free Action + Secondary In-App Live Traffic + Save */}
        <View className="gap-2 mt-4">
          {/* Primary Free Button ($0 cost) */}
          <Pressable
            onPress={handleOpenGoogleMapsFree}
            className="w-full bg-[#1a73e8] active:bg-[#1557b0] rounded-full py-2.5 px-4 flex-row items-center justify-center"
          >
            <Feather name="external-link" size={14} color="#ffffff" />
            <Text className="text-white font-semibold text-sm ml-2">
              View Live on Google Maps
            </Text>
          </Pressable>

          {/* Secondary Button: Check Live Traffic In-App + Save */}
          <View className="flex-row gap-2">
            <Pressable
              onPress={() => onCheckLiveTraffic(place)}
              disabled={isCheckingLive}
              className="flex-1 bg-indigo-50 active:bg-indigo-100 border border-indigo-200 rounded-full py-2.5 px-3 flex-row items-center justify-center"
            >
              <Feather name="activity" size={14} color="#4f46e5" />
              <Text className="text-indigo-700 font-semibold text-xs ml-1.5">
                {isCheckingLive
                  ? "Checking live…"
                  : place.liveTrafficVerified
                    ? "Refresh Live Traffic"
                    : "Check Live Traffic In-App"}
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
          </View>
        </View>
      </ScrollView>
    </View>
  );
};
