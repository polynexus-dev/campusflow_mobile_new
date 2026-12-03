import type { BusStop } from "@/features/bus/types";
import type {
  BusLiveLocation,
  MapCoordinate,
  MapStop,
  RouteProgressSummary,
  StopStatus,
} from "../types/map.types";

const EARTH_RADIUS_KM = 6371;
const DEFAULT_AVERAGE_SPEED_KMH = 28;

/**
 * Haversine distance between two WGS84 coordinates in kilometers.
 */
export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

/**
 * Estimate travel time in minutes given distance and optional live speed.
 */
export function estimateEtaMinutes(
  distanceKm: number,
  speedKmh?: number | null
): number {
  if (!Number.isFinite(distanceKm) || distanceKm <= 0.05) return 0;
  const effectiveSpeed =
    speedKmh && speedKmh >= 8 ? Math.min(speedKmh, 70) : DEFAULT_AVERAGE_SPEED_KMH;
  return Math.max(1, Math.round((distanceKm / effectiveSpeed) * 60));
}

/**
 * Total path distance across ordered stops in km.
 */
export function calculateRoutePathKm(
  stops: { lat: number; lng: number }[]
): number {
  if (stops.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < stops.length; i++) {
    total += haversineDistanceKm(
      stops[i - 1].lat,
      stops[i - 1].lng,
      stops[i].lat,
      stops[i].lng
    );
  }
  return Number(total.toFixed(1));
}

/**
 * Compute stop statuses, per-stop distance/ETA, and split the route
 * into completed (Done) and remaining (Ahead) polylines.
 */
export function buildRouteProgress(params: {
  stops: Array<
    | BusStop
    | {
        name: string;
        lat: number;
        lng: number;
        expected?: number;
        boarded?: number;
        absent?: number;
      }
  >;
  busLocation: BusLiveLocation | null;
  userBoardingStopName?: string | null;
  collegeStopName?: string;
}): RouteProgressSummary {
  const {
    stops,
    busLocation,
    userBoardingStopName,
    collegeStopName = "Campus Gate",
  } = params;

  const validStops = stops.filter(
    (s) =>
      typeof s.lat === "number" &&
      typeof s.lng === "number" &&
      !Number.isNaN(s.lat) &&
      !Number.isNaN(s.lng)
  );

  const totalDistanceKm = calculateRoutePathKm(validStops);

  if (validStops.length === 0) {
    return {
      totalDistanceKm: 0,
      coveredDistanceKm: 0,
      remainingDistanceKm: 0,
      nextStopIndex: -1,
      nextStopName: null,
      donePolyline: [],
      aheadPolyline: [],
      stopsWithStatus: [],
    };
  }

  // Determine the next pending stop:
  // 1) In driver mode, if attendance data exists, first stop with pending passengers
  // 2) Otherwise, closest stop ahead of the live bus location
  let nextStopIndex = validStops.findIndex(
    (s) =>
      typeof (s as BusStop).absent === "number" &&
      ((s as BusStop).absent > 0 ||
        (s as BusStop).boarded < (s as BusStop).expected)
  );

  if (nextStopIndex === -1 && busLocation) {
    let minDist = Infinity;
    let closestIdx = 0;
    validStops.forEach((s, idx) => {
      const d = haversineDistanceKm(busLocation.lat, busLocation.lng, s.lat, s.lng);
      if (d < minDist) {
        minDist = d;
        closestIdx = idx;
      }
    });
    if (minDist < 0.2 && closestIdx < validStops.length - 1) {
      nextStopIndex = closestIdx + 1;
    } else {
      nextStopIndex = closestIdx;
    }
  }

  if (nextStopIndex === -1) {
    nextStopIndex = 0;
  }

  const speed = busLocation?.speedKmh;

  const stopsWithStatus: MapStop[] = validStops.map((s, idx) => {
    const isLast = idx === validStops.length - 1;
    const isCollege =
      isLast &&
      (s.name.toLowerCase().includes("campus") ||
        s.name.toLowerCase().includes("college") ||
        s.name.toLowerCase().includes("gate") ||
        s.name === collegeStopName);

    const busStop = s as Partial<BusStop>;
    const expected = busStop.expected ?? 0;
    const boarded = busStop.boarded ?? 0;
    const waiting = busStop.absent ?? Math.max(0, expected - boarded);

    let status: StopStatus;
    if (isCollege && idx !== nextStopIndex) {
      status = "college";
    } else if (
      typeof busStop.expected === "number" &&
      busStop.expected > 0 &&
      waiting === 0 &&
      idx < nextStopIndex
    ) {
      status = "done";
    } else if (idx < nextStopIndex) {
      status = "done";
    } else if (idx === nextStopIndex) {
      status = "next";
    } else {
      status = "upcoming";
    }

    const distKm = busLocation
      ? Number(
          haversineDistanceKm(busLocation.lat, busLocation.lng, s.lat, s.lng).toFixed(1)
        )
      : undefined;

    const etaMinutes =
      distKm !== undefined ? estimateEtaMinutes(distKm, speed) : undefined;

    return {
      id: `${s.name}-${idx}`,
      name: s.name,
      lat: s.lat,
      lng: s.lng,
      sequence: idx + 1,
      status,
      expected,
      boarded,
      waiting,
      isUserBoardingStop:
        !!userBoardingStopName &&
        s.name.toLowerCase() === userBoardingStopName.toLowerCase(),
      isCollege,
      distanceKm: distKm,
      etaMinutes,
    };
  });

  // Build Done and Ahead polylines anchored on the live bus location if available
  const donePolyline: MapCoordinate[] = [];
  const aheadPolyline: MapCoordinate[] = [];

  for (let i = 0; i < validStops.length; i++) {
    const pt = { lat: validStops[i].lat, lng: validStops[i].lng };
    if (i < nextStopIndex) {
      donePolyline.push(pt);
    } else {
      aheadPolyline.push(pt);
    }
  }

  if (busLocation) {
    const busPt = { lat: busLocation.lat, lng: busLocation.lng };
    if (donePolyline.length > 0) {
      donePolyline.push(busPt);
    }
    if (aheadPolyline.length > 0) {
      aheadPolyline.unshift(busPt);
    }
  }

  const coveredDistanceKm = calculateRoutePathKm(donePolyline);
  const remainingDistanceKm = calculateRoutePathKm(aheadPolyline);

  return {
    totalDistanceKm,
    coveredDistanceKm,
    remainingDistanceKm,
    nextStopIndex,
    nextStopName: validStops[nextStopIndex]?.name ?? null,
    donePolyline,
    aheadPolyline,
    stopsWithStatus,
  };
}

/**
 * Shortens a stop name for compact horizontal pill tabs.
 */
export function formatShortStopName(name: string, maxLen = 13): string {
  if (!name) return "";
  const trimmed = name.trim();
  if (trimmed.length <= maxLen) return trimmed;
  return `${trimmed.slice(0, maxLen - 1)}…`;
}
