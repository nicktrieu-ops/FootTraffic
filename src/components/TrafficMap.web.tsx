import React, { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { getCrowdColor } from "../services/crowdEngine";
import { loadGoogleMapsSdk } from "../services/googleMapsSdk.web";
import { TrafficMapProps } from "./TrafficMap.types";

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    L?: any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    google?: any;
  }
}

let leafletPromise: Promise<void> | null = null;
let maplibrePromise: Promise<boolean> | null = null;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const el = document.createElement("script");
    el.src = src;
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(el);
  });
}

/** Loads MapLibre GL + its Leaflet bridge (vector, devicePixelRatio-aware). Resolves false if unavailable. */
function ensureMapLibreLoaded(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const w = window as any;
  if (w.maplibregl && w.L?.maplibreGL) return Promise.resolve(true);
  if (maplibrePromise) return maplibrePromise;
  maplibrePromise = (async () => {
    try {
      if (!document.getElementById("maplibre-css")) {
        const link = document.createElement("link");
        link.id = "maplibre-css";
        link.rel = "stylesheet";
        link.href = "https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css";
        document.head.appendChild(link);
      }
      await loadScript("https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js");
      await loadScript(
        "https://unpkg.com/@maplibre/maplibre-gl-leaflet@0.0.22/leaflet-maplibre-gl.js"
      );
      // WebGL must actually be available
      const c = document.createElement("canvas");
      return Boolean(c.getContext("webgl2") || c.getContext("webgl")) && Boolean(w.L?.maplibreGL);
    } catch {
      return false;
    }
  })();
  return maplibrePromise;
}

function ensureLeafletLoaded(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.L) return Promise.resolve();
  if (leafletPromise) return leafletPromise;

  leafletPromise = new Promise((resolve, reject) => {
    if (!document.getElementById("leaflet-css")) {
      const link = document.createElement("link");
      link.id = "leaflet-css";
      link.rel = "stylesheet";
      link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
      document.head.appendChild(link);
    }

    if (!document.getElementById("leaflet-custom-css")) {
      const style = document.createElement("style");
      style.id = "leaflet-custom-css";
      style.textContent = `
        .leaflet-tile-pane {
          filter: saturate(0.62) brightness(1.06) contrast(0.92);
        }
        /* Vector basemap: never CSS-filter/scale the GL canvas (keeps text razor sharp) */
        .ft-vector-map .leaflet-tile-pane,
        .ft-vector-map canvas.maplibregl-canvas {
          filter: none !important;
          image-rendering: auto;
        }
        .ft-vector-map .maplibregl-map { font: inherit; }
        .ft-marker-wrapper { background: transparent; border: none; }
        .ft-pin-wrap {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          cursor: pointer;
          transition: transform 0.14s ease;
        }
        .ft-pin-wrap:hover {
          transform: scale(1.08);
          z-index: 9999 !important;
        }
        .ft-pin-dot {
          width: 28px;
          height: 28px;
          border-radius: 9999px;
          color: #ffffff;
          font-family: "Google Sans", Roboto, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          font-size: 10px;
          font-weight: 700;
          display: flex;
          align-items: center;
          justify-content: center;
          border: 2px solid #ffffff;
          box-shadow: 0 2px 5px rgba(0, 0, 0, 0.26);
          flex-shrink: 0;
        }
        .ft-pin-label {
          font-family: "Google Sans", Roboto, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          font-size: 12px;
          font-weight: 600;
          white-space: nowrap;
          text-shadow: -1.5px -1.5px 0 #fff, 1.5px -1.5px 0 #fff, -1.5px 1.5px 0 #fff, 1.5px 1.5px 0 #fff, 0 0 4px rgba(255,255,255,0.95);
          max-width: 145px;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ft-pin-selected .ft-pin-dot {
          width: 34px;
          height: 34px;
          font-size: 11px;
          box-shadow: 0 0 0 4px rgba(26, 115, 232, 0.28), 0 4px 12px rgba(0, 0, 0, 0.32);
        }
        .ft-pin-selected .ft-pin-label {
          font-weight: 700;
          font-size: 13px;
        }
        .ft-heat-blob {
          pointer-events: none;
          filter: blur(16px);
        }
      `;
      document.head.appendChild(style);
    }

    const script = document.createElement("script");
    script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Failed to load Leaflet"));
    document.head.appendChild(script);
  });

  return leafletPromise;
}

