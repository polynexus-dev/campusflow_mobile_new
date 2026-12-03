import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Modal,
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
import { CameraView, useCameraPermissions } from "expo-camera";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuthStore } from "@store/authStore";
import { busApi } from "@/features/bus/services/busApi";
import OSMMap, { type OSMMapHandle } from "../components/OSMMap";
import { StopSelectorPills } from "../components/StopSelectorPills";
import { StopDetailCard } from "../components/StopDetailCard";
import { useBusLiveTracking } from "../hooks/useBusLiveTracking";
import { buildRouteProgress } from "../utils/geo";
import type { MapStop } from "../types/map.types";

/**
 * Live bus tracking map screen for Students and Faculty.
 * Displays real-time bus coordinates, route progress from start to college,
 * ETA to the user's boarding stop, route switching, and QR boarding.
 */
export const PassengerLiveMapScreen: React.FC = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const mapRef = useRef<OSMMapHandle>(null);

  const deviceId = useAuthStore((state) => state.deviceId);
  const [permission, requestPermission] = useCameraPermissions();

  const {
    loading,
    buses,
    subscription,
    selectedRouteId,
    setSelectedRouteId,
    activeBus,
    routeBus,
    currentLocation,
    refresh,
  } = useBusLiveTracking();

  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [isMapExpanded, setIsMapExpanded] = useState(false);
  const [isMapInteracting, setIsMapInteracting] = useState(false);
  const mapHeightAnim = useRef(new Animated.Value(310)).current;
  const [showRoutePicker, setShowRoutePicker] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [isScanning, setIsScanning] = useState(false);

  const routeName =
    routeBus?.route?.name || subscription?.route_name || "Campus Bus";
  const stops = routeBus?.route?.stops ?? [];
  const boardingStopName = subscription?.boarding_stop ?? null;

  const routeProgress = useMemo(() => {
    return buildRouteProgress({
      stops,
      busLocation: currentLocation,
      userBoardingStopName: boardingStopName,
    });
  }, [stops, currentLocation, boardingStopName]);

  useEffect(() => {
    setSelectedStopId(null);
  }, [selectedRouteId]);

  useEffect(() => {
    if (routeProgress.stopsWithStatus.length === 0) return;
    if (!selectedStopId) {
      const userStop =
        routeProgress.stopsWithStatus.find((s) => s.isUserBoardingStop) ??
        routeProgress.stopsWithStatus.find((s) => s.status === "next") ??
        routeProgress.stopsWithStatus[0];
      if (userStop) setSelectedStopId(userStop.id);
    }
  }, [routeProgress.stopsWithStatus, selectedStopId]);

  const selectedStop: MapStop | null = useMemo(() => {
    if (!routeProgress.stopsWithStatus.length) return null;
    return (
      routeProgress.stopsWithStatus.find((s) => s.id === selectedStopId) ??
      routeProgress.stopsWithStatus[0]
    );
  }, [routeProgress.stopsWithStatus, selectedStopId]);

  const userStopEta = useMemo(() => {
    return (
      routeProgress.stopsWithStatus.find((s) => s.isUserBoardingStop) ?? null
    );
  }, [routeProgress.stopsWithStatus]);

  const handleSelectStop = (stop: MapStop) => {
    setSelectedStopId(stop.id);
    mapRef.current?.zoomToStop(stop.lat, stop.lng);
  };

  const handleRecenter = () => {
    if (currentLocation) {
      mapRef.current?.centerOnBus();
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

  const handleRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  const handleOpenScanner = async () => {
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        Alert.alert(
          "Permission Required",
          "Camera access is needed to scan bus boarding QR codes."
        );
        return;
      }
    }
    setShowScanner(true);
  };

  const handleBarcodeScanned = async ({ data }: { data: string }) => {
    if (isScanning) return;
    setIsScanning(true);
    try {
      const res = await busApi.scanBoardingQR(data, deviceId || "mobile-device");
      Alert.alert("Boarding Confirmed", res.message || "Welcome aboard!");
      setShowScanner(false);
      refresh();
    } catch (err: any) {
      Alert.alert(
        "Access Denied",
        err?.response?.data?.detail || err?.message || "Failed to confirm boarding."
      );
    } finally {
      setIsScanning(false);
    }
  };

  if (showScanner) {
    return (
      <View style={styles.scannerWrap}>
        <CameraView
          style={StyleSheet.absoluteFill}
          onBarcodeScanned={isScanning ? undefined : handleBarcodeScanned}
        />
        <View style={[styles.scannerOverlay, { paddingBottom: insets.bottom + 24 }]}>
          <Text style={styles.scannerHint}>
            Point camera at the QR code inside the bus door
          </Text>
          <TouchableOpacity
            style={styles.scannerCancelBtn}
            onPress={() => setShowScanner(false)}
          >
            <Text style={styles.scannerCancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color="#5300B7" />
        <Text style={styles.loadingText}>Locating your bus...</Text>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.circleBtn}
          onPress={() => router.back()}
          activeOpacity={0.75}
          accessibilityLabel="Back"
        >
          <Ionicons name="arrow-back" size={20} color="#111827" />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.headerTitleWrap}
          onPress={() => buses.length > 1 && setShowRoutePicker(true)}
          activeOpacity={buses.length > 1 ? 0.7 : 1}
        >
          <View style={styles.titleRow}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {routeName} · Live Map
            </Text>
            {buses.length > 1 && (
              <Ionicons name="chevron-down" size={16} color="#5300B7" />
            )}
          </View>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {activeBus && userStopEta?.etaMinutes !== undefined
              ? `ETA to ${userStopEta.name}: ${
                  userStopEta.etaMinutes === 0
                    ? "Arriving"
                    : `${userStopEta.etaMinutes} min`
                } · ${routeProgress.totalDistanceKm} km path`
              : `${stops.length} stops · ${routeProgress.totalDistanceKm} km path`}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.circleBtn, styles.qrBtn]}
          onPress={handleOpenScanner}
          activeOpacity={0.75}
          accessibilityLabel="Scan Bus QR"
        >
          <MaterialIcons name="qr-code-scanner" size={19} color="#111827" />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.circleBtn, styles.recenterBtn]}
          onPress={handleRecenter}
          activeOpacity={0.75}
          accessibilityLabel="Center on Bus"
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
            onRefresh={handleRefresh}
            tintColor="#5300B7"
          />
        }
      >
        {/* Map Card */}
        <Animated.View style={[styles.mapCard, { height: mapHeightAnim }]}>
          <View style={styles.mapOverlayTop} pointerEvents="box-none">
            <View style={styles.livePill}>
              <View
                style={[
                  styles.liveDot,
                  { backgroundColor: activeBus ? "#059669" : "#94A3B8" },
                ]}
              />
              <Text style={styles.livePillText}>
                {activeBus
                  ? currentLocation?.speedKmh
                    ? `Live · ${currentLocation.speedKmh} km/h`
                    : "Bus Live"
                  : "Not Running"}
              </Text>
            </View>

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
            mode="passenger"
            stops={routeProgress.stopsWithStatus}
            donePolyline={routeProgress.donePolyline}
            aheadPolyline={routeProgress.aheadPolyline}
            busLocation={currentLocation}
            busLabel={`${routeName} ${activeBus ? "(Live)" : ""}`.trim()}
            selectedStopId={selectedStop?.id ?? null}
            onInteractionChange={setIsMapInteracting}
            onStopSelect={(id) => {
              const found = routeProgress.stopsWithStatus.find((s) => s.id === id);
              if (found) handleSelectStop(found);
            }}
          />

          {/* Expand / Collapse Map Button */}
          <TouchableOpacity
            style={styles.expandMapBtn}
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

        {/* Live ETA Banner for user's boarding stop */}
        {activeBus && userStopEta ? (
          <View style={styles.etaBanner}>
            <View style={styles.etaIconWrap}>
              <Ionicons name="time-outline" size={18} color="#5300B7" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.etaTitle}>
                {userStopEta.etaMinutes === 0
                  ? `Bus is arriving at ${userStopEta.name}`
                  : `Arriving at ${userStopEta.name} in ${userStopEta.etaMinutes} min`}
              </Text>
              <Text style={styles.etaSubtitle}>
                {userStopEta.distanceKm !== undefined
                  ? `${userStopEta.distanceKm} km away`
                  : "Live GPS active"}
                {activeBus.driver_name ? ` · Driver: ${activeBus.driver_name}` : ""}
              </Text>
            </View>
          </View>
        ) : !activeBus ? (
          <View style={styles.offlineBanner}>
            <Ionicons name="information-circle-outline" size={18} color="#64748B" />
            <Text style={styles.offlineBannerText}>
              Bus is currently parked. Showing scheduled route stops to campus.
            </Text>
          </View>
        ) : null}

        <StopSelectorPills
          stops={routeProgress.stopsWithStatus}
          selectedStopId={selectedStop?.id ?? null}
          onSelectStop={handleSelectStop}
          showCounts={false}
        />

        <StopDetailCard stop={selectedStop} mode="passenger" />

        {/* Route Stops Timeline */}
        <View style={styles.timelineSection}>
          <Text style={styles.timelineTitle}>Route Stops</Text>
          {routeProgress.stopsWithStatus.map((stop) => (
            <TouchableOpacity
              key={stop.id}
              style={[
                styles.timelineRow,
                stop.id === selectedStop?.id && styles.timelineRowSelected,
              ]}
              onPress={() => handleSelectStop(stop)}
              activeOpacity={0.75}
            >
              <View
                style={[
                  styles.seqBadge,
                  stop.status === "done" && styles.seqDone,
                  stop.status === "next" && styles.seqNext,
                  stop.isCollege && styles.seqCollege,
                ]}
              >
                <Text
                  style={[
                    styles.seqText,
                    stop.status === "done" && { color: "#065F46" },
                    stop.status === "next" && { color: "#B45309" },
                    stop.isCollege && { color: "#FFFFFF" },
                  ]}
                >
                  {stop.isCollege ? "C" : stop.sequence}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.stopRowName}>{stop.name}</Text>
                <Text style={styles.stopRowMeta}>
                  {stop.isUserBoardingStop
                    ? "Your Boarding Stop"
                    : stop.isCollege
                    ? "Final Destination"
                    : stop.status === "done"
                    ? "Passed"
                    : stop.status === "next"
                    ? "Next Stop"
                    : "Upcoming"}
                  {typeof stop.etaMinutes === "number" && activeBus
                    ? ` · ${
                        stop.etaMinutes === 0
                          ? "Arriving"
                          : `${stop.etaMinutes} min`
                      }`
                    : ""}
                </Text>
              </View>
              {stop.isUserBoardingStop && (
                <View style={styles.myStopTag}>
                  <Text style={styles.myStopTagText}>My Stop</Text>
                </View>
              )}
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {/* Route Picker Modal */}
      <Modal
        visible={showRoutePicker}
        transparent
        animationType="fade"
        onRequestClose={() => setShowRoutePicker(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowRoutePicker(false)}
        >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Select Bus Route</Text>
            {buses.map((bus) => {
              const rId = bus.route?.id;
              if (!rId) return null;
              const isSelected = rId === selectedRouteId;
              return (
                <TouchableOpacity
                  key={rId}
                  style={[
                    styles.routeOption,
                    isSelected && styles.routeOptionSelected,
                  ]}
                  onPress={() => {
                    setSelectedRouteId(rId);
                    setShowRoutePicker(false);
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.routeOptionName,
                        isSelected && { color: "#5300B7" },
                      ]}
                    >
                      {bus.route?.name}
                    </Text>
                    <Text style={styles.routeOptionMeta}>
                      {bus.is_live !== false ? "Live now" : "Scheduled"} ·{" "}
                      {bus.route?.stops?.length ?? 0} stops
                    </Text>
                  </View>
                  {isSelected && (
                    <Ionicons name="checkmark-circle" size={20} color="#5300B7" />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#F8FAFC" },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F8FAFC",
    gap: 10,
  },
  loadingText: { fontSize: 13.5, color: "#64748B", fontWeight: "600" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#EEF2F6",
    gap: 10,
  },
  circleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center",
  },
  qrBtn: { backgroundColor: "#F8FAFC" },
  recenterBtn: { backgroundColor: "#F5F3FF", borderColor: "#DDD6FE" },
  headerTitleWrap: { flex: 1 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  headerTitle: { fontSize: 16, fontWeight: "800", color: "#111827", flexShrink: 1 },
  headerSubtitle: { marginTop: 2, fontSize: 12, color: "#64748B", fontWeight: "500" },
  scroll: { flex: 1 },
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
  },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  livePillText: { fontSize: 12, fontWeight: "700", color: "#111827" },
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
  },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  legendLineDone: { width: 12, height: 3, borderRadius: 2, backgroundColor: "#059669" },
  legendTextDone: { fontSize: 11.5, fontWeight: "700", color: "#065F46" },
  legendLineAhead: { width: 12, height: 3, borderRadius: 2, backgroundColor: "#6D28D9" },
  legendTextAhead: { fontSize: 11.5, fontWeight: "700", color: "#5300B7" },
  expandMapBtn: {
    position: "absolute",
    right: 12,
    bottom: 12,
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
  etaBanner: {
    marginHorizontal: 16,
    marginTop: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "#F5F3FF",
    borderWidth: 1,
    borderColor: "#DDD6FE",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  etaIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  etaTitle: { fontSize: 13.5, fontWeight: "800", color: "#4C1D95" },
  etaSubtitle: { marginTop: 2, fontSize: 12, color: "#6D28D9" },
  offlineBanner: {
    marginHorizontal: 16,
    marginTop: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "#F1F5F9",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  offlineBannerText: { fontSize: 12.5, color: "#475569", flex: 1 },
  timelineSection: { marginTop: 16, paddingHorizontal: 16, gap: 8 },
  timelineTitle: { fontSize: 15, fontWeight: "800", color: "#111827", marginBottom: 4 },
  timelineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#FFFFFF",
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  timelineRowSelected: {
    borderColor: "#6D28D9",
    backgroundColor: "#F5F3FF",
  },
  seqBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#F5F3FF",
    borderWidth: 1.5,
    borderColor: "#6D28D9",
    alignItems: "center",
    justifyContent: "center",
  },
  seqDone: { backgroundColor: "#ECFDF5", borderColor: "#059669" },
  seqNext: { backgroundColor: "#FFFBEB", borderColor: "#B45309" },
  seqCollege: { backgroundColor: "#111827", borderColor: "#111827" },
  seqText: { fontSize: 11.5, fontWeight: "800", color: "#5300B7" },
  stopRowName: { fontSize: 14, fontWeight: "700", color: "#111827" },
  stopRowMeta: { marginTop: 2, fontSize: 12, color: "#64748B" },
  myStopTag: {
    backgroundColor: "#F5F3FF",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#DDD6FE",
  },
  myStopTagText: { fontSize: 11, fontWeight: "700", color: "#5300B7" },
  scannerWrap: { flex: 1, backgroundColor: "#000000" },
  scannerOverlay: {
    position: "absolute",
    bottom: 24,
    left: 20,
    right: 20,
    alignItems: "center",
    gap: 14,
  },
  scannerHint: {
    color: "#FFFFFF",
    fontSize: 13.5,
    textAlign: "center",
    backgroundColor: "rgba(0,0,0,0.65)",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  scannerCancelBtn: {
    backgroundColor: "#DC2626",
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  scannerCancelText: { color: "#FFFFFF", fontWeight: "700", fontSize: 14 },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.45)",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 16,
    gap: 10,
  },
  modalTitle: { fontSize: 16, fontWeight: "800", color: "#111827", marginBottom: 4 },
  routeOption: {
    flexDirection: "row",
    alignItems: "center",
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  routeOptionSelected: {
    borderColor: "#6D28D9",
    backgroundColor: "#F5F3FF",
  },
  routeOptionName: { fontSize: 14.5, fontWeight: "700", color: "#111827" },
  routeOptionMeta: { marginTop: 2, fontSize: 12, color: "#64748B" },
});
