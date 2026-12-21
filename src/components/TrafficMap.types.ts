import { Coordinates, PlaceTraffic } from "../types/place";

export interface TrafficMapProps {
  center: Coordinates;
  places: PlaceTraffic[];
  selectedPlaceId: string | null;
  showHeatmap: boolean;
  onSelectPlace: (place: PlaceTraffic) => void;
  onRegionChange?: (coords: Coordinates) => void;
}
