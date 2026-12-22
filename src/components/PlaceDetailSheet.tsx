import { openExternalLink } from "../services/native/openExternal";
import React, { useMemo, useState } from "react";
import { Image, Linking, Pressable, ScrollView, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { hasQuietAlert, toggleQuietAlert } from "../services/quietAlerts";
import { buildFreeGoogleMapsDeepLink, submitCheckinViaProxy } from "../services/backendProxy";
import {
  computeQuietScore,
  loadCheckins,
  saveCheckin,
  VIBE_OPTIONS,
  vibeToCommunityStatus,
  VibeLevel,
} from "../services/quietScore";
import {
  crowdLevelToCommunityStatus,
  getCommunityStatusMeta,
} from "../services/communityReports";
import {
  computeHourlyBellCurveStats,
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
  userTier?: "free" | "pro";
  onRequestPaywall?: (reason: string) => void;
}

const REPORT_OPTIONS: { id: CommunityCrowdStatus; label: string; color: string }[] = [
  { id: "low", label: "Low", color: "#059669" },
  { id: "moderate", label: "Moderate", color: "#d97706" },
  { id: "busy", label: "Busy", color: "#dc2626" },
];

const DAY_LABELS = [
  "Sundays",
  "Mondays",
  "Tuesdays",
  "Wednesdays",
  "Thursdays",
  "Fridays",
  "Saturdays",
];

// Subtle day-of-week multiplier so switching days previews realistic weekday vs weekend curves
const DAY_MULTIPLIERS = [1.08, 0.92, 0.95, 0.98, 1.02, 1.12, 1.16];

export const PlaceDetailSheet: React.FC<PlaceDetailSheetProps> = ({
  place,
  isSaved = false,
  extrovertMinCrowd = 50,
  isCheckingLive = false,
  onReportCrowd,
  onCheckLiveTraffic,
  onPressSave,
  onClose,
  userTier = "free",
  onRequestPaywall,
}) => {
  const [alertOn, setAlertOn] = useState(() => hasQuietAlert(place.id));
  const [showReportPicker, setShowReportPicker] = useState(false);
  const [soloSeating, setSoloSeating] = useState(true);
  const [vibeMsg, setVibeMsg] = useState<string | null>(null);
  const [checkinTick, setCheckinTick] = useState(0);
  const todayJsDay = new Date().getDay();
  const [selectedDay, setSelectedDay] = useState<number>(todayJsDay);
  const [showDayPicker, setShowDayPicker] = useState(false);
  const [selectedHour, setSelectedHour] = useState<number | null>(null);

  const quiet = useMemo(
    () =>
      computeQuietScore({
        category: place.category,
        checkins: loadCheckins().filter((c) => c.venueId === place.id),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [place.id, place.category, checkinTick]
  );

  const submitVibe = (level: VibeLevel) => {
    const res = saveCheckin({
      venueId: place.id,
      level,
      soloFriendly: soloSeating,
      createdAt: Date.now(),
    });
    onReportCrowd(place.id, vibeToCommunityStatus(level));
    submitCheckinViaProxy(place.id, level, soloSeating).catch(() => {});
    setCheckinTick((t) => t + 1);
    setShowReportPicker(false);
    setVibeMsg(
      res.awarded
        ? `Thanks! +1 Live Check credit (${res.credits} banked)`
        : "Thanks! Vibe updated (credit already earned for this spot recently)"
    );
    setTimeout(() => setVibeMsg(null), 4000);
  };

  const label = getCrowdLabel(place.crowdTier);
  const currentHour = new Date().getHours();
  const isOpen = place.isOpenNow ?? inferOpenNowByCategory(place.category);
  const isIntrovertGem =
    place.crowdLevel <= 45 && (place.rating ?? 0) >= 4.4;
  const isExtrovertHotspot = place.crowdLevel >= extrovertMinCrowd;

  const communityStatus =
    place.communityStatus ?? crowdLevelToCommunityStatus(place.crowdLevel);
  const communityMeta = getCommunityStatusMeta(communityStatus);

  const dayIdx = (todayJsDay + 6) % 7;
  const todayHours = place.weekdayHours?.[dayIdx];

  const isViewingToday = selectedDay === todayJsDay;
  const dayFactor =
    DAY_MULTIPLIERS[selectedDay] / DAY_MULTIPLIERS[todayJsDay];

  const chartPoints = place.hourlyForecast
    .filter((pt) => pt.hour >= 6 && pt.hour <= 22)
    .map((pt) => ({
      ...pt,
      level: Math.max(
        5,
        Math.min(100, Math.round(pt.level * (isViewingToday ? 1 : dayFactor)))
      ),
    }));

  const bellStats = computeHourlyBellCurveStats(chartPoints);
  const currentLiveExceedsBellCurve =
    place.crowdLevel > bellStats.upperDeviationThreshold;

  const livePhrase = currentLiveExceedsBellCurve
    ? "Busier than usual — peak hours"
    : place.crowdLevel <= 30
      ? "Good breathing room"
      : place.crowdLevel <= 55
        ? "Moderately lively"
        : "Peak hours right now";

  const activePoint =
    selectedHour !== null
      ? chartPoints.find((p) => p.hour === selectedHour) ?? null
      : null;

  const handleOpenGoogleMapsFree = () => {
    const url = buildFreeGoogleMapsDeepLink(place.name, place.address);
    openExternalLink(url);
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
              <Feather name="check-circle" size={11} color="#1a73e8" />
              <Text className="text-[11px] font-medium text-[#1a73e8] ml-1">
                Submit Vibe Check
              </Text>
            </Pressable>
          </View>

          {/* Quiet Score + tags (zero API cost estimate) */}
          <View className="flex-row flex-wrap items-center gap-1.5 mt-2.5">
            <View className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200">
              <Text className="text-[11px] font-bold text-emerald-800">
                Quiet Score {quiet.quietScore}%
              </Text>
            </View>
            {quiet.tags.map((t) => (
              <View key={t} className="px-2 py-0.5 rounded-full bg-white border border-slate-200">
                <Text className="text-[10px] font-medium text-[#3c4043]">{t}</Text>
              </View>
            ))}
            <Text className="text-[10px] text-[#70757a]">
              {quiet.checkinCount > 0
                ? `${quiet.checkinCount} recent check-in${quiet.checkinCount > 1 ? "s" : ""}`
                : "Estimated"}
            </Text>
          </View>

          {showReportPicker && (
            <View className="mt-2.5 pt-2.5 border-t border-slate-200/70">
              <Text className="text-[11px] text-[#5f6368] mb-1.5">
                How is it right now? Tap one to submit (+1 Live Check credit)
              </Text>
              <View className="flex-row gap-2">
                {VIBE_OPTIONS.map((opt) => (
                  <Pressable
                    key={opt.id}
                    onPress={() => submitVibe(opt.id)}
                    className="flex-1 py-1.5 rounded-full items-center border border-slate-200 bg-white active:bg-slate-100"
                  >
                    <Text className="text-xs font-semibold" style={{ color: opt.color }}>
                      {opt.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Pressable
                onPress={() => setSoloSeating((v) => !v)}
                className="flex-row items-center mt-2"
              >
                <Feather
                  name={soloSeating ? "check-square" : "square"}
                  size={14}
                  color="#1a73e8"
                />
                <Text className="text-[11px] text-[#3c4043] ml-1.5">
                  Solo-friendly seating available
                </Text>
              </Pressable>
            </View>
          )}
          {vibeMsg && (
            <Text className="text-[11px] font-medium text-emerald-700 mt-2">{vibeMsg}</Text>
          )}
        </View>

        {todayHours && (
          <Text className="text-[11px] text-[#5f6368] mt-2">{todayHours}</Text>
        )}

        {/* Google Maps-style Popular Times Chart with +1σ Bell Curve Deviation */}
        <View className="mt-3.5 pt-3.5 border-t border-slate-200/80">
          {/* Header: Popular times + Day selector pill */}
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              <Text className="text-[15px] font-semibold text-[#202124]">
                Popular times
              </Text>
              <Pressable
                onPress={() => setShowDayPicker((v) => !v)}
                className="flex-row items-center px-2.5 py-1 rounded-lg bg-[#f1f3f4] active:bg-slate-200"
              >
                <Text className="text-xs font-medium text-[#202124]">
                  {DAY_LABELS[selectedDay]}
                </Text>
                <Feather
                  name={showDayPicker ? "chevron-up" : "chevron-down"}
                  size={13}
                  color="#3c4043"
                  style={{ marginLeft: 4 }}
                />
              </Pressable>
            </View>
            <Text className="text-[11px] text-[#5f6368]">
              Quietest:{" "}
              <Text className="font-semibold text-[#188038]">
                {place.quietestWindow}
              </Text>
            </Text>
          </View>

          {showDayPicker && (
            <View className="flex-row flex-wrap gap-1.5 mt-2">
              {DAY_LABELS.map((dayName, idx) => {
                const active = idx === selectedDay;
                return (
                  <Pressable
                    key={dayName}
                    onPress={() => {
                      setSelectedDay(idx);
                      setShowDayPicker(false);
                      setSelectedHour(null);
                    }}
                    className={`px-2.5 py-1 rounded-full border ${
                      active
                        ? "bg-[#1a73e8] border-[#1a73e8]"
                        : "bg-white border-slate-200"
                    }`}
                  >
                    <Text
                      className={`text-[11px] font-medium ${
                        active ? "text-white" : "text-[#3c4043]"
                      }`}
                    >
                      {dayName.slice(0, 3)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          {/* LIVE status line (Google Maps style) */}
          <View className="flex-row items-center justify-between mt-2 pb-2 border-b border-dashed border-slate-200">
            <View className="flex-row items-center gap-2 flex-1">
              {isViewingToday && (
                <View className="px-1.5 py-0.5 rounded bg-[#d93025]">
                  <Text className="text-[10px] font-bold text-white tracking-wider">
                    LIVE
                  </Text>
                </View>
              )}
              <Text
                className={`text-xs italic flex-shrink ${
                  currentLiveExceedsBellCurve && isViewingToday
                    ? "text-[#d93025] font-medium"
                    : "text-[#5f6368]"
                }`}
                numberOfLines={1}
              >
                {activePoint
                  ? `${activePoint.label}: ${activePoint.level}%${
                      activePoint.level > bellStats.upperDeviationThreshold
                        ? " · Above bell curve (Introverts avoid)"
                        : " · Within normal range"
                    }`
                  : isViewingToday
                    ? `${livePhrase} (${place.crowdLevel}% ${label})`
                    : `Typical ${DAY_LABELS[selectedDay].toLowerCase()} pattern`}
              </Text>
            </View>
          </View>

          {/* Bar Chart with < / > Day Chevrons & +1σ Threshold Line */}
          <View className="flex-row items-center mt-2">
            <Pressable
              onPress={() => {
                setSelectedDay((d) => (d + 6) % 7);
                setSelectedHour(null);
              }}
              className="p-1 rounded-full active:bg-slate-100"
              accessibilityLabel="Previous day"
            >
              <Feather name="chevron-left" size={16} color="#5f6368" />
            </Pressable>

            <View className="flex-1 relative">
              {/* +1σ Standard Bell Curve Deviation Threshold Dashed Line */}
              <View
                pointerEvents="none"
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  bottom:
                    20 +
                    Math.max(
                      6,
                      Math.round((bellStats.upperDeviationThreshold / 100) * 56)
                    ),
                  borderTopWidth: 1,
                  borderStyle: "dashed",
                  borderColor: "rgba(217, 48, 37, 0.45)",
                  zIndex: 2,
                }}
              />

              <View className="flex-row items-end justify-between h-[78px] px-0.5">
                {chartPoints.map((pt) => {
                  const isNow = isViewingToday && pt.hour === currentHour;
                  const isAboveStdDev =
                    pt.level > bellStats.upperDeviationThreshold;
                  const typicalHeight = Math.max(
                    4,
                    Math.round((pt.level / 100) * 56)
                  );
                  const liveHeight = isNow
                    ? Math.max(4, Math.round((place.crowdLevel / 100) * 56))
                    : 0;
                  const isSelectedBar = selectedHour === pt.hour;
                  // Red when above standard bell curve deviation (+1σ) so introverts know to avoid
                  const barColor = isAboveStdDev ? "#d93025" : "#45939e";

                  return (
                    <Pressable
                      key={pt.hour}
                      onPress={() =>
                        setSelectedHour(isSelectedBar ? null : pt.hour)
                      }
                      className="flex-1 items-center mx-[1px]"
                    >
                      <View className="w-full h-[58px] justify-end items-center border-b border-slate-300">
                        {isNow ? (
                          <View className="w-full items-center justify-end relative">
                            {/* Translucent typical background bar */}
                            <View
                              className="w-full rounded-t-[3px]"
                              style={{
                                height: typicalHeight,
                                backgroundColor: isAboveStdDev
                                  ? "rgba(217, 48, 37, 0.18)"
                                  : "#e8eaed",
                              }}
                            />
                            {/* Overlaid LIVE bar (Google Maps style) */}
                            <View
                              className="w-full rounded-t-[3px] absolute bottom-0"
                              style={{
                                height: liveHeight,
                                backgroundColor: currentLiveExceedsBellCurve
                                  ? "#d93025"
                                  : "#e05252",
                                borderWidth: isSelectedBar ? 1 : 0,
                                borderColor: "#202124",
                              }}
                            />
                          </View>
                        ) : (
                          <View
                            className="w-full rounded-t-[3px]"
                            style={{
                              height: typicalHeight,
                              backgroundColor: barColor,
                              opacity:
                                selectedHour !== null && !isSelectedBar
                                  ? 0.55
                                  : 1,
                            }}
                          />
                        )}
                      </View>
                      <Text
                        className={`text-[9px] mt-1 ${
                          isNow
                            ? "font-bold text-[#202124]"
                            : "text-[#70757a]"
                        }`}
                      >
                        {pt.hour % 3 === 0 ? pt.label : ""}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <Pressable
              onPress={() => {
                setSelectedDay((d) => (d + 1) % 7);
                setSelectedHour(null);
              }}
              className="p-1 rounded-full active:bg-slate-100"
              accessibilityLabel="Next day"
            >
              <Feather name="chevron-right" size={16} color="#5f6368" />
            </Pressable>
          </View>

          {/* Legend explaining standard bell-curve deviation for introverts */}
          <View className="flex-row items-center justify-between flex-wrap gap-1.5 mt-2">
            <View className="flex-row items-center gap-3">
              <View className="flex-row items-center">
                <View className="w-2.5 h-2.5 rounded-sm bg-[#45939e] mr-1" />
                <Text className="text-[10px] text-[#5f6368]">Normal curve</Text>
              </View>
              <View className="flex-row items-center">
                <View className="w-2.5 h-2.5 rounded-sm bg-[#d93025] mr-1" />
                <Text className="text-[10px] font-medium text-[#d93025]">
                  Above +1σ ({bellStats.upperDeviationThreshold}%+) · Introverts avoid
                </Text>
              </View>
            </View>
          </View>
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

          {/* Alert Me When Quiet (Pro; Free users see the calm paywall) */}
          <Pressable
            onPress={() => {
              if (userTier !== "pro") {
                onRequestPaywall?.("Quiet-time alerts are a Pro feature.");
                return;
              }
              const on = toggleQuietAlert(place.id);
              setAlertOn(on);
              setVibeMsg(on ? "We'll alert you when it's quiet." : "Quiet alert turned off.");
              setTimeout(() => setVibeMsg(null), 3000);
            }}
            className="bg-white border border-slate-200 rounded-full py-2.5 px-3 flex-row items-center justify-center"
          >
            <Feather name={alertOn ? "bell-off" : "bell"} size={14} color="#4f46e5" />
            <Text className="text-indigo-700 font-semibold text-xs ml-1.5">
              {alertOn ? "Alerts on · tap to turn off" : "Alert Me When Quiet"}
            </Text>
          </Pressable>

          {/* Secondary Button: Check Live Crowd + Save */}
          <View className="flex-row gap-2">
            <Pressable
              onPress={() => onCheckLiveTraffic(place)}
              disabled={isCheckingLive}
              className="flex-1 bg-indigo-50 active:bg-indigo-100 border border-indigo-200 rounded-full py-2.5 px-3 flex-row items-center justify-center"
            >
              <Feather name="activity" size={14} color="#4f46e5" />
              <Text className="text-indigo-700 font-semibold text-xs ml-1.5">
                {isCheckingLive
                  ? "Checking…"
                  : "Check Live Crowd"}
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
