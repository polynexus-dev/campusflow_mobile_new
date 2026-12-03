import { useCallback, useEffect, useRef, useState } from "react";
import { Alert } from "react-native";
import * as Location from "expo-location";
import { useAuthStore } from "@store/authStore";
import { buildUrl } from "@services/api/buildUrl";
import type { BusGeofenceAlert } from "@/features/bus/types";
import type { BusLiveLocation } from "../types/map.types";

export interface UseDriverLocationTrackingResult {
  isTracking: boolean;
  location: BusLiveLocation | null;
  speedKmh: number;
  heading: number;
  distanceKm: number;
  geofenceAlert: BusGeofenceAlert | null;
  error: string | null;
  startTracking: () => Promise<boolean>;
  stopTracking: () => void;
  clearGeofenceAlert: () => void;
}

/**
 * Manages foreground GPS watching (with accuracy & jitter filtering) and
 * WebSocket broadcasting for the bus driver / conductor.
 */
export function useDriverLocationTracking(): UseDriverLocationTrackingResult {
  const token = useAuthStore((state) => state.token);
  const collegeSchema = useAuthStore((state) => state.collegeSchema);

  const [isTracking, setIsTracking] = useState(false);
  const [location, setLocation] = useState<BusLiveLocation | null>(null);
  const [speedKmh, setSpeedKmh] = useState(0);
  const [heading, setHeading] = useState(0);
  const [distanceKm, setDistanceKm] = useState(0);
  const [geofenceAlert, setGeofenceAlert] = useState<BusGeofenceAlert | null>(null);
  const [error, setError] = useState<string | null>(null);

  const socketRef = useRef<WebSocket | null>(null);
  const watcherRef = useRef<Location.LocationSubscription | null>(null);
  const lastPointRef = useRef<{ lat: number; lng: number } | null>(null);

  const stopTracking = useCallback(() => {
    setIsTracking(false);
    if (watcherRef.current) {
      watcherRef.current.remove();
      watcherRef.current = null;
    }
    if (socketRef.current) {
      socketRef.current.close(1000, "Trip ended");
      socketRef.current = null;
    }
  }, []);

  const beginWatching = useCallback(async () => {
    if (watcherRef.current) {
      watcherRef.current.remove();
      watcherRef.current = null;
    }

    // Seed immediately with last known or current position so map centers fast
    try {
      const current = await Location.getLastKnownPositionAsync();
      if (current) {
        const initLat = current.coords.latitude;
        const initLng = current.coords.longitude;
        lastPointRef.current = { lat: initLat, lng: initLng };
        setLocation({
          lat: initLat,
          lng: initLng,
          speedKmh: 0,
          heading: current.coords.heading ?? 0,
          isLive: true,
        });
      }
    } catch {
      // ignore seed failure
    }

    const watcher = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        timeInterval: 3500,
        distanceInterval: 5,
      },
      (loc) => {
        // Discard inaccurate GPS fixes (> 35m)
        if (loc.coords.accuracy != null && loc.coords.accuracy > 35) return;

        const lat = loc.coords.latitude;
        const lng = loc.coords.longitude;
        const rawSpeedMs = loc.coords.speed ?? 0;
        const kmh = rawSpeedMs > 0 ? Number((rawSpeedMs * 3.6).toFixed(1)) : 0;
        const nextHeading =
          loc.coords.heading != null && loc.coords.heading >= 0
            ? loc.coords.heading
            : 0;

        // Jitter filter when stationary (< 8m and 0 speed)
        if (lastPointRef.current && kmh === 0) {
          const dLat = (lat - lastPointRef.current.lat) * 111320;
          const dLng =
            (lng - lastPointRef.current.lng) *
            111320 *
            Math.cos((lat * Math.PI) / 180);
          if (Math.hypot(dLat, dLng) < 8) return;
        }

        lastPointRef.current = { lat, lng };
        setSpeedKmh(kmh);
        setHeading(nextHeading);
        setLocation({
          lat,
          lng,
          speedKmh: kmh,
          heading: nextHeading,
          isLive: true,
        });

        if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
          socketRef.current.send(
            JSON.stringify({
              action: "location_update",
              lat,
              lng,
              speed: kmh,
            })
          );
        }
      }
    );

    watcherRef.current = watcher;
  }, []);

  const startTracking = useCallback(async (): Promise<boolean> => {
    setError(null);
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") {
      setError("Location permission is required to stream live bus GPS.");
      Alert.alert(
        "Permission Denied",
        "Location permissions are required to stream live bus GPS."
      );
      return false;
    }

    try {
      const httpUrl = buildUrl(`ws/bus/tracking/?token=${token}&schema=${collegeSchema}`);
      const wsUrl = httpUrl.replace(/^http/, "ws");
      const ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        setIsTracking(true);
        beginWatching();
      };

      ws.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data);
          if (data.type === "location_ack" && typeof data.distance_km === "number") {
            setDistanceKm(Number(data.distance_km.toFixed(1)));
          } else if (data.type === "bus_geofence_alert") {
            setGeofenceAlert(data as BusGeofenceAlert);
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onerror = () => {
        setIsTracking(false);
        setError("Live GPS connection error.");
      };

      ws.onclose = () => {
        stopTracking();
      };

      socketRef.current = ws;
      return true;
    } catch {
      setError("Failed to connect to the live GPS tracking server.");
      Alert.alert(
        "Connection Error",
        "Failed to connect to the live GPS tracking server."
      );
      return false;
    }
  }, [token, collegeSchema, beginWatching, stopTracking]);

  useEffect(() => {
    return () => {
      stopTracking();
    };
  }, [stopTracking]);

  return {
    isTracking,
    location,
    speedKmh,
    heading,
    distanceKm,
    geofenceAlert,
    error,
    startTracking,
    stopTracking,
    clearGeofenceAlert: () => setGeofenceAlert(null),
  };
}
