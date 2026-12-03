import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Modal,
  TextInput,
  FlatList,
  Switch,
} from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { MaterialIcons, Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { busApi } from "../services/busApi";
import type {
  BusPassenger,
  DriverDashboardData,
  OfflineScanItem,
  ScanDirection,
  ScanResultStatus,
  ScanStudentPayload,
  ScanStudentResponse,
  StartTripResponse,
} from "../types";
import {
  getDriverInitials,
  getOfflineScans,
  getStoredActiveTrip,
  setOfflineScans,
} from "../utils/driverStorage";
import { useAuthStore } from "@store/authStore";

interface ScanFeedItem {
  id: string;
  status: ScanResultStatus;
  title: string;
  subtitle: string;
  detail?: string;
}

export const ScanScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);
  const [permission, requestPermission] = useCameraPermissions();

  const [dashboard, setDashboard] = useState<DriverDashboardData | null>(null);
  const [activeTrip, setActiveTrip] = useState<StartTripResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [direction, setDirection] = useState<ScanDirection>("board");
  const [authorizedPickup, setAuthorizedPickup] = useState(false);

  const [offlineQueue, setOfflineQueue] = useState<OfflineScanItem[]>([]);
  const [scanFeed, setScanFeed] = useState<ScanFeedItem[]>([]);
  const [processingScan, setProcessingScan] = useState(false);
  const [lastToken, setLastToken] = useState<{ token: string; ts: number } | null>(null);

  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualSearch, setManualSearch] = useState("");

  const loadState = useCallback(async () => {
    try {
      setLoading(true);
      const [dash, storedTrip, queue] = await Promise.all([
        busApi.getDriverDashboard().catch(() => null),
        getStoredActiveTrip(),
        getOfflineScans(),
      ]);
      setDashboard(dash);
      setActiveTrip(storedTrip);
      setOfflineQueue(queue);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadState();
    }, [loadState])
  );

  const flushOfflineQueue = useCallback(async () => {
    const queue = await getOfflineScans();
    if (queue.length === 0) return;

    const remaining: OfflineScanItem[] = [];
    for (const item of queue) {
      try {
        await busApi.scanStudent(item.payload);
      } catch (err: any) {
        if (!err?.response) {
          remaining.push(item);
        }
      }
    }
    await setOfflineScans(remaining);
    setOfflineQueue(remaining);
  }, []);

  useEffect(() => {
    flushOfflineQueue();
  }, [flushOfflineQueue]);

  const currentStop = useMemo(() => {
    if (!dashboard?.stops?.length) return dashboard?.route_name || "";
    const pendingStop = dashboard.stops.find((s) => s.absent > 0 || s.boarded < s.expected);
    return pendingStop?.name || dashboard.stops[0].name;
  }, [dashboard]);

  const addFeedItem = (res: ScanStudentResponse) => {
    const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    let title = res.message;
    if (res.status === "boarded") {
      title = res.message || `Boarded · ${nowTime}`;
    } else if (res.status === "alighted") {
      title = res.message || `Alighted · ${nowTime}`;
    } else if (res.status === "wrong_route") {
      title = "Wrong Route";
    } else if (res.status === "not_subscribed") {
      title = "Not Subscribed";
    } else if (res.status === "already_scanned") {
      title = "Already Scanned";
    } else if (res.status === "no_authorized_pickup") {
      title = "No Authorized Pickup";
    } else if (res.status === "unreadable") {
      title = "Unreadable ID Card";
    }

    const subtitle =
      res.status === "boarded" || res.status === "alighted"
        ? res.student_name || "Student"
        : res.message;

    const detail =
      res.status === "boarded" || res.status === "alighted"
        ? [res.class_label, res.stop_name].filter(Boolean).join(" · ")
        : undefined;

    setScanFeed((prev) => [
      {
        id: `${Date.now()}-${Math.random()}`,
        status: res.status,
        title,
        subtitle,
        detail,
      },
      ...prev.slice(0, 9),
    ]);
  };

  const submitScan = async (qrToken: string, stopName?: string) => {
    if (!activeTrip?.trip_id) {
      addFeedItem({
        status: "unreadable",
        message: "Start an active trip on the Trip tab before scanning students.",
      });
      return;
    }

    const payload: ScanStudentPayload = {
      trip_id: activeTrip.trip_id,
      student_qr_token: qrToken,
      direction,
      stop_name: stopName || currentStop || undefined,
      authorized_pickup_confirmed: direction === "alight" ? authorizedPickup : false,
    };

    try {
      setProcessingScan(true);
      const res = await busApi.scanStudent(payload);
      addFeedItem(res);
    } catch (err: any) {
      const data = err?.response?.data;
      if (data && data.status) {
        addFeedItem(data as ScanStudentResponse);
      } else if (!err?.response) {
        // Network offline -> queue locally
        const item: OfflineScanItem = {
          id: `${Date.now()}-${Math.random()}`,
          payload,
          queued_at: new Date().toISOString(),
        };
        const updated = [...offlineQueue, item];
        await setOfflineScans(updated);
        setOfflineQueue(updated);
        addFeedItem({
          status: "already_scanned",
          message: "Saved Offline — will sync automatically when network returns.",
        });
      } else {
        addFeedItem({
          status: "unreadable",
          message: data?.detail || data?.message || "Could not verify this ID card.",
        });
      }
    } finally {
      setProcessingScan(false);
    }
  };

  const handleBarCodeScanned = ({ data }: { data: string }) => {
    const now = Date.now();
    if (processingScan) return;
    if (lastToken && lastToken.token === data && now - lastToken.ts < 3000) {
      return;
    }
    setLastToken({ token: data, ts: now });
    submitScan(data);
  };

  const filteredPassengers = useMemo(() => {
    const list = dashboard?.passengers || [];
    if (!manualSearch.trim()) return list;
    const q = manualSearch.trim().toLowerCase();
    return list.filter(
      (p) => p.name.toLowerCase().includes(q) || p.boarding_stop.toLowerCase().includes(q)
    );
  }, [dashboard, manualSearch]);

  const handleManualSelect = (passenger: BusPassenger) => {
    setManualModalOpen(false);
    if (!passenger.qr_token) {
      addFeedItem({
        status: "unreadable",
        message: `${passenger.name} does not have a digital QR token yet. Ask them to open Digital ID.`,
      });
      return;
    }
    submitScan(passenger.qr_token, passenger.boarding_stop);
  };

  const getFeedStyle = (status: ScanResultStatus) => {
    switch (status) {
      case "boarded":
      case "alighted":
        return { bg: "#EEFBF3", border: "#10B981", titleColor: "#006C4A", icon: "checkmark-circle-outline" as const, iconColor: "#006C4A" };
      case "already_scanned":
        return { bg: "#FEFCE8", border: "#EAB308", titleColor: "#854D0E", icon: "alert-circle-outline" as const, iconColor: "#CA8A04" };
      case "no_authorized_pickup":
        return { bg: "#FFF7ED", border: "#F97316", titleColor: "#9A3412", icon: "warning-outline" as const, iconColor: "#EA580C" };
      case "wrong_route":
      case "not_subscribed":
        return { bg: "#FEF2F2", border: "#EF4444", titleColor: "#B31B1B", icon: "alert-circle-outline" as const, iconColor: "#B31B1B" };
      default:
        return { bg: "#F4F3F6", border: "#94A3B8", titleColor: "#4A4455", icon: "help-circle-outline" as const, iconColor: "#4A4455" };
    }
  };

  const initials = getDriverInitials(user?.first_name, user?.last_name, user?.username);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarInitials}>{initials}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle}>ID Card Scanner</Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {activeTrip ? `Trip #${activeTrip.trip_id}` : "No Active Trip"}
              {currentStop ? ` · ${currentStop}` : ""}
            </Text>
          </View>
        </View>

        <TouchableOpacity style={styles.offlinePill} onPress={flushOfflineQueue} activeOpacity={0.75}>
          <Text style={styles.offlinePillText}>{offlineQueue.length} Offline</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 96 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Direction Segmented Control */}
        <View style={styles.segmentContainer}>
          <TouchableOpacity
            style={[styles.segmentBtn, direction === "board" && styles.segmentBtnActive]}
            onPress={() => setDirection("board")}
            activeOpacity={0.8}
          >
            <Text style={[styles.segmentText, direction === "board" && styles.segmentTextActive]}>
              Board (Pickup)
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.segmentBtn, direction === "alight" && styles.segmentBtnActive]}
            onPress={() => setDirection("alight")}
            activeOpacity={0.8}
          >
            <Text style={[styles.segmentText, direction === "alight" && styles.segmentTextActive]}>
              Alight (Drop)
            </Text>
          </TouchableOpacity>
        </View>

        {/* Authorized Pickup Toggle for Alight */}
        {direction === "alight" && (
          <View style={styles.pickupCard}>
            <View style={{ flex: 1, marginRight: 10 }}>
              <Text style={styles.pickupTitle}>Authorized Guardian Pickup</Text>
              <Text style={styles.pickupSub}>
                Confirm parent or authorized adult is present at drop stop
              </Text>
            </View>
            <Switch
              value={authorizedPickup}
              onValueChange={setAuthorizedPickup}
              trackColor={{ false: "#CBD5E1", true: "#C4B5FD" }}
              thumbColor={authorizedPickup ? "#5300B7" : "#F8FAFC"}
            />
          </View>
        )}

        {/* Camera Scanner Box */}
        <View style={styles.scannerBox}>
          {permission?.granted ? (
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
              onBarcodeScanned={handleBarCodeScanned}
            />
          ) : null}

          <View style={styles.scannerOverlay}>
            <View style={styles.reticleBox}>
              <MaterialIcons name="qr-code-scanner" size={34} color="#D8B4FE" />
            </View>
            <Text style={styles.scannerHint}>
              Point camera at Student Digital or Physical ID QR
            </Text>

            <View style={styles.scannerBtnRow}>
              {!permission?.granted && (
                <TouchableOpacity
                  style={styles.enableCamBtn}
                  onPress={requestPermission}
                  activeOpacity={0.85}
                >
                  <Text style={styles.enableCamText}>Enable Camera</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={styles.manualBtn}
                onPress={() => setManualModalOpen(true)}
                activeOpacity={0.85}
              >
                <Text style={styles.manualBtnText}>Manual Roll-Call Lookup</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Scan Results Feed */}
        {loading ? (
          <ActivityIndicator size="small" color="#5300B7" style={{ marginTop: 12 }} />
        ) : scanFeed.length === 0 ? (
          <View style={styles.emptyFeedBox}>
            <Text style={styles.emptyFeedText}>
              {activeTrip
                ? "No scans recorded yet for this session. Scan a student ID QR or use Manual Roll-Call Lookup."
                : "Start an active trip on the Trip tab to begin scanning passenger IDs."}
            </Text>
          </View>
        ) : (
          <View style={styles.feedList}>
            {scanFeed.map((item) => {
              const st = getFeedStyle(item.status);
              return (
                <View
                  key={item.id}
                  style={[styles.feedCard, { backgroundColor: st.bg, borderColor: st.border }]}
                >
                  <View style={styles.feedHeader}>
                    <Text style={[styles.feedTitle, { color: st.titleColor }]}>{item.title}</Text>
                    <Ionicons name={st.icon} size={18} color={st.iconColor} />
                  </View>
                  <Text
                    style={[
                      styles.feedSubtitle,
                      item.status !== "boarded" && item.status !== "alighted"
                        ? { color: st.titleColor, fontWeight: "500", fontSize: 13 }
                        : null,
                    ]}
                  >
                    {item.subtitle}
                  </Text>
                  {item.detail ? <Text style={styles.feedDetail}>{item.detail}</Text> : null}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Manual Roll-Call Lookup Modal */}
      <Modal
        visible={manualModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setManualModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Manual Roll-Call Lookup</Text>
              <TouchableOpacity onPress={() => setManualModalOpen(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color="#1A1C1D" />
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.searchInput}
              placeholder="Search student by name or stop..."
              placeholderTextColor="#94A3B8"
              value={manualSearch}
              onChangeText={setManualSearch}
            />

            <FlatList
              data={filteredPassengers}
              keyExtractor={(item) => String(item.user_id)}
              style={{ maxHeight: 320 }}
              ListEmptyComponent={
                <Text style={styles.emptyModalText}>
                  {dashboard
                    ? "No passengers match your search."
                    : "No active route roster loaded."}
                </Text>
              }
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.manualRow}
                  onPress={() => handleManualSelect(item)}
                  activeOpacity={0.7}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.manualName}>{item.name}</Text>
                    <Text style={styles.manualMeta}>
                      {item.role} · {item.boarding_stop}
                    </Text>
                  </View>
                  <Text style={styles.manualAction}>Select</Text>
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#FAF9FC",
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
    marginRight: 10,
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
  offlinePill: {
    backgroundColor: "#F7EDFF",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  offlinePillText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#5300B7",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 14,
  },
  segmentContainer: {
    flexDirection: "row",
    backgroundColor: "#F1F0F5",
    borderRadius: 12,
    padding: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 9,
    alignItems: "center",
  },
  segmentBtnActive: {
    backgroundColor: "#5300B7",
  },
  segmentText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#4A4455",
  },
  segmentTextActive: {
    color: "#FFFFFF",
  },
  pickupCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E6E4EB",
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  pickupTitle: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  pickupSub: {
    fontSize: 11.5,
    color: "#4A4455",
    marginTop: 1,
  },
  scannerBox: {
    height: 270,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "#7C3AED",
    backgroundColor: "#26272B",
    overflow: "hidden",
    justifyContent: "center",
    alignItems: "center",
  },
  scannerOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(38, 39, 43, 0.55)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 18,
  },
  reticleBox: {
    width: 112,
    height: 112,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "rgba(216, 180, 254, 0.7)",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 14,
  },
  scannerHint: {
    color: "#F8FAFC",
    fontSize: 12.5,
    fontWeight: "500",
    textAlign: "center",
    marginBottom: 14,
  },
  scannerBtnRow: {
    flexDirection: "row",
    gap: 10,
    flexWrap: "wrap",
    justifyContent: "center",
  },
  enableCamBtn: {
    backgroundColor: "#5300B7",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  enableCamText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  manualBtn: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  manualBtnText: {
    color: "#1A1C1D",
    fontSize: 13,
    fontWeight: "700",
  },
  emptyFeedBox: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E6E4EB",
    padding: 16,
  },
  emptyFeedText: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 19,
  },
  feedList: {
    gap: 10,
  },
  feedCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
  },
  feedHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  feedTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  feedSubtitle: {
    fontSize: 16,
    fontWeight: "800",
    color: "#1A1C1D",
  },
  feedDetail: {
    fontSize: 12.5,
    color: "#4A4455",
    marginTop: 2,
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
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: "800",
    color: "#1A1C1D",
  },
  searchInput: {
    backgroundColor: "#FAF9FC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: "#1A1C1D",
    marginBottom: 10,
  },
  manualRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  manualName: {
    fontSize: 14.5,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  manualMeta: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },
  manualAction: {
    fontSize: 13,
    fontWeight: "700",
    color: "#5300B7",
  },
  emptyModalText: {
    textAlign: "center",
    color: "#64748B",
    paddingVertical: 24,
    fontSize: 13,
  },
});

export default ScanScreen;
