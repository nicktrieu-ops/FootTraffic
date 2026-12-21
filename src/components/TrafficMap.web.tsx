import React, { useEffect, useRef, useState } from "react";
import { View, Text } from "react-native";
import { getCrowdColor } from "../services/crowdEngine";
import { TrafficMapProps } from "./TrafficMap.types";

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    L?: any;
  }
}

let leafletPromise: Promise<void> | null = null;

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
          filter: saturate(0.72) brightness(1.04) contrast(0.94);
        }
        .ft-marker-wrapper { background: transparent; border: none; }
        .ft-pill {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          padding: 4px 10px;
          border-radius: 9999px;
          color: #ffffff;
          font-family: "Google Sans", Roboto, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          font-size: 12px;
          font-weight: 700;
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.28);
          border: 2px solid #ffffff;
          white-space: nowrap;
          cursor: pointer;
          transition: transform 0.15s ease, box-shadow 0.15s ease;
        }
        .ft-pill:hover {
          transform: scale(1.1);
          z-index: 9999 !important;
        }
        .ft-pill-selected {
          transform: scale(1.18);
          box-shadow: 0 0 0 4px rgba(26, 115, 232, 0.28), 0 6px 16px rgba(0, 0, 0, 0.32);
        }
        .ft-heat-blob {
          pointer-events: none;
          filter: blur(12px);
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

export const TrafficMap: React.FC<TrafficMapProps> = ({
  center,
  places,
  selectedPlaceId,
  showHeatmap,
  onSelectPlace,
  onRegionChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapRef = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const layerGroupRef = useRef<any>(null);
  const [mapReady, setMapReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    ensureLeafletLoaded()
      .then(() => {
        if (!mounted || !containerRef.current || mapRef.current || !window.L) return;
        const L = window.L;
        const map = L.map(containerRef.current, {
          center: [center.lat, center.lng],
          zoom: 14,
          zoomControl: false,
        });

        L.control.zoom({ position: "bottomright" }).addTo(map);

        L.tileLayer(
          "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
          {
            attribution: "&copy; OpenStreetMap contributors",
            maxZoom: 19,
          }
        ).addTo(map);

        map.on("moveend", () => {
          if (onRegionChange) {
            const c = map.getCenter();
            onRegionChange({ lat: c.lat, lng: c.lng });
          }
        });

        layerGroupRef.current = L.layerGroup().addTo(map);
        mapRef.current = map;
        setMapReady(true);
      })
      .catch((err) => {
        if (mounted) setLoadError(err.message);
      });

    return () => {
      mounted = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-center when center prop changes significantly
  useEffect(() => {
    if (!mapReady || !mapRef.current) return;
    const current = mapRef.current.getCenter();
    const dist =
      Math.abs(current.lat - center.lat) + Math.abs(current.lng - center.lng);
    if (dist > 0.01) {
      mapRef.current.setView([center.lat, center.lng], 14, { animate: true });
    }
  }, [center.lat, center.lng, mapReady]);

  // Render heatmap circles + crowd pill markers
  useEffect(() => {
    if (!mapReady || !layerGroupRef.current || !window.L) return;
    const L = window.L;
    const group = layerGroupRef.current;
    group.clearLayers();

    places.forEach((place) => {
      const color = getCrowdColor(place.crowdTier);
      const isSelected = place.id === selectedPlaceId;

      if (showHeatmap) {
        // Outer soft traffic glow
        const outerRadius = 110 + place.crowdLevel * 2.2;
        L.circle([place.lat, place.lng], {
          radius: outerRadius,
          stroke: false,
          fillColor: color,
          fillOpacity: 0.14 + (place.crowdLevel / 100) * 0.22,
          className: "ft-heat-blob",
          interactive: false,
        }).addTo(group);

        // Inner core glow
        L.circle([place.lat, place.lng], {
          radius: outerRadius * 0.48,
          stroke: false,
          fillColor: color,
          fillOpacity: 0.26 + (place.crowdLevel / 100) * 0.25,
          className: "ft-heat-blob",
          interactive: false,
        }).addTo(group);
      }

      const shortName =
        place.name.length > 16 ? `${place.name.slice(0, 15)}…` : place.name;

      const icon = L.divIcon({
        className: "ft-marker-wrapper",
        html: `<div class="ft-pill ${isSelected ? "ft-pill-selected" : ""}" style="background-color:${color}">
          <span>${place.crowdLevel}%</span>
          ${isSelected ? `<span style="font-weight:500;opacity:0.95">${shortName}</span>` : ""}
        </div>`,
        iconSize: [isSelected ? 150 : 54, 30],
        iconAnchor: [isSelected ? 75 : 27, 15],
      });

      const marker = L.marker([place.lat, place.lng], {
        icon,
        zIndexOffset: isSelected ? 1000 : place.crowdLevel,
      });

      marker.on("click", () => onSelectPlace(place));
      marker.addTo(group);
    });
  }, [places, selectedPlaceId, showHeatmap, mapReady, onSelectPlace]);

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
