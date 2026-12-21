import { Coordinates, PlaceTraffic } from "../types/place";
import { SavedMapMarker } from "../types/savedList";

export interface TrafficMapProps {
  center: Coordinates;
  places: PlaceTraffic[];
  selectedPlaceId: string | null;
  showHeatmap: boolean;
  googleMapsApiKey?: string;
  searchPin?: Coordinates | null;
  savedMarkers?: SavedMapMarker[];
  onSelectPlace: (place: PlaceTraffic) => void;
  onSelectSavedMarker?: (marker: SavedMapMarker) => void;
  onRegionChange?: (coords: Coordinates) => void;
  onMapClick?: (coords: Coordinates) => void;
}