const SAVED_SYMBOL: Record<string, string> = {
  bookmark: "🔖",
  heart: "♥",
  star: "★",
  flag: "⚑",
  coffee: "☕",
  "map-pin": "📍",
};

export const TrafficMap: React.FC<TrafficMapProps> = ({
  center,
  places,
  selectedPlaceId,
  showHeatmap,
  googleMapsApiKey,
  searchPin,
  savedMarkers = [],
  onSelectPlace,
  onSelectSavedMarker,
  onRegionChange,
  onMapClick,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const leafletMapRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const leafletGroupRef = useRef<any>(null);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const gmapRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const gmapMarkersRef = useRef<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const gmapHeatmapRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const gmapPinRef = useRef<any[]>([]);

  const onRegionChangeRef = useRef(onRegionChange);
  const onMapClickRef = useRef(onMapClick);
  useEffect(() => {
    onRegionChangeRef.current = onRegionChange;
  }, [onRegionChange]);
  useEffect(() => {
    onMapClickRef.current = onMapClick;
  }, [onMapClick]);

  const [mode, setMode] = useState<"leaflet" | "google">(
    googleMapsApiKey?.trim() ? "google" : "leaflet"
  );
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    const wantsGoogle = Boolean(googleMapsApiKey?.trim());
    setMode(wantsGoogle ? "google" : "leaflet");
  }, [googleMapsApiKey]);

  // Initialize either Google Maps JS SDK or Leaflet
  useEffect(() => {
    let mounted = true;
    setReady(false);
    setLoadError(null);

    // Clean up previous instances
    if (leafletMapRef.current) {
      leafletMapRef.current.remove();
      leafletMapRef.current = null;
      leafletGroupRef.current = null;
    }
    if (gmapMarkersRef.current.length > 0) {
      gmapMarkersRef.current.forEach((m) => m.setMap(null));
      gmapMarkersRef.current = [];
    }
    if (gmapPinRef.current.length > 0) {
      gmapPinRef.current.forEach((o) => o.setMap(null));
      gmapPinRef.current = [];
    }
    if (gmapHeatmapRef.current) {
      gmapHeatmapRef.current.setMap(null);
      gmapHeatmapRef.current = null;
    }
    gmapRef.current = null;

    if (mode === "google" && googleMapsApiKey?.trim()) {
      loadGoogleMapsSdk(googleMapsApiKey.trim())
        .then(() => {
          if (!mounted || !containerRef.current || !window.google?.maps) return;
          const google = window.google;
          const map = new google.maps.Map(containerRef.current, {
            center: { lat: center.lat, lng: center.lng },
            zoom: 14,
            disableDefaultUI: false,
            mapTypeControl: false,
            streetViewControl: false,
            fullscreenControl: false,
          });

          map.addListener("idle", () => {
            const c = map.getCenter();
            if (c && onRegionChangeRef.current) {
              onRegionChangeRef.current({ lat: c.lat(), lng: c.lng() });
            }
          });

          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          map.addListener("click", (e: any) => {
            if (e?.latLng && onMapClickRef.current) {
              onMapClickRef.current({
                lat: e.latLng.lat(),
                lng: e.latLng.lng(),
              });
            }
          });

          gmapRef.current = map;
          setReady(true);
        })
        .catch(() => {
          // Fall back cleanly to Leaflet if Google Maps JS SDK fails
          if (mounted) setMode("leaflet");
        });
    } else {
      Promise.all([ensureLeafletLoaded(), ensureMapLibreLoaded()])
        .then(([, vectorOk]) => {
          if (!mounted || !containerRef.current || !window.L) return;
          const L = window.L;
          const map = L.map(containerRef.current, {
            center: [center.lat, center.lng],
            zoom: 14,
            zoomControl: false,
          });

          L.control.zoom({ position: "bottomright" }).addTo(map);
          const OSM_ATTR =
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
          let vectorLayerAdded = false;
          if (vectorOk) {
            try {
              // Crisp vector basemap; MapLibre renders at window.devicePixelRatio
              L.maplibreGL({
                style: "https://tiles.openfreemap.org/styles/liberty",
                attribution: `${OSM_ATTR} &copy; <a href="https://openfreemap.org">OpenFreeMap</a> &copy; <a href="https://openmaptiles.org">OpenMapTiles</a>`,
              }).addTo(map);
              vectorLayerAdded = true;
              map.getContainer().classList.add("ft-vector-map");
            } catch {
              vectorLayerAdded = false;
            }
          }
          if (!vectorLayerAdded) {
            // Retina-ready raster fallback: @2x tiles (Carto Voyager, OSM data)
            L.tileLayer(
              "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
              {
                attribution: `${OSM_ATTR} &copy; <a href="https://carto.com/attributions">CARTO</a>`,
                subdomains: "abcd",
                maxZoom: 20,
                detectRetina: false, // {r} already selects @2x
              }
            ).addTo(map);
          }

          map.on("moveend", () => {
            if (onRegionChangeRef.current) {
              const c = map.getCenter();
              onRegionChangeRef.current({ lat: c.lat, lng: c.lng });
            }
          });

          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          map.on("click", (e: any) => {
            if (e?.latlng && onMapClickRef.current) {
              onMapClickRef.current({
                lat: e.latlng.lat,
                lng: e.latlng.lng,
              });
            }
          });

          leafletGroupRef.current = L.layerGroup().addTo(map);
          leafletMapRef.current = map;
          setReady(true);
        })
        .catch((err) => {
          if (mounted) setLoadError(err.message);
        });
    }

    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, googleMapsApiKey]);

  // Repaint tiles immediately whenever the map container resizes (e.g. side panel collapse/expand)
  useEffect(() => {
    if (!ready || !containerRef.current || typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(() => {
      if (mode === "leaflet" && leafletMapRef.current) {
        leafletMapRef.current.invalidateSize();
      } else if (mode === "google" && gmapRef.current && window.google?.maps) {
        window.google.maps.event.trigger(gmapRef.current, "resize");
      }
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [ready, mode]);

  // Re-center map when center prop changes significantly
  useEffect(() => {
    if (!ready) return;
    if (mode === "google" && gmapRef.current) {
      const c = gmapRef.current.getCenter();
      if (c) {
        const dist =
          Math.abs(c.lat() - center.lat) + Math.abs(c.lng() - center.lng);
        if (dist > 0.01) {
          gmapRef.current.panTo({ lat: center.lat, lng: center.lng });
        }
      }
    } else if (mode === "leaflet" && leafletMapRef.current) {
      const current = leafletMapRef.current.getCenter();
      const dist =
        Math.abs(current.lat - center.lat) + Math.abs(current.lng - center.lng);
      if (dist > 0.01) {
        leafletMapRef.current.setView([center.lat, center.lng], 14, {
          animate: true,
        });
      }
    }
  }, [center.lat, center.lng, ready, mode]);

  // Render markers & heatmap
  useEffect(() => {
    if (!ready) return;

    if (mode === "google" && gmapRef.current && window.google?.maps) {
      const google = window.google;
      const map = gmapRef.current;

      gmapMarkersRef.current.forEach((m) => m.setMap(null));
      gmapMarkersRef.current = [];
      gmapPinRef.current.forEach((o) => o.setMap(null));
      gmapPinRef.current = [];
      if (gmapHeatmapRef.current) {
        gmapHeatmapRef.current.setMap(null);
        gmapHeatmapRef.current = null;
      }

      if (searchPin) {
        const ring = new google.maps.Circle({
          center: { lat: searchPin.lat, lng: searchPin.lng },
          radius: 450,
          strokeColor: "#1a73e8",
          strokeOpacity: 0.45,
          strokeWeight: 1.5,
          fillColor: "#1a73e8",
          fillOpacity: 0.06,
          clickable: false,
          map,
        });
        const dot = new google.maps.Marker({
          position: { lat: searchPin.lat, lng: searchPin.lng },
          map,
          clickable: false,
          icon: {
            path: google.maps.SymbolPath.CIRCLE,
            scale: 7,
            fillColor: "#1a73e8",
            fillOpacity: 1,
            strokeColor: "#ffffff",
            strokeWeight: 2.5,
          },
          zIndex: 900,
        });
        gmapPinRef.current = [ring, dot];
      }

      if (showHeatmap && google.maps.visualization?.HeatmapLayer && places.length > 0) {
        const heatData = places.map((p) => ({
          location: new google.maps.LatLng(p.lat, p.lng),
          weight: Math.max(0.2, p.crowdLevel / 25),
        }));
        gmapHeatmapRef.current = new google.maps.visualization.HeatmapLayer({
          data: heatData,
          radius: 48,
          opacity: 0.65,
          gradient: [
            "rgba(16, 185, 129, 0)",
            "rgba(16, 185, 129, 0.7)",
            "rgba(245, 158, 11, 0.85)",
            "rgba(249, 115, 22, 0.9)",
            "rgba(239, 68, 68, 1)",
          ],
          map,
        });
      }

      places.forEach((place) => {
        const color = getCrowdColor(place.crowdTier);
        const isSelected = place.id === selectedPlaceId;
        const marker = new google.maps.Marker({
          position: { lat: place.lat, lng: place.lng },
          map,
          title: `${place.name} (${place.crowdLevel}%)`,
          label: {
            text: `${place.crowdLevel}%`,
            color: "#ffffff",
            fontSize: "11px",
            fontWeight: "700",
          },
          icon: {
            path: google.maps.SymbolPath.CIRCLE,
            scale: isSelected ? 18 : 14,
            fillColor: color,
            fillOpacity: 1,
            strokeColor: isSelected ? "#1a73e8" : "#ffffff",
            strokeWeight: isSelected ? 3 : 2,
          },
          zIndex: isSelected ? 1000 : place.crowdLevel,
        });
        marker.addListener("click", () => onSelectPlace(place));
        gmapMarkersRef.current.push(marker);
      });

      // Render saved place markers with their custom list icon & color
      savedMarkers.forEach((sm) => {
        const sym = SAVED_SYMBOL[sm.icon] ?? "★";
        const isSelected = sm.place.id === selectedPlaceId;
        const marker = new google.maps.Marker({
          position: { lat: sm.place.lat, lng: sm.place.lng },
          map,
          title: `${sm.place.name} · ${sm.listName}`,
          label: {
            text: sym,
            color: "#ffffff",
            fontSize: "12px",
            fontWeight: "700",
          },
          icon: {
            path: google.maps.SymbolPath.CIRCLE,
            scale: isSelected ? 17 : 13,
            fillColor: sm.color,
            fillOpacity: 1,
            strokeColor: "#ffffff",
            strokeWeight: 2.5,
          },
          zIndex: isSelected ? 1200 : 1100,
        });
        marker.addListener("click", () => onSelectSavedMarker?.(sm));
        gmapMarkersRef.current.push(marker);
      });
      return;
    }

    if (mode === "leaflet" && leafletGroupRef.current && window.L) {
      const L = window.L;
      const group = leafletGroupRef.current;
      group.clearLayers();

      if (searchPin) {
        L.circle([searchPin.lat, searchPin.lng], {
          radius: 450,
          color: "#1a73e8",
          weight: 1.5,
          opacity: 0.5,
          fillColor: "#1a73e8",
          fillOpacity: 0.06,
          interactive: false,
        }).addTo(group);

        L.circleMarker([searchPin.lat, searchPin.lng], {
          radius: 7,
          color: "#ffffff",
          weight: 2.5,
          fillColor: "#1a73e8",
          fillOpacity: 1,
          interactive: false,
        }).addTo(group);
      }

      const savedIds = new Set(savedMarkers.map((m) => m.place.id));

      places.forEach((place) => {
        if (savedIds.has(place.id)) return; // Saved places render with their custom saved marker below
        const color = getCrowdColor(place.crowdTier);
        const isSelected = place.id === selectedPlaceId;

        if (showHeatmap) {
          const outerRadius = 85 + place.crowdLevel * 1.45;
          L.circle([place.lat, place.lng], {
            radius: outerRadius,
            stroke: false,
            fillColor: color,
            fillOpacity: 0.09 + (place.crowdLevel / 100) * 0.13,
            className: "ft-heat-blob",
            interactive: false,
          }).addTo(group);
        }

        const shortName =
          place.name.length > 22 ? `${place.name.slice(0, 21)}…` : place.name;

        const icon = L.divIcon({
          className: "ft-marker-wrapper",
          html: `<div class="ft-pin-wrap ${isSelected ? "ft-pin-selected" : ""}">
            <div class="ft-pin-dot" style="background-color:${color}">${place.crowdLevel}%</div>
            <span class="ft-pin-label" style="color:${color}">${shortName}</span>
          </div>`,
          iconSize: [165, 34],
          iconAnchor: [14, 17],
        });

        const marker = L.marker([place.lat, place.lng], {
          icon,
          zIndexOffset: isSelected ? 1000 : place.crowdLevel,
        });

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        marker.on("click", (e: any) => {
          if (e?.originalEvent) {
            L.DomEvent.stopPropagation(e.originalEvent);
          }
          onSelectPlace(place);
        });
        marker.addTo(group);
      });

      // Render saved place markers with their custom list icon & color
      savedMarkers.forEach((sm) => {
        const sym = SAVED_SYMBOL[sm.icon] ?? "★";
        const isSelected = sm.place.id === selectedPlaceId;
        const shortName =
          sm.place.name.length > 22
            ? `${sm.place.name.slice(0, 21)}…`
            : sm.place.name;

        const icon = L.divIcon({
          className: "ft-marker-wrapper",
          html: `<div class="ft-pin-wrap ${isSelected ? "ft-pin-selected" : ""}">
            <div class="ft-pin-dot" style="background-color:${sm.color};font-size:13px">${sym}</div>
            <span class="ft-pin-label" style="color:${sm.color}">${shortName}</span>
          </div>`,
          iconSize: [165, 34],
          iconAnchor: [14, 17],
        });

        const marker = L.marker([sm.place.lat, sm.place.lng], {
          icon,
          zIndexOffset: isSelected ? 1200 : 1100,
        });

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        marker.on("click", (e: any) => {
          if (e?.originalEvent) {
            L.DomEvent.stopPropagation(e.originalEvent);
          }
          onSelectSavedMarker?.(sm);
        });
        marker.addTo(group);
      });
    }
  }, [
    places,
    selectedPlaceId,
    showHeatmap,
    searchPin,
    savedMarkers,
    ready,
    mode,
    onSelectPlace,
    onSelectSavedMarker,
  ]);

  if (loadError) {
    return (
      <View className="flex-1 items-center justify-center bg-slate-100 p-6">
        <Text className="text-slate-700 font-semibold text-base">
          Unable to load interactive map ({loadError})
        </Text>
      </View>
    );
  }

  return (
    <View className="flex-1 relative bg-slate-100">
      <div
        ref={containerRef}
        style={{ width: "100%", height: "100%", zIndex: 1 }}
      />
    </View>
  );
};
