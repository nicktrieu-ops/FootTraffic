import React, { useEffect, useRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import MapView, { Circle, Marker, PROVIDER_GOOGLE, Region } from "react-native-maps";
import { getCrowdColor } from "../services/crowdEngine";
import { TrafficMapProps } from "./TrafficMap.types";

export const TrafficMap: React.FC<TrafficMapProps> = ({
  center,
  places,
  selectedPlaceId,
  showHeatmap,
  searchPin,
  savedMarkers = [],
  onSelectPlace,
  onSelectSavedMarker,
  onRegionChange,
  onMapClick,
}) => {
  const mapRef = useRef<MapView | null>(null);

  useEffect(() => {
    mapRef.current?.animateToRegion(
      {
        latitude: center.lat,
        longitude: center.lng,
        latitudeDelta: 0.035,
        longitudeDelta: 0.035,
      },
      350
    );
  }, [center.lat, center.lng]);

  const handleRegionChangeComplete = (region: Region) => {
    onRegionChange?.({ lat: region.latitude, lng: region.longitude });
  };

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        style={styles.map}
        provider={PROVIDER_GOOGLE}
        initialRegion={{
          latitude: center.lat,
          longitude: center.lng,
          latitudeDelta: 0.035,
          longitudeDelta: 0.035,
        }}
        showsUserLocation
        showsMyLocationButton={false}
        onRegionChangeComplete={handleRegionChangeComplete}
        onPress={(e) => {
          const { latitude, longitude } = e.nativeEvent.coordinate;
          onMapClick?.({ lat: latitude, lng: longitude });
        }}
      >
        {searchPin && (
          <Circle
            center={{ latitude: searchPin.lat, longitude: searchPin.lng }}
            radius={450}
            strokeWidth={1.5}
            strokeColor="rgba(26, 115, 232, 0.55)"
            fillColor="rgba(26, 115, 232, 0.08)"
          />
        )}
        {places.map((place) => {
          const color = getCrowdColor(place.crowdTier);
          const isSelected = place.id === selectedPlaceId;
          const radius = 110 + place.crowdLevel * 2.2;

          return (
            <React.Fragment key={place.id}>
              {showHeatmap && (
                <Circle
                  center={{ latitude: place.lat, longitude: place.lng }}
                  radius={radius}
                  strokeWidth={0}
                  fillColor={`${color}38`}
                />
              )}
              <Marker
                coordinate={{ latitude: place.lat, longitude: place.lng }}
                onPress={() => onSelectPlace(place)}
                tracksViewChanges={false}
              >
                <View
                  style={[
                    styles.pill,
                    { backgroundColor: color },
                    isSelected && styles.pillSelected,
                  ]}
                >
                  <Text style={styles.pillText}>{place.crowdLevel}%</Text>
                </View>
              </Marker>
            </React.Fragment>
          );
        })}
        {savedMarkers.map((sm) => (
          <Marker
            key={`saved-${sm.listId}-${sm.place.id}`}
            coordinate={{ latitude: sm.place.lat, longitude: sm.place.lng }}
            onPress={() => onSelectSavedMarker?.(sm)}
            tracksViewChanges={false}
          >
            <View style={[styles.pill, { backgroundColor: sm.color }]}>
              <Text style={styles.pillText}>★</Text>
            </View>
          </Marker>
        ))}
      </MapView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  map: { flex: 1 },
  pill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: "#ffffff",
    shadowColor: "#0f172a",
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 4,
  },
  pillSelected: {
    transform: [{ scale: 1.18 }],
    borderColor: "#0f172a",
  },
  pillText: {
    color: "#ffffff",
    fontSize: 11,
    fontWeight: "700",
  },
});
