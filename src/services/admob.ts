import { Platform } from "react-native";

// Official Google AdMob test ad unit IDs (override via env vars for App Store / Play Store production)
export const ADMOB_BANNER_UNIT_ID =
  Platform.OS === "ios"
    ? process.env.EXPO_PUBLIC_ADMOB_BANNER_IOS ??
      "ca-app-pub-3940256099942544/2934735716"
    : process.env.EXPO_PUBLIC_ADMOB_BANNER_ANDROID ??
      "ca-app-pub-3940256099942544/6300978111";

export const ADMOB_REWARDED_UNIT_ID =
  Platform.OS === "ios"
    ? process.env.EXPO_PUBLIC_ADMOB_REWARDED_IOS ??
      "ca-app-pub-3940256099942544/1712485313"
    : process.env.EXPO_PUBLIC_ADMOB_REWARDED_ANDROID ??
      "ca-app-pub-3940256099942544/5224354917";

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

/**
 * Triggers a native AdMob Rewarded Video Ad on iOS/Android when available.
 * Returns { rewarded: true, token } when the user finishes watching.
 * On web or Expo Go, returns { rewarded: false, useWebFallback: true } so the modal runs its short preview countdown.
 */
export async function showNativeRewardedAd(): Promise<{
  rewarded: boolean;
  token?: string;
  useWebFallback?: boolean;
}> {
  const admob = getNativeAdMobModule();
  if (!admob?.RewardedAd || !admob?.RewardedAdEventType) {
    return { rewarded: false, useWebFallback: true };
  }

  return new Promise((resolve) => {
    try {
      const rewarded = admob.RewardedAd.createForAdRequest(
        ADMOB_REWARDED_UNIT_ID,
        { requestNonPersonalizedAdsOnly: true }
      );

      let earned = false;

      const unsubLoaded = rewarded.addAdEventListener(
        admob.RewardedAdEventType.LOADED,
        () => {
          rewarded.show();
        }
      );

      const unsubEarned = rewarded.addAdEventListener(
        admob.RewardedAdEventType.EARNED_REWARD,
        () => {
          earned = true;
        }
      );

      const unsubClosed = rewarded.addAdEventListener(
        admob.AdEventType?.CLOSED ?? "closed",
        () => {
          unsubLoaded();
          unsubEarned();
          unsubClosed();
          resolve({
            rewarded: earned,
            token: earned ? `admob-rewarded-${Date.now()}` : undefined,
          });
        }
      );

      rewarded.load();
    } catch {
      resolve({ rewarded: false, useWebFallback: true });
    }
  });
}
