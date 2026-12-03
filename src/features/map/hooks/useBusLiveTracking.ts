import { useCallback, useEffect, useRef, useState } from "react";
import { useAuthStore } from "@store/authStore";
import { buildUrl } from "@services/api/buildUrl";
import { busApi } from "@/features/bus/services/busApi";
import type { LiveBusData } from "@/features/bus/types";
import type { BusLiveLocation } from "../types/map.types";

export interface UseBusLiveTrackingResult {
  loading: boolean;
  buses: LiveBusData[];
  subscription: any | null;
  selectedRouteId: number | null;
  setSelectedRouteId: (id: number | null) => void;
  liveLocationByRoute: Record<number, BusLiveLocation>;
  liveStatusByRoute: Record<number, "live" | "simulated">;
  activeBus: LiveBusData | undefined;
  routeBus: LiveBusData | undefined;
  currentLocation: BusLiveLocation | null;
  refresh: () => Promise<void>;
}

/**
 * Subscribes to live bus coordinates for Students and Faculty via WebSocket
 * (`ws/bus-tracking/`) and initial REST snapshot (`busApi.getLiveBuses()`).
 */
export function useBusLiveTracking(): UseBusLiveTrackingResult {
  const token = useAuthStore((state) => state.token);
  const collegeSchema = useAuthStore((state) => state.collegeSchema);

  const [loading, setLoading] = useState(true);
  const [buses, setBuses] = useState<LiveBusData[]>([]);
  const [subscription, setSubscription] = useState<any | null>(null);
  const [selectedRouteId, setSelectedRouteId] = useState<number | null>(null);
  const [liveLocationByRoute, setLiveLocationByRoute] = useState<
    Record<number, BusLiveLocation>
  >({});
  const [liveStatusByRoute, setLiveStatusByRoute] = useState<
    Record<number, "live" | "simulated">
  >({});

  const socketRef = useRef<WebSocket | null>(null);

  const refresh = useCallback(async () => {
    try {
      setLoading(true);
      const [busesData, subsData] = await Promise.all([
        busApi.getLiveBuses(),
        busApi.getSubscriptions().catch(() => []),
      ]);
      setBuses(busesData);

      const activeSub = Array.isArray(subsData)
        ? subsData.find((s: any) => s.is_valid && s.status === "active")
        : null;
      setSubscription(activeSub || null);
    } catch (err) {
      console.warn("[useBusLiveTracking] Failed to fetch initial bus data:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    if (subscription?.route && selectedRouteId === null) {
      setSelectedRouteId(subscription.route);
    } else if (buses.length > 0 && selectedRouteId === null) {
      setSelectedRouteId(buses[0].route?.id ?? null);
    }
  }, [subscription, buses, selectedRouteId]);

  useEffect(() => {
    const targetRouteId = selectedRouteId ?? subscription?.route;
    if (loading || !targetRouteId || !token) return;

    try {
      const httpUrl = buildUrl(
        `ws/bus-tracking/?token=${token}&schema=${collegeSchema}`
      );
      const wsUrl = httpUrl.replace(/^http/, "ws");
      const ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            action: "track_route",
            route_id: targetRouteId,
          })
        );
      };

      ws.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data);
          if (data.type === "bus_location_update" && data.route?.id) {
            setLiveLocationByRoute((prev) => ({
              ...prev,
              [data.route.id]: {
                lat: data.lat,
                lng: data.lng,
                speedKmh: typeof data.speed === "number" ? data.speed : undefined,
                isLive: true,
              },
            }));
            setLiveStatusByRoute((prev) => ({
              ...prev,
              [data.route.id]: data.simulated ? "simulated" : "live",
            }));
          }
        } catch {
          // ignore malformed WS frames
        }
      };

      socketRef.current = ws;
    } catch (err) {
      console.warn("[useBusLiveTracking] WebSocket setup error:", err);
    }

    return () => {
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
    };
  }, [loading, selectedRouteId, subscription?.route, token, collegeSchema]);

  const routeBus = buses.find((b) => b.route?.id === selectedRouteId);
  const routeLiveState =
    selectedRouteId !== null ? liveStatusByRoute[selectedRouteId] : undefined;
  const activeBus =
    routeBus && (routeBus.is_live !== false || routeLiveState)
      ? routeBus
      : undefined;

  const currentLocation: BusLiveLocation | null = activeBus
    ? liveLocationByRoute[selectedRouteId || 0] || {
        lat: activeBus.lat,
        lng: activeBus.lng,
        isLive: activeBus.is_live !== false,
        lastSeen: activeBus.last_seen,
      }
    : null;

  return {
    loading,
    buses,
    subscription,
    selectedRouteId,
    setSelectedRouteId,
    liveLocationByRoute,
    liveStatusByRoute,
    activeBus,
    routeBus,
    currentLocation,
    refresh,
  };
}
