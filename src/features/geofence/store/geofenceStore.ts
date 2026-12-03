import { create } from "zustand";
import { Platform } from "react-native";
import * as Location from "expo-location";
import type {
  GeoPoint,
  GeofenceCheckResult,
  GeofenceStatus,
  GeofenceTarget,
} from "../types/geofence.types";
import {
  DEFAULT_CLASSROOM_GEOFENCE_METERS,
  evaluateGeofence,
} from "../utils/geofenceMath";

interface GeofenceState {
  location: GeoPoint | null;
  target: GeofenceTarget | null;
  geofenceMeters: number;
  status: GeofenceStatus;
  distanceMeters: number | null;
  isWithinGeofence: boolean;
  isWatching: boolean;
  error: string | null;

  setTarget: (target: GeofenceTarget | null) => void;
  setGeofenceMeters: (meters: number) => void;
  requestAndGetCurrentFix: () => Promise<GeoPoint | null>;
  startWatching: () => Promise<boolean>;
  stopWatching: () => void;
  evaluate: () => GeofenceCheckResult;
  reset: () => void;
}

let watcherSub: Location.LocationSubscription | null = null;

export const useGeofenceStore = create<GeofenceState>((set, get) => ({
  location: null,
  target: null,
  geofenceMeters: DEFAULT_CLASSROOM_GEOFENCE_METERS,
  status: "idle",
  distanceMeters: null,
  isWithinGeofence: false,
  isWatching: false,
  error: null,

  setTarget: (target) => {
    set({ target });
    get().evaluate();
  },

  setGeofenceMeters: (meters) => {
    set({ geofenceMeters: meters });
    get().evaluate();
  },

  requestAndGetCurrentFix: async () => {
    set({ status: "locating", error: null });
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        set({
          status: "permission_denied",
          error: "Location permission is required for classroom geofencing.",
          isWithinGeofence: false,
        });
        return null;
      }

      let servicesEnabled = await Location.hasServicesEnabledAsync();
      if (!servicesEnabled && Platform.OS === "android") {
        try {
          await Location.enableNetworkProviderAsync();
          servicesEnabled = await Location.hasServicesEnabledAsync();
        } catch {
          // User declined the native Android location dialog
        }
      }
      if (!servicesEnabled) {
        set({
          status: "error",
          error: "Please turn on device GPS / Location Services.",
          isWithinGeofence: false,
        });
        return null;
      }

      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.BestForNavigation,
      });

      const point: GeoPoint = {
        lat: Number(loc.coords.latitude.toFixed(6)),
        lng: Number(loc.coords.longitude.toFixed(6)),
        accuracyMeters: loc.coords.accuracy ?? null,
        timestamp: loc.timestamp,
      };

      set({ location: point, error: null });
      get().evaluate();
      return point;
    } catch (err: any) {
      set({
        status: "error",
        error: err?.message || "Unable to obtain GPS location.",
        isWithinGeofence: false,
      });
      return null;
    }
  },

  startWatching: async () => {
    if (watcherSub) {
      watcherSub.remove();
      watcherSub = null;
    }

    set({ status: "locating", error: null });
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") {
      set({
        status: "permission_denied",
        error: "Location permission is required for classroom geofencing.",
        isWatching: false,
      });
      return false;
    }

    const servicesEnabled = await Location.hasServicesEnabledAsync();
    if (!servicesEnabled) {
      set({
        status: "error",
        error: "Please turn on device GPS / Location Services.",
        isWatching: false,
      });
      return false;
    }

    try {
      // Seed immediately with a current high-accuracy fix
      await get().requestAndGetCurrentFix();

      watcherSub = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.BestForNavigation,
          timeInterval: 2000,
          distanceInterval: 1,
        },
        (loc) => {
          const point: GeoPoint = {
            lat: Number(loc.coords.latitude.toFixed(6)),
            lng: Number(loc.coords.longitude.toFixed(6)),
            accuracyMeters: loc.coords.accuracy ?? null,
            timestamp: loc.timestamp,
          };
          set({ location: point, isWatching: true, error: null });
          get().evaluate();
        }
      );

      set({ isWatching: true });
      return true;
    } catch (err: any) {
      set({
        status: "error",
        error: err?.message || "Failed to start GPS watcher.",
        isWatching: false,
      });
      return false;
    }
  },

  stopWatching: () => {
    if (watcherSub) {
      watcherSub.remove();
      watcherSub = null;
    }
    set({ isWatching: false });
  },

  evaluate: () => {
    const { location, target, geofenceMeters } = get();
    const res = evaluateGeofence(location, target, geofenceMeters);
    set({
      status: res.status,
      distanceMeters: res.distanceMeters,
      isWithinGeofence: res.inside,
    });
    return res;
  },

  reset: () => {
    if (watcherSub) {
      watcherSub.remove();
      watcherSub = null;
    }
    set({
      location: null,
      target: null,
      status: "idle",
      distanceMeters: null,
      isWithinGeofence: false,
      isWatching: false,
      error: null,
    });
  },
}));
