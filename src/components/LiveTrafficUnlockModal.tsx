import React, { useEffect, useState } from "react";
import { Linking, Modal, Pressable, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { buildFreeGoogleMapsDeepLink } from "../services/backendProxy";
import { PlaceTraffic } from "../types/place";

interface LiveTrafficUnlockModalProps {
  visible: boolean;
  place: PlaceTraffic | null;
  reason?: string | null;
  onUnlockWithAd: (place: PlaceTraffic) => void;
  onUpgradeToPro: (place: PlaceTraffic) => void;
  onClose: () => void;
}

export const LiveTrafficUnlockModal: React.FC<LiveTrafficUnlockModalProps> = ({
  visible,
  place,
  reason,
  onUnlockWithAd,
  onUpgradeToPro,
  onClose,
}) => {
  const [adCountdown, setAdCountdown] = useState<number | null>(null);

  useEffect(() => {
    if (!visible) setAdCountdown(null);
  }, [visible]);

  useEffect(() => {
    if (adCountdown === null || !place) return;
    if (adCountdown <= 0) {
      setAdCountdown(null);
      onUnlockWithAd(place);
      return;
    }
    const timer = setTimeout(() => setAdCountdown((c) => (c ?? 1) - 1), 1000);
    return () => clearTimeout(timer);
  }, [adCountdown, place, onUnlockWithAd]);

  if (!place) return null;

  const freeMapsUrl = buildFreeGoogleMapsDeepLink(place.name, place.address);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View className="flex-1 bg-slate-900/50 items-center justify-center p-5">
        <View className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl border border-slate-200">
          <View className="flex-row items-center justify-between mb-2">
            <View className="flex-row items-center gap-2">
              <View className="w-8 h-8 rounded-full bg-indigo-50 items-center justify-center">
                <Feather name="activity" size={16} color="#4f46e5" />
              </View>
              <Text className="text-base font-bold text-[#202124]">
                Unlock Live Traffic
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              className="p-1.5 rounded-full bg-[#f1f3f4]"
              accessibilityLabel="Close unlock modal"
            >
              <Feather name="x" size={16} color="#5f6368" />
            </Pressable>
          </View>

          <Text className="text-xs text-[#5f6368] leading-5 mb-4">
            {reason ??
              `Check real-time in-app crowd density for ${place.name}. Free users can watch a short ad to unlock a live lookup, or upgrade to Pro (150 live lookups/month).`}
          </Text>

          {adCountdown !== null ? (
            <View className="bg-slate-900 rounded-2xl p-5 items-center justify-center mb-3">
              <Feather name="play-circle" size={28} color="#34d399" />
              <Text className="text-white font-semibold text-sm mt-2">
                Watching short sponsored ad…
              </Text>
              <Text className="text-emerald-400 font-bold text-xs mt-1">
                Unlocking live traffic in {adCountdown}s
              </Text>
            </View>
          ) : (
            <View className="gap-2.5">
              {/* Option 1: Watch Short Ad to Unlock */}
              <Pressable
                onPress={() => setAdCountdown(2)}
                className="bg-[#1a73e8] active:bg-[#1557b0] rounded-full py-3 px-4 flex-row items-center justify-center"
              >
                <Feather name="play-circle" size={16} color="#ffffff" />
                <Text className="text-white font-semibold text-sm ml-2">
                  Watch Short Ad to Unlock
                </Text>
              </Pressable>

              {/* Option 2: Upgrade to Pro */}
              <Pressable
                onPress={() => onUpgradeToPro(place)}
                className="bg-indigo-600 active:bg-indigo-700 rounded-full py-3 px-4 flex-row items-center justify-center"
              >
                <Feather name="zap" size={15} color="#ffffff" />
                <Text className="text-white font-semibold text-sm ml-2">
                  Upgrade to Pro (150/mo)
                </Text>
              </Pressable>

              {/* Free zero-cost Google Maps alternative */}
              <Pressable
                onPress={() => {
                  Linking.openURL(freeMapsUrl).catch(() => {});
                  onClose();
                }}
                className="py-2.5 px-4 rounded-full border border-slate-200 bg-white active:bg-slate-50 flex-row items-center justify-center mt-1"
              >
                <Feather name="external-link" size={14} color="#188038" />
                <Text className="text-[#188038] font-medium text-xs ml-1.5">
                  View Live on Google Maps (Free)
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
};
