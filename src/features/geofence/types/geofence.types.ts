export interface GeoPoint {
  lat: number;
  lng: number;
  accuracyMeters?: number | null;
  timestamp?: number;
}

export interface GeofenceTarget {
  lectureId: number;
  label?: string;
  lat: number;
  lng: number;
  radiusMeters: number;
}

export type GeofenceStatus =
  | "idle"
  | "locating"
  | "inside"
  | "outside"
  | "ready_no_anchor"
  | "permission_denied"
  | "error";

export interface GeofenceCheckResult {
  inside: boolean;
  distanceMeters: number | null;
  radiusMeters: number;
  accuracyMeters: number | null;
  status: GeofenceStatus;
  message: string;
}
