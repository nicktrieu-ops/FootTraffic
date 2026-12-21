import { Coordinates, PlaceTraffic } from "../types/place";

export interface TrafficMapProps {
  center: Coordinates;
  places: PlaceTraffic[];
  selectedPlaceId: string | null;
  showHeatmap: boolean;
  googleMapsApiKey?: string;
  searchPin?: Coordinates | null;
  onSelectPlace: (place: PlaceTraffic) => void;
  onRegionChange?: (coords: Coordinates) => void;
  onMapClick?: (coords: Coordinates) => void;
}
