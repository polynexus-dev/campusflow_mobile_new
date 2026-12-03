import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Linking,
  Alert,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { busApi } from "../services/busApi";
import type { TripStats, TripSummaryData } from "../types";
import { getDriverInitials } from "../utils/driverStorage";
import { useAuthStore } from "@store/authStore";

export const TripSummaryScreen: React.FC = () => {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ tripId?: string; distanceKm?: string }>();
  const user = useAuthStore((state) => state.user);

  const tripId = params.tripId ? Number(params.tripId) : null;
  const fallbackDistance = params.distanceKm ? Number(params.distanceKm) : 0;

  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<TripSummaryData | null>(null);
  const [stats, setStats] = useState<TripStats | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMessage(null);
      const [sumRes, statsRes] = await Promise.all([
        tripId ? busApi.getTripSummary(tripId).catch(() => null) : Promise.resolve(null),
        busApi.getTripStats().catch(() => null),
      ]);
      setSummary(sumRes);
      setStats(statsRes);
      if (!sumRes && !statsRes) {
        setErrorMessage("Trip summary is not available yet.");
      }
    } finally {
      setLoading(false);
    }
  }, [tripId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCallParent = (phone?: string, studentName?: string) => {
    if (!phone) {
      Alert.alert("No Phone Number", `Guardian phone number is not available for ${studentName || "this student"}.`);
      return;
    }
    Linking.openURL(`tel:${phone}`);
  };

  const initials = getDriverInitials(user?.first_name, user?.last_name, user?.username);
  const missingStudents = summary?.missing_students || [];
  const missingCount = summary?.missing_count ?? missingStudents.length;

  if (loading) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color="#5300B7" />
        <Text style={styles.loadingText}>Loading trip summary...</Text>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.avatarCircle}
            activeOpacity={0.75}
            accessibilityLabel="Back to Trip"
          >
            <Text style={styles.avatarInitials}>{initials}</Text>
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle}>Trip Summary</Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {tripId ? `Trip #${tripId}` : "Completed Trip"}
              {fallbackDistance > 0 ? ` · ${fallbackDistance} km` : ""}
            </Text>
          </View>
        </View>

        <View style={styles.completedPill}>
          <Text style={styles.completedPillText}>Completed</Text>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 32 }]}
        showsVerticalScrollIndicator={false}
      >
        {errorMessage ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>{errorMessage}</Text>
          </View>
        ) : (
          <>
            {/* Missing Students Alert Banner */}
            {missingCount > 0 ? (
              <View style={styles.missingBanner}>
                <Text style={styles.missingBannerTitle}>
                  {missingCount} {missingCount === 1 ? "Student" : "Students"} Did Not Board
                </Text>
                <Text style={styles.missingBannerSub}>Guardians Notified</Text>
              </View>
            ) : (
              <View style={styles.allBoardedBanner}>
                <Ionicons name="checkmark-circle-outline" size={18} color="#006C4A" />
                <Text style={styles.allBoardedText}>All Expected Students Boarded</Text>
              </View>
            )}

            {/* Missing Students List */}
            {missingStudents.length > 0 && (
              <View style={styles.missingList}>
                {missingStudents.map((st) => (
                  <View key={st.student_id} style={styles.missingCard}>
                    <View style={{ flex: 1, marginRight: 10 }}>
                      <Text style={styles.studentName}>{st.name}</Text>
                      <Text style={styles.studentMeta}>
                        {[st.class_label, st.stop_name].filter(Boolean).join(" · ") || "Assigned Route"}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.callParentBtn}
                      onPress={() => handleCallParent(st.parent_phone, st.name)}
                      activeOpacity={0.85}
                    >
                      <Ionicons name="call-outline" size={14} color="#FFFFFF" />
                      <Text style={styles.callParentText}>Call Parent</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}
          </>
        )}

        {/* Driver Performance */}
        <Text style={styles.perfSectionTitle}>Driver Performance</Text>
        {stats ? (
          <View style={styles.perfRow}>
            <View style={styles.perfCard}>
              <Text style={styles.perfLabel}>This Week</Text>
              <Text style={[styles.perfDistance, { color: "#5300B7" }]}>
                {stats.distance_this_week_km} km
              </Text>
              <Text style={styles.perfTrips}>
                {stats.trips_this_week} completed {stats.trips_this_week === 1 ? "trip" : "trips"}
              </Text>
            </View>

            <View style={styles.perfCard}>
              <Text style={styles.perfLabel}>This Month</Text>
              <Text style={[styles.perfDistance, { color: "#006C4A" }]}>
                {stats.distance_this_month_km} km
              </Text>
              <Text style={styles.perfTrips}>
                {stats.trips_this_month} completed {stats.trips_this_month === 1 ? "trip" : "trips"}
              </Text>
            </View>
          </View>
        ) : (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No driver performance stats available yet.</Text>
          </View>
        )}

        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => router.back()}
          activeOpacity={0.85}
        >
          <Text style={styles.backBtnText}>Back to Trip</Text>
        </TouchableOpacity>
      </ScrollView>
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
    marginTop: 10,
    fontSize: 13,
    color: "#4A4455",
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
  completedPill: {
    backgroundColor: "#E8F8F0",
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
  },
  completedPillText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#006C4A",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 14,
  },
  missingBanner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#EF4444",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  missingBannerTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#B31B1B",
  },
  missingBannerSub: {
    fontSize: 12,
    fontWeight: "600",
    color: "#B31B1B",
  },
  allBoardedBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#E8F8F0",
    borderWidth: 1,
    borderColor: "#10B981",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  allBoardedText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#006C4A",
  },
  missingList: {
    gap: 10,
  },
  missingCard: {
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
  studentName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  studentMeta: {
    fontSize: 12.5,
    color: "#4A4455",
    marginTop: 2,
  },
  callParentBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#5300B7",
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  callParentText: {
    color: "#FFFFFF",
    fontSize: 12.5,
    fontWeight: "700",
  },
  perfSectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1A1C1D",
    marginTop: 4,
  },
  perfRow: {
    flexDirection: "row",
    gap: 12,
  },
  perfCard: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E6E4EB",
    padding: 14,
  },
  perfLabel: {
    fontSize: 12,
    color: "#4A4455",
    marginBottom: 4,
  },
  perfDistance: {
    fontSize: 22,
    fontWeight: "800",
    marginBottom: 4,
  },
  perfTrips: {
    fontSize: 12,
    color: "#4A4455",
  },
  emptyCard: {
    backgroundColor: "#FAF9FC",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E6E4EB",
    padding: 18,
    alignItems: "center",
  },
  emptyText: {
    fontSize: 13,
    color: "#64748B",
  },
  backBtn: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
    backgroundColor: "#FAF9FC",
  },
  backBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1A1C1D",
  },
});

export default TripSummaryScreen;
