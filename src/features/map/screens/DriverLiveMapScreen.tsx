import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { busApi } from "@/features/bus/services/busApi";
import type { DriverDashboardData } from "@/features/bus/types";
import { getStoredActiveTrip } from "@/features/bus/utils/driverStorage";
import { ROUTES } from "@/constants/route";
import OSMMap, { type OSMMapHandle } from "../components/OSMMap";
import { StopSelectorPills } from "../components/StopSelectorPills";
import { StopDetailCard } from "../components/StopDetailCard";
import { StopPassengerList } from "../components/StopPassengerList";
import { useDriverLocationTracking } from "../hooks/useDriverLocationTracking";
import { buildRouteProgress } from "../utils/geo";
import type { MapStop } from "../types/map.types";

export const DriverLiveMapScreen: React.FC = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const mapRef = useRef<OSMMapHandle>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dashboard, setDashboard] = useState<DriverDashboardData | null>(null);
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);
  const [isMapExpanded, setIsMapExpanded] = useState(false);
  const [isMapInteracting, setIsMapInteracting] = useState(false);
  const mapHeightAnim = useRef(new Animated.Value(310)).current;

  const {
    isTracking,
    location,
    speedKmh,
    geofenceAlert,
    startTracking,
  } = useDriverLocationTracking();

  const loadDashboard = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      const [dash, activeTrip] = await Promise.all([
        busApi.getDriverDashboard(),
        getStoredActiveTrip(),
      ]);
      setDashboard(dash);

      if (activeTrip && !isTracking) {
        startTracking();
      }
    } catch (err) {
      console.warn("[DriverLiveMapScreen] Failed to load dashboard:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isTracking, startTracking]);

  useEffect(() => {
    loadDashboard();
  }, []);

  const routeProgress = useMemo(() => {
    return buildRouteProgress({
      stops: dashboard?.stops ?? [],
      busLocation: location,
    });
  }, [dashboard?.stops, location]);

  // Default selection to the Next Stop
  useEffect(() => {
    if (routeProgress.stopsWithStatus.length === 0) return;
    if (!selectedStopId) {
      const nextStop =
        routeProgress.stopsWithStatus.find((s) => s.status === "next") ??
        routeProgress.stopsWithStatus[0];
      if (nextStop) setSelectedStopId(nextStop.id);
    }
  }, [routeProgress.stopsWithStatus, selectedStopId]);

  const selectedStop: MapStop | null = useMemo(() => {
    if (!routeProgress.stopsWithStatus.length) return null;
    return (
      routeProgress.stopsWithStatus.find((s) => s.id === selectedStopId) ??
      routeProgress.stopsWithStatus[0]
    );
  }, [routeProgress.stopsWithStatus, selectedStopId]);

  const passengersAtSelectedStop = useMemo(() => {
    if (!dashboard?.passengers || !selectedStop) return [];
    const target = selectedStop.name.trim().toLowerCase();
    return dashboard.passengers.filter(
      (p) => p.boarding_stop?.trim().toLowerCase() === target
    );
  }, [dashboard?.passengers, selectedStop]);

  const handleSelectStop = (stop: MapStop) => {
    setSelectedStopId(stop.id);
    mapRef.current?.zoomToStop(stop.lat, stop.lng);
  };

  const handleRecenter = () => {
    if (location) {
      mapRef.current?.centerOnUser(location.lat, location.lng);
    } else {
      mapRef.current?.fitRoute();
    }
  };

  const handleToggleExpand = () => {
    const nextExpanded = !isMapExpanded;
    setIsMapExpanded(nextExpanded);
    const targetHeight = nextExpanded
      ? Math.max(460, windowHeight - insets.top - insets.bottom - 170)
      : 310;
    Animated.spring(mapHeightAnim, {
      toValue: targetHeight,
      useNativeDriver: false,
      friction: 10,
      tension: 70,
    }).start(() => {
      mapRef.current?.fitRoute();
    });
  };

  if (loading) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color="#5300B7" />
        <Text style={styles.loadingText}>Loading live route map...</Text>
      </View>
    );
  }

  if (!dashboard) {
    return (
      <View style={[styles.center, { paddingTop: insets.top, paddingHorizontal: 24 }]}>
        <MaterialIcons name="directions-bus" size={40} color="#5300B7" />
        <Text style={styles.emptyTitle}>No Route Assigned</Text>
        <Text style={styles.emptySubtitle}>
          Unable to load route stops. Please check your connection or contact Transport Office.
        </Text>
        <TouchableOpacity style={styles.retryBtn} onPress={() => loadDashboard()}>
          <Text style={styles.retryBtnText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* Top Header matching reference */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.circleBtn}
          onPress={() => router.back()}
          activeOpacity={0.75}
          accessibilityLabel="Back"
        >
          <Ionicons name="arrow-back" size={20} color="#111827" />
        </TouchableOpacity>

        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {dashboard.route_name} · Live Map
          </Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {dashboard.boarded_total} / {dashboard.expected_total} Passengers ·{" "}
            {routeProgress.totalDistanceKm} km path
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.circleBtn, styles.recenterBtn]}
          onPress={handleRecenter}
          activeOpacity={0.75}
          accessibilityLabel="Center Map"
        >
          <MaterialIcons name="my-location" size={20} color="#5300B7" />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: insets.bottom + 28 }}
        showsVerticalScrollIndicator={false}
        scrollEnabled={!isMapInteracting}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            enabled={!isMapInteracting}
            onRefresh={() => loadDashboard(true)}
            tintColor="#5300B7"
          />
        }
      >
        {/* Map Card */}
        <Animated.View style={[styles.mapCard, { height: mapHeightAnim }]}>
          {/* Top overlay pills */}
          <View style={styles.mapOverlayTop} pointerEvents="box-none">
            <TouchableOpacity
              style={styles.livePill}
              onPress={() => {
                if (!isTracking) startTracking();
              }}
              activeOpacity={0.8}
            >
              <View
                style={[
                  styles.liveDot,
                  { backgroundColor: isTracking ? "#059669" : "#94A3B8" },
                ]}
              />
              <Text style={styles.livePillText}>
                {isTracking ? `Live · ${speedKmh} km/h` : "Tap to Start GPS"}
              </Text>
            </TouchableOpacity>

            <View style={styles.legendPill}>
              <View style={styles.legendItem}>
                <View style={styles.legendLineDone} />
                <Text style={styles.legendTextDone}>Done</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={styles.legendLineAhead} />
                <Text style={styles.legendTextAhead}>Ahead</Text>
              </View>
            </View>
          </View>

          <OSMMap
            ref={mapRef}
            mode="driver"
            stops={routeProgress.stopsWithStatus}
            donePolyline={routeProgress.donePolyline}
            aheadPolyline={routeProgress.aheadPolyline}
            busLocation={location}
            busLabel={`${dashboard.route_name} ${isTracking ? "(Live)" : ""}`.trim()}
            selectedStopId={selectedStop?.id ?? null}
            onInteractionChange={setIsMapInteracting}
            onStopSelect={(id) => {
              const found = routeProgress.stopsWithStatus.find((s) => s.id === id);
              if (found) handleSelectStop(found);
            }}
          />

          {geofenceAlert && (
            <View style={styles.geofenceFloating}>
              <Ionicons name="navigate" size={14} color="#065F46" />
              <Text style={styles.geofenceFloatingText} numberOfLines={1}>
                Approaching {geofenceAlert.stop_name} ({Math.round(geofenceAlert.distance_metres)}m)
              </Text>
            </View>
          )}

          {/* Expand / Collapse Map Button */}
          <TouchableOpacity
            style={[
              styles.expandMapBtn,
              geofenceAlert ? { bottom: 52 } : { bottom: 12 },
            ]}
            onPress={handleToggleExpand}
            activeOpacity={0.8}
            accessibilityLabel={isMapExpanded ? "Collapse Map" : "Expand Map"}
          >
            <MaterialIcons
              name={isMapExpanded ? "fullscreen-exit" : "fullscreen"}
              size={22}
              color="#111827"
            />
          </TouchableOpacity>
        </Animated.View>

        {/* Horizontal Stop Filter Pills */}
        <StopSelectorPills
          stops={routeProgress.stopsWithStatus}
          selectedStopId={selectedStop?.id ?? null}
          onSelectStop={handleSelectStop}
          showCounts
        />

        {/* Selected Stop Summary Card + Scan CTA */}
        <StopDetailCard
          stop={selectedStop}
          mode="driver"
          onScanPress={() => router.push(ROUTES.APP.DRIVER_SCAN)}
        />

        {/* Students & Faculty at This Stop */}
        {selectedStop && (
          <StopPassengerList
            passengers={passengersAtSelectedStop}
            stopName={selectedStop.name}
          />
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F8FAFC",
    gap: 10,
  },
  loadingText: {
    fontSize: 13.5,
    color: "#64748B",
    fontWeight: "600",
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#111827",
  },
  emptySubtitle: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
  },
  retryBtn: {
    marginTop: 8,
    backgroundColor: "#5300B7",
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 12,
  },
  retryBtnText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 14,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#EEF2F6",
    gap: 12,
  },
  circleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
  },
  recenterBtn: {
    backgroundColor: "#F5F3FF",
    borderColor: "#DDD6FE",
  },
  headerTitleWrap: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 16.5,
    fontWeight: "800",
    color: "#111827",
  },
  headerSubtitle: {
    marginTop: 2,
    fontSize: 12.5,
    color: "#64748B",
    fontWeight: "500",
  },
  scroll: {
    flex: 1,
  },
  mapCard: {
    marginHorizontal: 16,
    marginTop: 14,
    height: 310,
    borderRadius: 18,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    position: "relative",
  },
  mapOverlayTop: {
    position: "absolute",
    top: 10,
    left: 10,
    right: 10,
    zIndex: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  livePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255, 255, 255, 0.95)",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  livePillText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#111827",
  },
  legendPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(255, 255, 255, 0.95)",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  legendLineDone: {
    width: 12,
    height: 3,
    borderRadius: 2,
    backgroundColor: "#059669",
  },
  legendTextDone: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#065F46",
  },
  legendLineAhead: {
    width: 12,
    height: 3,
    borderRadius: 2,
    backgroundColor: "#6D28D9",
  },
  legendTextAhead: {
    fontSize: 11.5,
    fontWeight: "700",
    color: "#5300B7",
  },
  geofenceFloating: {
    position: "absolute",
    bottom: 10,
    left: 10,
    right: 10,
    zIndex: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#ECFDF5",
    borderColor: "#A7F3D0",
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  geofenceFloatingText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#065F46",
    flex: 1,
  },
  expandMapBtn: {
    position: "absolute",
    right: 12,
    zIndex: 10,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255, 255, 255, 0.95)",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
});
