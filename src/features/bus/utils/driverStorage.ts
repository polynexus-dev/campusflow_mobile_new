import AsyncStorage from "@react-native-async-storage/async-storage";
import type { OfflineScanItem, StartTripResponse } from "../types";

const ACTIVE_TRIP_KEY = "@bus_active_trip";
const OFFLINE_SCANS_KEY = "@bus_offline_scans";

export async function getStoredActiveTrip(): Promise<StartTripResponse | null> {
  try {
    const raw = await AsyncStorage.getItem(ACTIVE_TRIP_KEY);
    return raw ? (JSON.parse(raw) as StartTripResponse) : null;
  } catch {
    return null;
  }
}

export async function setStoredActiveTrip(trip: StartTripResponse | null): Promise<void> {
  try {
    if (trip) {
      await AsyncStorage.setItem(ACTIVE_TRIP_KEY, JSON.stringify(trip));
    } else {
      await AsyncStorage.removeItem(ACTIVE_TRIP_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export async function getOfflineScans(): Promise<OfflineScanItem[]> {
  try {
    const raw = await AsyncStorage.getItem(OFFLINE_SCANS_KEY);
    return raw ? (JSON.parse(raw) as OfflineScanItem[]) : [];
  } catch {
    return [];
  }
}

export async function setOfflineScans(items: OfflineScanItem[]): Promise<void> {
  try {
    await AsyncStorage.setItem(OFFLINE_SCANS_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

export function getDriverInitials(
  firstName?: string | null,
  lastName?: string | null,
  username?: string | null
): string {
  if (firstName && lastName) {
    return `${firstName[0]}${lastName[0]}`.toUpperCase();
  }
  if (firstName) return firstName.slice(0, 2).toUpperCase();
  if (username) return username.slice(0, 2).toUpperCase();
  return "DR";
}

export function formatShortTime(isoOrDate?: string | Date | null): string {
  if (!isoOrDate) return "";
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
