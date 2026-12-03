import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  RefreshControl,
  Modal,
  Linking,
} from "react-native";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { busApi } from "../services/busApi";
import type {
  BusGeofenceAlert,
  BusStop,
  DriverDashboardData,
  StartTripResponse,
  TripStats,
  TripSummaryData,
} from "../types";
import {
  formatShortTime,
  getDriverInitials,
  getStoredActiveTrip,
  setStoredActiveTrip,
} from "../utils/driverStorage";
import { notificationsApi } from "@/features/notifications/api/notificationsApi";
import { useAuthStore } from "@store/authStore";
import { buildUrl } from "@services/api/buildUrl";
import { ROUTES } from "@/constants/route";

export const ConductorScreen: React.FC = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);
  const token = useAuthStore((state) => state.token);
  const collegeSchema = useAuthStore((state) => state.collegeSchema);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [dashboard, setDashboard] = useState<DriverDashboardData | null>(null);
  const [tripStats, setTripStats] = useState<TripStats | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);

  const [activeTrip, setActiveTrip] = useState<StartTripResponse | null>(null);
  const [isTracking, setIsTracking] = useState(false);
  const [speedKmh, setSpeedKmh] = useState<number>(0);
  const [distanceKm, setDistanceKm] = useState<number>(0);
  const [geofenceAlert, setGeofenceAlert] = useState<BusGeofenceAlert | null>(null);
  const [tripSubmitting, setTripSubmitting] = useState(false);

  const [summaryModal, setSummaryModal] = useState<TripSummaryData | null>(null);

  const socketRef = useRef<WebSocket | null>(null);
  const watcherRef = useRef<Location.LocationSubscription | null>(null);
  const lastPointRef = useRef<{ lat: number; lng: number } | null>(null);

  const loadAll = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMessage(null);

      const [dash, stats, unread, storedTrip] = await Promise.all([
        busApi.getDriverDashboard(),
        busApi.getTripStats().catch(() => null),
        notificationsApi.unreadCount().catch(() => 0),
        getStoredActiveTrip(),
      ]);

      setDashboard(dash);
      setTripStats(stats);
      setUnreadCount(unread);
      if (storedTrip) setActiveTrip(storedTrip);
    } catch (err: any) {
      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.message ||
        "No active bus route is assigned to your account. Please contact the Transport Office.";
      setErrorMessage(msg);
      setDashboard(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
    return () => {
      stopTracking();
    };
  }, [loadAll]);

  const stopTracking = () => {
    setIsTracking(false);
    if (watcherRef.current) {
      watcherRef.current.remove();
      watcherRef.current = null;
    }
    if (socketRef.current) {
      socketRef.current.close(1000, "Trip ended");
      socketRef.current = null;
    }
  };

  const beginWatching = async () => {
    if (watcherRef.current) {
      watcherRef.current.remove();
      watcherRef.current = null;
    }

    const watcher = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        timeInterval: 3500,
        distanceInterval: 5,
      },
      (loc) => {
        // Accuracy filter per docs: discard points > 35m accuracy
        if (loc.coords.accuracy != null && loc.coords.accuracy > 35) return;

        const lat = loc.coords.latitude;
        const lng = loc.coords.longitude;
        const rawSpeedMs = loc.coords.speed ?? 0;
        const kmh = rawSpeedMs > 0 ? Number((rawSpeedMs * 3.6).toFixed(1)) : 0;

        // Jitter filter: skip if stationary (< 8m and 0 speed)
        if (lastPointRef.current && kmh === 0) {
          const dLat = (lat - lastPointRef.current.lat) * 111320;
          const dLng = (lng - lastPointRef.current.lng) * 111320 * Math.cos((lat * Math.PI) / 180);
          if (Math.hypot(dLat, dLng) < 8) return;
        }
        lastPointRef.current = { lat, lng };
        setSpeedKmh(kmh);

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
  };

  const startTracking = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("Permission Denied", "Location permissions are required to stream live bus GPS.");
      return;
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
      };

      ws.onclose = () => {
        stopTracking();
      };

      socketRef.current = ws;
    } catch {
      Alert.alert("Connection Error", "Failed to connect to the live GPS tracking server.");
    }
  };

  const handleStartTrip = async () => {
    try {
      setTripSubmitting(true);
      const res = await busApi.startTrip();
      setActiveTrip(res);
      setDistanceKm(0);
      setGeofenceAlert(null);
      await setStoredActiveTrip(res);
      await startTracking();
    } catch (err: any) {
      Alert.alert(
        "Unable to Start Trip",
        err?.response?.data?.detail || err?.message || "Please try again."
      );
    } finally {
      setTripSubmitting(false);
    }
  };

  const handleEndTrip = async () => {
    const currentTripId = activeTrip?.trip_id;
    try {
      setTripSubmitting(true);
      stopTracking();
      const endRes = await busApi.endTrip();
      await setStoredActiveTrip(null);
      setActiveTrip(null);
      setGeofenceAlert(null);

      const summaryId = endRes?.trip_id || currentTripId;
      const finalDistance = endRes?.distance_km ?? distanceKm;
      loadAll(true);
      if (summaryId) {
        router.push({
          pathname: ROUTES.APP.DRIVER_TRIP_SUMMARY,
          params: { tripId: String(summaryId), distanceKm: String(finalDistance) },
        });
      }
    } catch (err: any) {
      Alert.alert(
        "Unable to End Trip",
        err?.response?.data?.detail || err?.message || "Please try again."
      );
    } finally {
      setTripSubmitting(false);
    }
  };

  const driverName =
    user?.first_name || user?.last_name
      ? `${user.first_name || ""} ${user.last_name || ""}`.trim()
      : user?.username || "Driver";
  const roleLabel = user?.is_bus_driver ? "Driver" : user?.is_bus_conductor ? "Conductor" : "Transit Staff";
  const initials = getDriverInitials(user?.first_name, user?.last_name, user?.username);

  const shiftLabel = new Date().getHours() < 12 ? "Morning Pickup Shift" : "Afternoon Drop Shift";

  const getStopBadge = (stop: BusStop, index: number, stops: BusStop[]) => {
    if (stop.expected > 0 && stop.absent === 0) {
      return { label: "Done", bg: "#E8F8F0", text: "#006C4A" };
    }
    const firstPendingIdx = stops.findIndex((s) => s.absent > 0 || s.boarded < s.expected);
    if (
      geofenceAlert?.stop_name === stop.name ||
      (firstPendingIdx !== -1 && firstPendingIdx === index)
    ) {
      return { label: "Next", bg: "#FFF3E6", text: "#8F4200" };
    }
    return { label: "Upcoming", bg: "#F1F5F9", text: "#64748B" };
  };

  if (loading) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color="#5300B7" />
        <Text style={styles.loadingText}>Loading assigned route...</Text>
      </View>
    );
  }

  if (!dashboard) {
    return (
      <View style={[styles.center, { paddingTop: insets.top, paddingHorizontal: 28 }]}>
        <View style={styles.emptyIconCircle}>
          <MaterialIcons name="directions-bus" size={34} color="#5300B7" />
        </View>
        <Text style={styles.emptyTitle}>No Route Assigned</Text>
        <Text style={styles.emptySubtitle}>
          {errorMessage || "No active bus route is assigned to your account. Please contact the Transport Office."}
        </Text>
        <TouchableOpacity style={styles.retryBtn} onPress={() => loadAll()} activeOpacity={0.8}>
          <Text style={styles.retryBtnText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const stops = dashboard.stops || [];

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarInitials}>{initials}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {dashboard.route_name}
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {driverName} · {roleLabel}
            </Text>
          </View>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <TouchableOpacity
            style={styles.bellBtn}
            onPress={() => router.push(ROUTES.APP.DRIVER_LIVE_MAP)}
            activeOpacity={0.7}
            accessibilityLabel="Live Route Map"
          >
            <Ionicons name="map-outline" size={20} color="#5300B7" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.bellBtn}
            onPress={() => router.push(ROUTES.APP.DRIVER_BUS_QR)}
            activeOpacity={0.7}
            accessibilityLabel="Bus Boarding QR"
          >
            <MaterialIcons name="qr-code-2" size={20} color="#1A1C1D" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.bellBtn}
            onPress={() => router.push(ROUTES.APP.DRIVER_NOTIFICATIONS)}
            activeOpacity={0.7}
            accessibilityLabel="Notifications"
          >
            <Ionicons name="notifications-outline" size={20} color="#1A1C1D" />
            {unreadCount > 0 && (
              <View style={styles.bellBadge}>
                <Text style={styles.bellBadgeText}>{unreadCount > 9 ? "9+" : unreadCount}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 96 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadAll(true)} tintColor="#5300B7" />
        }
      >
        {/* Active Trip Hero Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <View style={styles.gpsStatusRow}>
              <View
                style={[
                  styles.gpsDot,
                  { backgroundColor: isTracking ? "#006C4A" : "#94A3B8" },
                ]}
              />
              <Text style={[styles.gpsText, { color: isTracking ? "#006C4A" : "#4A4455" }]}>
                {isTracking ? `Live GPS Active · ${speedKmh} km/h` : "GPS Offline · Ready"}
              </Text>
            </View>
            <View style={styles.tripPill}>
              <Text style={styles.tripPillText}>
                {activeTrip ? `Trip #${activeTrip.trip_id}` : "Idle"}
              </Text>
            </View>
          </View>

          <Text style={styles.shiftTitle}>{shiftLabel}</Text>
          <Text style={styles.shiftSubtitle}>
            {activeTrip
              ? `Started ${formatShortTime(activeTrip.started_at)} · ${distanceKm} km covered`
              : "Tap below to start trip and stream live GPS"}
          </Text>

          {activeTrip ? (
            <TouchableOpacity
              style={[styles.tripActionBtn, styles.endTripBtn]}
              onPress={handleEndTrip}
              disabled={tripSubmitting}
              activeOpacity={0.85}
            >
              {tripSubmitting ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <>
                  <Ionicons name="stop-circle-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.tripActionText}>End Active Trip</Text>
                </>
              )}
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.tripActionBtn, styles.startTripBtn]}
              onPress={handleStartTrip}
              disabled={tripSubmitting}
              activeOpacity={0.85}
            >
              {tripSubmitting ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <>
                  <Ionicons name="play-circle-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.tripActionText}>Start Active Trip</Text>
                </>
              )}
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={{
              marginTop: 10,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 6,
              paddingVertical: 10,
              borderRadius: 12,
              backgroundColor: "#F5F3FF",
              borderWidth: 1,
              borderColor: "#DDD6FE",
            }}
            onPress={() => router.push(ROUTES.APP.DRIVER_LIVE_MAP)}
            activeOpacity={0.8}
          >
            <Ionicons name="map-outline" size={16} color="#5300B7" />
            <Text style={{ color: "#5300B7", fontWeight: "700", fontSize: 13.5 }}>
              Open Live Route Map
            </Text>
          </TouchableOpacity>

          {geofenceAlert && (
            <View style={styles.geofenceBanner}>
              <Ionicons name="navigate-outline" size={15} color="#006C4A" />
              <Text style={styles.geofenceText} numberOfLines={1}>
                Approaching {geofenceAlert.stop_name} ({Math.round(geofenceAlert.distance_metres)}m)
              </Text>
            </View>
          )}
        </View>

        {/* 3 Summary Stat Cards */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Expected</Text>
            <Text style={styles.statValue}>{dashboard.expected_total}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Boarded</Text>
            <Text style={[styles.statValue, { color: "#006C4A" }]}>{dashboard.boarded_total}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Pending</Text>
            <Text style={[styles.statValue, { color: "#8F4200" }]}>{dashboard.absent_total}</Text>
          </View>
        </View>

        {/* Scheduled Stops Section */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Scheduled Stops</Text>
          <Text style={styles.sectionCount}>
            {stops.length} {stops.length === 1 ? "stop" : "stops"}
          </Text>
        </View>

        {stops.length === 0 ? (
          <View style={styles.emptyStopsCard}>
            <Text style={styles.emptyStopsText}>No scheduled stops configured for this route.</Text>
          </View>
        ) : (
          <View style={styles.stopsList}>
            {stops.map((stop, idx) => {
              const badge = getStopBadge(stop, idx, stops);
              return (
                <View key={`${stop.name}-${idx}`} style={styles.stopCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.stopName}>{stop.name}</Text>
                    <Text style={styles.stopMeta}>
                      {stop.boarded} / {stop.expected} boarded
                      {stop.absent > 0 ? ` · ${stop.absent} pending` : ""}
                    </Text>
                  </View>
                  <View style={[styles.stopBadge, { backgroundColor: badge.bg }]}>
                    <Text style={[styles.stopBadgeText, { color: badge.text }]}>{badge.label}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Post-Trip Summary Modal */}
      <Modal
        visible={!!summaryModal}
        transparent
        animationType="slide"
        onRequestClose={() => setSummaryModal(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Trip #{summaryModal?.trip_id} Summary</Text>
              <TouchableOpacity onPress={() => setSummaryModal(null)} hitSlop={10}>
                <Ionicons name="close" size={22} color="#1A1C1D" />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSubtitle}>{summaryModal?.route_name}</Text>

            <View style={styles.modalStatsRow}>
              <View style={styles.modalStatBox}>
                <Text style={styles.statLabel}>Expected</Text>
                <Text style={styles.modalStatVal}>{summaryModal?.expected_count ?? 0}</Text>
              </View>
              <View style={styles.modalStatBox}>
                <Text style={styles.statLabel}>Boarded</Text>
                <Text style={[styles.modalStatVal, { color: "#006C4A" }]}>
                  {summaryModal?.boarded_count ?? 0}
                </Text>
              </View>
              <View style={styles.modalStatBox}>
                <Text style={styles.statLabel}>Missing</Text>
                <Text style={[styles.modalStatVal, { color: "#BA1A1A" }]}>
                  {summaryModal?.missing_count ?? 0}
                </Text>
              </View>
            </View>

            {(summaryModal?.missing_students?.length ?? 0) > 0 ? (
              <ScrollView style={{ maxHeight: 240, marginTop: 12 }}>
                <Text style={styles.missingHeader}>
                  {summaryModal?.missing_count} Students Did Not Board
                </Text>
                {summaryModal?.missing_students.map((st) => (
                  <View key={st.student_id} style={styles.missingRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.missingName}>{st.name}</Text>
                      <Text style={styles.missingMeta}>
                        {[st.class_label, st.stop_name].filter(Boolean).join(" · ")}
                      </Text>
                    </View>
                    {st.parent_phone ? (
                      <TouchableOpacity
                        style={styles.callBtn}
                        onPress={() => Linking.openURL(`tel:${st.parent_phone}`)}
                      >
                        <Ionicons name="call-outline" size={15} color="#FFFFFF" />
                        <Text style={styles.callBtnText}>Call</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ))}
              </ScrollView>
            ) : (
              <Text style={styles.allBoardedText}>All expected students boarded safely.</Text>
            )}

            <TouchableOpacity
              style={styles.modalDoneBtn}
              onPress={() => setSummaryModal(null)}
              activeOpacity={0.85}
            >
              <Text style={styles.modalDoneText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
  },
  loadingText: {
    marginTop: 12,
    fontSize: 13,
    color: "#4A4455",
  },
  emptyIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: "#F7EDFF",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1A1C1D",
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13.5,
    color: "#4A4455",
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 18,
  },
  retryBtn: {
    backgroundColor: "#5300B7",
    paddingHorizontal: 24,
    paddingVertical: 11,
    borderRadius: 10,
  },
  retryBtnText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 14,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#ECEAEF",
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    marginRight: 12,
  },
  avatarCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F7EDFF",
    borderWidth: 1,
    borderColor: "#DAC5FF",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  avatarInitials: {
    fontSize: 14,
    fontWeight: "700",
    color: "#3F008D",
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  headerSubtitle: {
    fontSize: 12,
    color: "#4A4455",
    marginTop: 1,
  },
  bellBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: "#E3E2E4",
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
  },
  bellBadge: {
    position: "absolute",
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#006C4A",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  bellBadgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 14,
  },
  heroCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "#7C3AED",
    padding: 16,
  },
  heroTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  gpsStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  gpsDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  gpsText: {
    fontSize: 12.5,
    fontWeight: "600",
  },
  tripPill: {
    backgroundColor: "#F4F3F6",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  tripPillText: {
    fontSize: 11.5,
    fontWeight: "600",
    color: "#4A4455",
  },
  shiftTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: "#1A1C1D",
  },
  shiftSubtitle: {
    fontSize: 12.5,
    color: "#4A4455",
    marginTop: 2,
    marginBottom: 14,
  },
  tripActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 13,
    borderRadius: 10,
  },
  startTripBtn: {
    backgroundColor: "#5300B7",
  },
  endTripBtn: {
    backgroundColor: "#B31B1B",
  },
  tripActionText: {
    color: "#FFFFFF",
    fontSize: 14.5,
    fontWeight: "700",
  },
  geofenceBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#E8F8F0",
    borderWidth: 1,
    borderColor: "#7C3AED",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginTop: 12,
  },
  geofenceText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#006C4A",
    flex: 1,
  },
  statsRow: {
    flexDirection: "row",
    gap: 10,
  },
  statCard: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E6E4EB",
    padding: 12,
  },
  statLabel: {
    fontSize: 11.5,
    fontWeight: "500",
    color: "#4A4455",
    marginBottom: 4,
  },
  statValue: {
    fontSize: 22,
    fontWeight: "800",
    color: "#1A1C1D",
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  sectionCount: {
    fontSize: 12.5,
    color: "#4A4455",
  },
  emptyStopsCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E6E4EB",
    padding: 18,
    alignItems: "center",
  },
  emptyStopsText: {
    fontSize: 13,
    color: "#64748B",
  },
  stopsList: {
    gap: 10,
  },
  stopCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E6E4EB",
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  stopName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  stopMeta: {
    fontSize: 12.5,
    color: "#4A4455",
    marginTop: 2,
  },
  stopBadge: {
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 12,
  },
  stopBadgeText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  statsStrip: {
    flexDirection: "row",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E6E4EB",
    padding: 12,
    marginTop: 2,
  },
  statsStripCol: {
    flex: 1,
    alignItems: "center",
  },
  statsStripDivider: {
    width: 1,
    backgroundColor: "#E6E4EB",
  },
  statsStripLabel: {
    fontSize: 11,
    color: "#64748B",
    marginBottom: 2,
  },
  statsStripVal: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#1A1C1D",
  },
  modalSubtitle: {
    fontSize: 13,
    color: "#4A4455",
    marginTop: 2,
    marginBottom: 14,
  },
  modalStatsRow: {
    flexDirection: "row",
    gap: 10,
  },
  modalStatBox: {
    flex: 1,
    backgroundColor: "#FAF9FC",
    borderRadius: 10,
    padding: 10,
    alignItems: "center",
  },
  modalStatVal: {
    fontSize: 18,
    fontWeight: "800",
    color: "#1A1C1D",
  },
  missingHeader: {
    fontSize: 13,
    fontWeight: "700",
    color: "#BA1A1A",
    marginBottom: 8,
  },
  missingRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  missingName: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  missingMeta: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 1,
  },
  callBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#006C4A",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  callBtnText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  allBoardedText: {
    textAlign: "center",
    color: "#006C4A",
    fontSize: 13.5,
    fontWeight: "600",
    marginVertical: 16,
  },
  modalDoneBtn: {
    backgroundColor: "#5300B7",
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 14,
  },
  modalDoneText: {
    color: "#FFFFFF",
    fontSize: 14.5,
    fontWeight: "700",
  },
});

export default ConductorScreen;
