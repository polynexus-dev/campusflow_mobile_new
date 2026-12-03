import { useEffect } from "react";
import { useGeofenceStore } from "../store/geofenceStore";
import {
  DEFAULT_CLASSROOM_GEOFENCE_METERS,
  evaluateGeofence,
} from "../utils/geofenceMath";
import type { GeofenceTarget } from "../types/geofence.types";

/**
 * Hook for classroom attendance geofencing (10m default radius).
 * Used by Faculty to anchor their GPS location and by Students to
 * verify they are within the classroom boundary before entering the code.
 */
export function useClassroomGeofence(
  target: GeofenceTarget | null = null,
  radiusMeters = DEFAULT_CLASSROOM_GEOFENCE_METERS
) {
  const location = useGeofenceStore((s) => s.location);
  const status = useGeofenceStore((s) => s.status);
  const distanceMeters = useGeofenceStore((s) => s.distanceMeters);
  const isWithinGeofence = useGeofenceStore((s) => s.isWithinGeofence);
  const isWatching = useGeofenceStore((s) => s.isWatching);
  const error = useGeofenceStore((s) => s.error);
  const setTarget = useGeofenceStore((s) => s.setTarget);
  const setGeofenceMeters = useGeofenceStore((s) => s.setGeofenceMeters);
  const requestAndGetCurrentFix = useGeofenceStore((s) => s.requestAndGetCurrentFix);
  const startWatching = useGeofenceStore((s) => s.startWatching);
  const stopWatching = useGeofenceStore((s) => s.stopWatching);

  useEffect(() => {
    setGeofenceMeters(radiusMeters);
  }, [radiusMeters, setGeofenceMeters]);

  useEffect(() => {
    setTarget(target);
  }, [target?.lectureId, target?.lat, target?.lng, target?.radiusMeters, setTarget]);

  const checkResult = evaluateGeofence(location, target, radiusMeters);

  return {
    location,
    status,
    distanceMeters,
    isWithinGeofence,
    isWatching,
    error,
    checkResult,
    requestAndGetCurrentFix,
    startWatching,
    stopWatching,
  };
}
