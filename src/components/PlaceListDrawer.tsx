import React, { useState } from "react";
import { FlatList, Linking, Pressable, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { buildFreeGoogleMapsDeepLink } from "../services/backendProxy";
import {
  crowdLevelToCommunityStatus,
  getCommunityStatusMeta,
} from "../services/communityReports";
import { inferOpenNowByCategory } from "../services/crowdEngine";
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
  onReportCrowd: (placeId: string, status: CommunityCrowdStatus) => void;
  onCheckLiveTraffic: (place: PlaceTraffic) => void;
}

const REPORT_OPTIONS: {
  id: CommunityCrowdStatus;
  label: string;
  color: string;
}[] = [
  { id: "low", label: "Low", color: "#059669" },
  { id: "moderate", label: "Moderate", color: "#d97706" },
  { id: "busy", label: "Busy", color: "#dc2626" },
];

export const PlaceListDrawer: React.FC<PlaceListDrawerProps> = ({
  places,
  selectedPlaceId,
  preference,
  vibeMode = "none",
  extrovertMinCrowd = 50,
  savedPlaceIds,
  checkingLiveId,
  onSelectPlace,
  onReportCrowd,
  onCheckLiveTraffic,
}) => {
  const [reportingId, setReportingId] = useState<string | null>(null);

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
            Try switching categories or tapping &quot;Search This Area&quot;.
          </Text>
        </View>
      ) : (
        <FlatList
          data={places}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => {
            const selected = item.id === selectedPlaceId;
            const communityStatus =
              item.communityStatus ??
              crowdLevelToCommunityStatus(item.crowdLevel);
            const communityMeta = getCommunityStatusMeta(communityStatus);
            const isReporting = reportingId === item.id;
            const isChecking = checkingLiveId === item.id;
            const isOpen =
              item.isOpenNow ?? inferOpenNowByCategory(item.category);

            return (
              <Pressable
                onPress={() => onSelectPlace(item)}
                className={`px-4 py-3.5 border-b border-slate-100 ${
                  selected ? "bg-[#e8f0fe]/55" : "bg-white active:bg-slate-50"
                }`}
              >
                {/* Top Info Row */}
                <View className="flex-row items-start justify-between">
                  <View className="flex-1 pr-2.5">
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

                    <View className="flex-row items-center flex-wrap mt-0.5 gap-1.5">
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
                      <Text className="text-xs text-[#70757a]">·</Text>
                      <Text className="text-xs text-[#70757a] capitalize">
                        {item.primaryTypeLabel ?? item.category}
                      </Text>
                      <Text className="text-xs text-[#70757a]">·</Text>
                      <Text className="text-xs text-[#70757a]">
                        {item.distanceKm.toFixed(1)} km
                      </Text>
                      {item.rating !== undefined && (
                        <>
                          <Text className="text-xs text-[#70757a]">·</Text>
                          <Text className="text-xs font-medium text-[#202124]">
                            {item.rating.toFixed(1)}{" "}
                            <Text className="text-[#fbbc04]">★</Text>
                          </Text>
                        </>
                      )}
                    </View>
                  </View>

                  {/* Community-reported Crowd Status Badge */}
                  <View
                    className="px-2.5 py-1 rounded-xl items-center min-w-[70px]"
                    style={{ backgroundColor: communityMeta.bg }}
                  >
                    <Text
                      className="text-xs font-bold"
                      style={{ color: communityMeta.color }}
                    >
                      {communityMeta.label}
                    </Text>
                    <Text className="text-[9px] text-[#70757a]">
                      {item.liveTrafficVerified
                        ? `Live ${item.crowdLevel}%`
                        : "Community"}
                    </Text>
                  </View>
                </View>

                {/* Inline Quick Report Picker */}
                {isReporting && (
                  <View className="flex-row items-center gap-1.5 mt-2">
                    {REPORT_OPTIONS.map((opt) => (
                      <Pressable
                        key={opt.id}
                        onPress={() => {
                          onReportCrowd(item.id, opt.id);
                          setReportingId(null);
                        }}
                        className="flex-1 py-1 rounded-full items-center border border-slate-200 bg-white active:bg-slate-100"
                      >
                        <Text
                          className="text-[11px] font-semibold"
                          style={{ color: opt.color }}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                )}

                {/* Zero-Waste Venue Card Actions */}
                <View className="flex-row items-center flex-wrap gap-1.5 mt-2.5">
                  {/* Primary Free Button: View Live on Google Maps ($0) */}
                  <Pressable
                    onPress={() => {
                      const url = buildFreeGoogleMapsDeepLink(
                        item.name,
                        item.address
                      );
                      Linking.openURL(url).catch(() => {});
                    }}
                    className="bg-[#1a73e8] active:bg-[#1557b0] px-2.5 py-1.5 rounded-full flex-row items-center"
                  >
                    <Feather name="external-link" size={11} color="#ffffff" />
                    <Text className="text-[11px] font-medium text-white ml-1">
                      View Live on Google Maps
                    </Text>
                  </Pressable>

                  {/* Secondary Button: Check Live Traffic In-App */}
                  <Pressable
                    onPress={() => onCheckLiveTraffic(item)}
                    disabled={isChecking}
                    className="bg-indigo-50 active:bg-indigo-100 border border-indigo-200 px-2.5 py-1.5 rounded-full flex-row items-center"
                  >
                    <Feather name="activity" size={11} color="#4f46e5" />
                    <Text className="text-[11px] font-medium text-indigo-700 ml-1">
                      {isChecking ? "Checking…" : "Check Live Traffic In-App"}
                    </Text>
                  </Pressable>

                  {/* Quick Report Current Crowd */}
                  <Pressable
                    onPress={() =>
                      setReportingId(isReporting ? null : item.id)
                    }
                    className="bg-[#f1f3f4] active:bg-slate-200 px-2.5 py-1.5 rounded-full flex-row items-center"
                  >
                    <Feather name="users" size={11} color="#3c4043" />
                    <Text className="text-[11px] font-medium text-[#3c4043] ml-1">
                      Report Current Crowd
                    </Text>
                  </Pressable>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
};
