/**
 * Capacitor (Android) bridge. Every function is a safe no-op / fallback on plain web & Expo builds.
 * Native plugins are loaded lazily so the web bundle keeps working without a native shell.
 */
import { Capacitor } from "@capacitor/core";

export function isCapacitorNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

// ---------- App shell: status bar ----------
export async function initCapacitorShell(): Promise<void> {
  if (!isCapacitorNative()) return;
  try {
    const { StatusBar, Style } = await import("@capacitor/status-bar");
    await StatusBar.setStyle({ style: Style.Light });
    await StatusBar.setBackgroundColor({ color: "#FFFFFF" });
    await StatusBar.setOverlaysWebView({ overlay: false });
  } catch {
    // ignore
  }
}

// ---------- External links (Google Maps deep links leave the webview) ----------
export async function openExternalUrl(url: string): Promise<boolean> {
  if (!isCapacitorNative()) return false;
  try {
    const { Browser } = await import("@capacitor/browser");
    await Browser.open({ url });
    return true;
  } catch {
    return false;
  }
}

// ---------- Geolocation (native fine/coarse permission prompt) ----------
export async function getCapacitorPosition(): Promise<{ lat: number; lng: number } | null> {
  if (!isCapacitorNative()) return null;
  try {
    const { Geolocation } = await import("@capacitor/geolocation");
    const perm = await Geolocation.requestPermissions({ permissions: ["location", "coarseLocation"] });
    if (perm.location !== "granted" && perm.coarseLocation !== "granted") return null;
    const pos = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 10000 });
    return { lat: pos.coords.latitude, lng: pos.coords.longitude };
  } catch {
    return null;
  }
}

// ---------- AdMob (free tier only; quiet bottom banner; Google official Android test ID) ----------
export const CAP_ADMOB_BANNER_ID =
  process.env.EXPO_PUBLIC_ADMOB_BANNER_ANDROID ?? "ca-app-pub-3940256099942544/6300978111";

let admobReady = false;
async function ensureAdMob() {
  const mod = await import("@capacitor-community/admob");
  if (!admobReady) {
    await mod.AdMob.initialize({});
    admobReady = true;
  }
  return mod;
}

export async function capShowBanner(): Promise<void> {
  if (!isCapacitorNative()) return;
  try {
    const { AdMob, BannerAdSize, BannerAdPosition } = await ensureAdMob();
    await AdMob.showBanner({
      adId: CAP_ADMOB_BANNER_ID,
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
      margin: 0,
    });
  } catch {
    // ignore
  }
}

export async function capHideBanner(): Promise<void> {
  if (!isCapacitorNative()) return;
  try {
    const { AdMob } = await ensureAdMob();
    await AdMob.removeBanner();
  } catch {
    // ignore
  }
}

// ---------- RevenueCat (Google Play Billing) ----------
let rcConfigured = false;

export async function capInitPurchases(appUserId: string, apiKey: string): Promise<void> {
  if (!isCapacitorNative() || rcConfigured || !apiKey) return;
  try {
    const { Purchases } = await import("@revenuecat/purchases-capacitor");
    await Purchases.configure({ apiKey, appUserID: appUserId });
    rcConfigured = true;
  } catch {
    // ignore
  }
}

export function capPurchasesReady(): boolean {
  return rcConfigured;
}

export async function capHasEntitlement(entitlementId: string): Promise<boolean> {
  if (!rcConfigured) return false;
  try {
    const { Purchases } = await import("@revenuecat/purchases-capacitor");
    const { customerInfo } = await Purchases.getCustomerInfo();
    return Boolean(customerInfo.entitlements.active[entitlementId]);
  } catch {
    return false;
  }
}

/** Buys the package whose store product id matches (foottraffic_pro_monthly / _annual). */
export async function capPurchase(
  productId: string,
  entitlementId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { Purchases } = await import("@revenuecat/purchases-capacitor");
    const offerings = await Purchases.getOfferings();
    const pkg = offerings.current?.availablePackages.find((p) =>
      p.product.identifier.includes(productId)
    );
    if (!pkg) return { success: false, error: "Subscription product not available yet" };
    const { customerInfo } = await Purchases.purchasePackage({ aPackage: pkg });
    return { success: Boolean(customerInfo.entitlements.active[entitlementId]) };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : "Purchase cancelled" };
  }
}

export async function capRestore(entitlementId: string): Promise<boolean> {
  try {
    const { Purchases } = await import("@revenuecat/purchases-capacitor");
    const { customerInfo } = await Purchases.restorePurchases();
    return Boolean(customerInfo.entitlements.active[entitlementId]);
  } catch {
    return false;
  }
}
