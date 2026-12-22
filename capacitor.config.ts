import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.foottraffic.app",
  appName: "FootTraffic",
  webDir: "dist",
  android: {
    allowMixedContent: false,
  },
  plugins: {
    StatusBar: {
      style: "LIGHT", // dark icons on the light map UI
      backgroundColor: "#FFFFFF",
      overlaysWebView: false,
    },
    Geolocation: {},
  },
};

export default config;
