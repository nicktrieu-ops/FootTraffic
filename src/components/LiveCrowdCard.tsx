import React from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { buildFreeGoogleMapsDeepLink, LiveTrafficResponse } from "../services/backendProxy";
import { baselineCrowd, computeQuietScore, loadCheckins } from "../services/quietScore";
import { openExternalLink } from "../services/native/openExternal";
import { PlaceTraffic } from "../types/place";

interface Props {
  visible: boolean;
  place: PlaceTraffic | null;
  data?: LiveTrafficResponse | null;
  notice?: string | null;
  onClose: () => void;
}

const LEVEL_LABEL: Record<string, string> = {
  empty: "Empty",
  quiet: "Quiet",
  moderate: "Moderate",
  packed: "Packed",
};

function fmtHour(h: number): string {
  const n = ((h % 24) + 24) % 24;
  const ap = n < 12 ? "AM" : "PM";
  return `${n % 12 === 0 ? 12 : n % 12} ${ap}`;
}

/** Calm "Check Live Crowd" card: community vibes, estimated quiet hours, 1-tap Google Maps verify. */
export const LiveCrowdCard: React.FC<Props> = ({ visible, place, data, notice, onClose }) => {
  if (!place) return null;
  const t = data?.traffic;

  const local = loadCheckins().filter((c) => c.venueId === place.id);
  const recent =
    t?.recentCheckins ??
    [...local]
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 5)
      .map((c) => ({
        level: c.level,
        soloFriendly: c.soloFriendly,
        minutesAgo: Math.max(0, Math.round((Date.now() - c.createdAt) / 60000)),
      }));

  const score = t?.quietScore ?? computeQuietScore({ category: place.category, checkins: local }).quietScore;
  const levels = Array.from({ length: 24 }, (_, h) => baselineCrowd(place.category, h));
  const quietHours =
    t?.quietHours ??
    levels
      .map((level, hour) => ({ level, hour }))
      .filter((p) => p.hour >= 7 && p.hour <= 21)
      .sort((a, b) => a.level - b.level)
      .slice(0, 3)
      .sort((a, b) => a.hour - b.hour)
      .map((p) => `${fmtHour(p.hour)} – ${fmtHour(p.hour + 1)}`);

  const isLive = t?.provider === "besttime_live";
  const usage = data?.usage;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} className="flex-1 bg-black/40 items-center justify-center px-4">
        <Pressable
          onPress={() => {}}
          className="w-full max-w-md bg-white rounded-3xl p-5 border border-slate-200"
        >
          <View className="flex-row items-start justify-between">
            <View className="flex-1 pr-3">
              <Text className="text-[11px] font-semibold uppercase tracking-wider text-[#5f6368]">
                {isLive ? "Live crowd" : "Community crowd"}
              </Text>
              <Text className="text-lg font-semibold text-[#202124]" numberOfLines={2}>
                {place.name}
              </Text>
            </View>
            <Pressable onPress={onClose} className="p-2 rounded-full bg-[#f1f3f4]">
              <Feather name="x" size={16} color="#5f6368" />
            </Pressable>
          </View>

          {notice && (
            <View className="mt-3 p-2.5 rounded-xl bg-amber-50 border border-amber-200">
              <Text className="text-xs text-amber-900">{notice}</Text>
            </View>
          )}

          <View className="mt-3 flex-row items-center gap-3">
            <View className="px-3 py-2 rounded-2xl bg-emerald-50 border border-emerald-200">
              <Text className="text-2xl font-bold text-emerald-800">{score}%</Text>
              <Text className="text-[10px] text-emerald-800">Quiet Score</Text>
            </View>
            <Text className="flex-1 text-xs text-[#5f6368]">
              {isLive
                ? "Live busyness right now, blended with community vibes."
                : "Estimated from community vibe checks and typical hours. No paid credit used."}
            </Text>
          </View>

          <Text className="mt-4 text-[13px] font-semibold text-[#202124]">Recent vibe checks</Text>
          {recent.length === 0 ? (
            <Text className="text-xs text-[#70757a] mt-1">
              No check-ins in the last 3 hours. Be the first from the venue page.
            </Text>
          ) : (
            recent.map((r, i) => (
              <Text key={i} className="text-xs text-[#3c4043] mt-1">
                • {LEVEL_LABEL[r.level] ?? r.level}
                {r.soloFriendly ? " · solo-friendly seating" : ""} · {r.minutesAgo} min ago
              </Text>
            ))
          )}

          <Text className="mt-4 text-[13px] font-semibold text-[#202124]">Estimated quiet hours today</Text>
          {quietHours.map((q) => (
            <Text key={q} className="text-xs text-[#3c4043] mt-1">
              • {q}
            </Text>
          ))}

          {usage?.tier === "free" && usage.freeChecksRemaining !== undefined && (
            <Text className="mt-3 text-[11px] text-[#70757a]">
              {usage.freeChecksRemaining} free live check{usage.freeChecksRemaining === 1 ? "" : "s"} left this
              month
              {usage.bonusChecks ? ` · ${usage.bonusChecks} bonus` : ""}
            </Text>
          )}

          <Pressable
            onPress={() => openExternalLink(buildFreeGoogleMapsDeepLink(place.name, place.address))}
            className="mt-4 py-3 rounded-full bg-[#1a73e8] active:bg-[#1558b0] items-center flex-row justify-center"
          >
            <Feather name="map-pin" size={14} color="#ffffff" />
            <Text className="ml-2 text-sm font-semibold text-white">Verify Live on Google Maps</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
};
