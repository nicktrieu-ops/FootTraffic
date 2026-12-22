/**
 * Drop-in for the subset of expo-location the app uses. On Capacitor Android it uses
 * @capacitor/geolocation (native fine/coarse permission); otherwise it defers to expo-location.
 */
import * as ExpoLocation from "expo-location";
import { getCapacitorPosition, isCapacitorNative } from "./capacitor";

export const Accuracy = ExpoLocation.Accuracy;

let capPos: { lat: number; lng: number } | null = null;

export async function requestForegroundPermissionsAsync(): Promise<{ status: string }> {
  if (isCapacitorNative()) {
    capPos = await getCapacitorPosition();
    return { status: capPos ? "granted" : "denied" };
  }
  return ExpoLocation.requestForegroundPermissionsAsync();
}

export async function getCurrentPositionAsync(
  opts?: ExpoLocation.LocationOptions
): Promise<{ coords: { latitude: number; longitude: number } }> {
  if (isCapacitorNative()) {
    const p = capPos ?? (await getCapacitorPosition());
    capPos = null;
    if (!p) throw new Error("Location unavailable");
    return { coords: { latitude: p.lat, longitude: p.lng } };
  }
  return ExpoLocation.getCurrentPositionAsync(opts);
}
