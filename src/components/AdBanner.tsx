import React, { useEffect } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { capHideBanner, capShowBanner, isCapacitorNative } from "../services/native/capacitor";
import { ADMOB_BANNER_UNIT_ID, getNativeAdMobModule } from "../services/admob";

interface AdBannerProps {
  visible: boolean;
  onPressRemoveAds: () => void;
}

export const AdBanner: React.FC<AdBannerProps> = ({
  visible,
  onPressRemoveAds,
}) => {
  const capNative = isCapacitorNative();

  // Capacitor: native AdMob banner overlays the bottom of the WebView (free tier only)
  useEffect(() => {
    if (!capNative) return;
    if (visible) void capShowBanner();
    else void capHideBanner();
    return () => {
      void capHideBanner();
    };
  }, [capNative, visible]);

  if (!visible) return null;
  if (capNative) return <View style={{ height: 56 }} />; // reserve space under the native banner

  // Render real Google AdMob BannerAd on native iOS/Android EAS builds
  if (Platform.OS !== "web") {
    const admob = getNativeAdMobModule();
    if (admob?.BannerAd && admob?.BannerAdSize) {
      const NativeBanner = admob.BannerAd;
      return (
        <View className="border-t border-slate-200 bg-[#f8f9fa] items-center py-1">
          <NativeBanner
            unitId={ADMOB_BANNER_UNIT_ID}
            size={admob.BannerAdSize.BANNER}
            requestOptions={{ requestNonPersonalizedAdsOnly: true }}
          />
        </View>
      );
    }
  }

  // Clean, subtle AdMob banner slot on Web / Expo Go with "Remove ads" Pro CTA
  return (
    <View className="border-t border-slate-200 bg-[#f8fafd] px-3.5 py-2.5 flex-row items-center justify-between">
      <View className="flex-row items-center flex-1 pr-2">
        <View className="px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 mr-2">
          <Text className="text-[9px] font-bold text-amber-800">AD</Text>
        </View>
        <View className="flex-1">
          <Text className="text-xs font-medium text-[#202124]" numberOfLines={1}>
            Sponsored · AdMob Banner Slot
          </Text>
          <Text className="text-[10px] text-[#70757a]" numberOfLines={1}>
            Free tier · Go ad-free with FootTraffic Pro
          </Text>
        </View>
      </View>

      <Pressable
        onPress={onPressRemoveAds}
        className="px-2.5 py-1 rounded-full bg-indigo-600 active:bg-indigo-700 flex-row items-center"
      >
        <Feather name="zap" size={10} color="#ffffff" />
        <Text className="text-[10px] font-semibold text-white ml-1">
          Remove ads
        </Text>
      </Pressable>
    </View>
  );
};
