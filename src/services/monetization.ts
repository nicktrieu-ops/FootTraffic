import { capHasEntitlement, capInitPurchases, capPurchase, capPurchasesReady, capRestore, isCapacitorNative } from "./native/capacitor";
import { Platform } from "react-native";

export type ProPlanId = "pro_monthly" | "pro_annual";

export interface ProPlanConfig {
  id: ProPlanId;
  productId: string;
  title: string;
  priceString: string;
  periodLabel: string;
  monthlyEquivalent: string;
  badge?: string;
}

export const FREE_MAX_SAVED_VENUES = 3;
export const PRO_MONTHLY_LOOKUP_LIMIT = 120;
export const REVENUECAT_ENTITLEMENT_ID = "pro";

export const PRO_PLANS: Record<ProPlanId, ProPlanConfig> = {
  pro_annual: {
    id: "pro_annual",
    productId: "foottraffic_pro_annual",
    title: "Pro Annual",
    priceString: "$19.99",
    periodLabel: "/ year",
    monthlyEquivalent: "Just $1.67 / mo",
    badge: "SAVE 44% — $1.67/mo",
  },
  pro_monthly: {
    id: "pro_monthly",
    productId: "foottraffic_pro_monthly",
    title: "Pro Monthly",
    priceString: "$2.99",
    periodLabel: "/ month",
    monthlyEquivalent: "Billed monthly",
  },
};

const RC_IOS_KEY = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY ?? "";
const RC_ANDROID_KEY = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY ?? "";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let purchasesModule: any = null;
let configured = false;

async function getNativePurchases() {
  if (Platform.OS === "web") return null;
  if (purchasesModule) return purchasesModule;
  try {
    // Dynamically resolved only on native EAS builds where react-native-purchases is installed
    const modName = "react-native-purchases";
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const loaded = require(modName);
    purchasesModule = loaded?.default ?? loaded;
    return purchasesModule;
  } catch {
    return null;
  }
}

export async function initializeRevenueCat(appUserId: string): Promise<void> {
  if (isCapacitorNative()) {
    await capInitPurchases(appUserId, RC_ANDROID_KEY);
    return;
  }
  if (configured || Platform.OS === "web") return;
  const apiKey = Platform.OS === "ios" ? RC_IOS_KEY : RC_ANDROID_KEY;
  if (!apiKey) return;

  const Purchases = await getNativePurchases();
  if (!Purchases) return;

  try {
    Purchases.configure({ apiKey, appUserID: appUserId });
    configured = true;
  } catch {
    // Ignore if running inside Expo Go without native billing
  }
}

export async function checkProEntitlement(): Promise<boolean> {
  if (isCapacitorNative()) return capHasEntitlement(REVENUECAT_ENTITLEMENT_ID);
  if (Platform.OS === "web") return false;
  const Purchases = await getNativePurchases();
  if (!Purchases || !configured) return false;
  try {
    const info = await Purchases.getCustomerInfo();
    return Boolean(info?.entitlements?.active?.[REVENUECAT_ENTITLEMENT_ID]);
  } catch {
    return false;
  }
}

export async function purchaseProPlan(
  planId: ProPlanId
): Promise<{ success: boolean; isPro: boolean; error?: string }> {
  const plan = PRO_PLANS[planId];

  if (isCapacitorNative() && capPurchasesReady()) {
    const r = await capPurchase(plan.productId, REVENUECAT_ENTITLEMENT_ID);
    return { success: r.success, isPro: r.success, error: r.error };
  }

  if (Platform.OS !== "web") {
    const Purchases = await getNativePurchases();
    if (Purchases && configured) {
      try {
        const offerings = await Purchases.getOfferings();
        const packages = offerings?.current?.availablePackages ?? [];
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const match = packages.find((pkg: any) =>
          String(pkg?.product?.identifier ?? "").includes(plan.productId)
        );
        if (match) {
          const { customerInfo } = await Purchases.purchasePackage(match);
          const active = Boolean(
            customerInfo?.entitlements?.active?.[REVENUECAT_ENTITLEMENT_ID]
          );
          return { success: active, isPro: active };
        }
      } catch (err) {
        return {
          success: false,
          isPro: false,
          error:
            err instanceof Error ? err.message : "Purchase cancelled or failed",
        };
      }
    }
  }

  // Web / sandbox preview fallback so users can test the full Pro flow immediately
  return { success: true, isPro: true };
}

export async function restoreProPurchases(): Promise<{
  isPro: boolean;
  message: string;
}> {
  if (isCapacitorNative() && capPurchasesReady()) {
    const active = await capRestore(REVENUECAT_ENTITLEMENT_ID);
    return {
      isPro: active,
      message: active
        ? "FootTraffic Pro subscription restored!"
        : "No active Pro subscription found for this store account.",
    };
  }
  if (Platform.OS !== "web") {
    const Purchases = await getNativePurchases();
    if (Purchases && configured) {
      try {
        const info = await Purchases.restorePurchases();
        const active = Boolean(
          info?.entitlements?.active?.[REVENUECAT_ENTITLEMENT_ID]
        );
        return {
          isPro: active,
          message: active
            ? "FootTraffic Pro subscription restored!"
            : "No active Pro subscription found for this store account.",
        };
      } catch {
        return {
          isPro: false,
          message: "Unable to restore purchases right now.",
        };
      }
    }
  }
  return {
    isPro: false,
    message: "No previous web subscription found.",
  };
}
