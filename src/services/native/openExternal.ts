import { Linking } from "react-native";
import { openExternalUrl } from "./capacitor";

/** Opens a link outside the app: Capacitor Browser/Custom Tab on Android (hands Maps URLs to the Google Maps app), Linking elsewhere. */
export function openExternalLink(url: string): void {
  openExternalUrl(url)
    .then((ok) => {
      if (!ok) Linking.openURL(url).catch(() => {});
    })
    .catch(() => {});
}
