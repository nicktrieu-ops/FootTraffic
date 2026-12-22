// Quiet ads only: a subtle bottom banner (free tier). No rewarded video, no interstitials.
import { Platform } from "react-native";

// Official Google AdMob test ad unit IDs (override via env vars for App Store / Play Store production)
export const ADMOB_BANNER_UNIT_ID =
  Platform.OS === "ios"
    ? process.env.EXPO_PUBLIC_ADMOB_BANNER_IOS ??
      "ca-app-pub-3940256099942544/2934735716"
    : process.env.EXPO_PUBLIC_ADMOB_BANNER_ANDROID ??
      "ca-app-pub-3940256099942544/6300978111";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getNativeAdMobModule(): any | null {
  if (Platform.OS === "web") return null;
  try {
    const modName = "react-native-google-mobile-ads";
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require(modName);
  } catch {
    return null;
  }
}
