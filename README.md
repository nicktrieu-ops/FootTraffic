# Stillspot — Quiet Places Map

Find calm, uncrowded cafés, parks, libraries, and study spots near you using live foot traffic data.

- **Live Web App:** https://stillspot.vercel.app

Cross-platform **React Native (Expo)** + **Tailwind CSS (NativeWind)** app that maps foot-traffic density—like Google Traffic for people—across **Web**, **Android**, and **iOS** from a single codebase.

## Features

- **Foot-Traffic Heatmap & Crowd Pins**: Color-coded map markers and soft heatmap blobs (`Quiet` green, `Moderate` amber, `Busy` orange, `Packed` red).
- **Want Less or More People**: Switch between **Quietest** (lowest crowd % first), **Balanced**, and **Lively** (busiest hotspots first), plus a quick `≤ 35% Only` filter.
- **Category & Text Search**: Filter by Coffee, Restaurants, Malls, Schools, Parks, Gyms, and Libraries, or search any keyword.
- **24-Hour Crowd Forecast**: Tap any place to see its live crowd percentage, estimated wait time, hourly crowd bar chart, and **Quietest Window** recommendation.
- **Google Places API (New) + Demo Mode**: Works immediately in Demo Mode out of the box, or connect a Google Maps Platform API key (via `.env` or the in-app **Demo / Google Live** button) to fetch real nearby venues, ratings, review counts, and open status.

> **Note on Google Live Crowd Data**: Google's public Places API (New) provides live venue metadata (open/closed status, ratings, review counts, coordinates) but does not expose proprietary Popular Times counts. Stillspot combines live Google Places metadata with category and time-of-day crowd models to estimate real-time foot traffic.

## Running Locally

```bash
cd foot-traffic
npm install

# Web browser
npm run web

# Android (Expo Go / Emulator)
npm run android

# iOS (Expo Go / Simulator on macOS)
npm run ios
```

## Production Builds

- **Web static export**: `npx expo export --platform web` (outputs `dist/` ready for Vercel, Netlify, or Firebase Hosting)
- **Android / iOS**: `npx eas build --platform all`
