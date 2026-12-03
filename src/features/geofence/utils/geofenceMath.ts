import type {
  GeoPoint,
  GeofenceCheckResult,
  GeofenceTarget,
} from "../types/geofence.types";

export const DEFAULT_CLASSROOM_GEOFENCE_METERS = 10;
const EARTH_RADIUS_METERS = 6371000;

/**
 * Haversine straight-line distance in meters between two WGS84 coordinates.
 */
export function getDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;

  return EARTH_RADIUS_METERS * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

/**
 * Evaluates whether `current` falls inside the `target` geofence radius
 * (defaults to 10 meters for classroom attendance).
 */
export function evaluateGeofence(
  current: GeoPoint | null,
  target: GeofenceTarget | null,
  fallbackRadiusMeters = DEFAULT_CLASSROOM_GEOFENCE_METERS
): GeofenceCheckResult {
  const radius = target?.radiusMeters ?? fallbackRadiusMeters;

  if (!current) {
    return {
      inside: false,
      distanceMeters: null,
      radiusMeters: radius,
      accuracyMeters: null,
      status: "locating",
      message: "Waiting for GPS signal...",
    };
  }

  const accuracy = current.accuracyMeters ?? null;

  if (!target || typeof target.lat !== "number" || typeof target.lng !== "number") {
    return {
      inside: true,
      distanceMeters: null,
      radiusMeters: radius,
      accuracyMeters: accuracy,
      status: "ready_no_anchor",
      message: `GPS active (±${accuracy != null ? Math.round(accuracy) : "?"}m). Server will verify ${radius}m classroom geofence.`,
    };
  }

  const distance = getDistanceMeters(
    current.lat,
    current.lng,
    target.lat,
    target.lng
  );
  const roundedDist = Math.round(distance * 10) / 10;
  const inside = distance <= radius;

  return {
    inside,
    distanceMeters: roundedDist,
    radiusMeters: radius,
    accuracyMeters: accuracy,
    status: inside ? "inside" : "outside",
    message: inside
      ? `Inside ${radius}m classroom geofence (${roundedDist}m away).`
      : `Outside ${radius}m classroom geofence (${roundedDist}m away). Move closer to your professor.`,
  };
}
