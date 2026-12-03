import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  FlatList,
  TouchableOpacity,
  RefreshControl,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialIcons } from "@expo/vector-icons";
import { busApi } from "../services/busApi";
import type { BusPassenger, DriverDashboardData } from "../types";
import { getDriverInitials } from "../utils/driverStorage";
import { useAuthStore } from "@store/authStore";

type RosterFilter = "all" | "boarded" | "fee_due";

export const PassengerRosterScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const user = useAuthStore((state) => state.user);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dashboard, setDashboard] = useState<DriverDashboardData | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [filter, setFilter] = useState<RosterFilter>("all");

  const loadRoster = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMessage(null);
      const data = await busApi.getDriverDashboard();
      setDashboard(data);
    } catch (err: any) {
      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.message ||
        "No passenger roster available. Check your active route assignment.";
      setErrorMessage(msg);
      setDashboard(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadRoster();
  }, [loadRoster]);

  const passengers = dashboard?.passengers || [];
  const boardedCount = useMemo(
    () => passengers.filter((p) => p.boarded_today).length,
    [passengers]
  );

  const filtered = useMemo(() => {
    if (filter === "boarded") return passengers.filter((p) => p.boarded_today);
    if (filter === "fee_due") return passengers.filter((p) => p.fee_status === "pending");
    return passengers;
  }, [passengers, filter]);

  const initials = getDriverInitials(user?.first_name, user?.last_name, user?.username);
  const totalDues = Number(dashboard?.total_pending_bus_dues || 0);

  const formatRole = (role: string) =>
    role ? role.charAt(0).toUpperCase() + role.slice(1) : "Passenger";

  const renderItem = ({ item }: { item: BusPassenger }) => (
    <View style={styles.rosterCard}>
      <View style={{ flex: 1, marginRight: 12 }}>
        <Text style={styles.rosterName}>{item.name}</Text>
        <Text style={styles.rosterMeta}>
          {formatRole(item.role)} · {item.boarding_stop}
        </Text>
      </View>

      <View style={{ alignItems: "flex-end", gap: 6 }}>
        <View
          style={[
            styles.statusPill,
            { backgroundColor: item.boarded_today ? "#E8F8F0" : "#F1F5F9" },
          ]}
        >
          <Text
            style={[
              styles.statusPillText,
              { color: item.boarded_today ? "#006C4A" : "#64748B" },
            ]}
          >
            {item.boarded_today ? "Boarded" : "Not Boarded"}
          </Text>
        </View>

        {item.fee_status === "pending" ? (
          <Text style={styles.feeDueText}>
            ₹{Number(item.balance_fee || 0).toLocaleString("en-IN")} Due
          </Text>
        ) : item.fee_status === "paid" ? (
          <Text style={styles.feePaidText}>Fee Paid</Text>
        ) : (
          <Text style={styles.feePayrollText}>Payroll</Text>
        )}
      </View>
    </View>
  );

  if (loading) {
    return (
      <View style={[styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color="#5300B7" />
        <Text style={styles.loadingText}>Loading passenger roster...</Text>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.avatarCircle}>
            <Text style={styles.avatarInitials}>{initials}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle}>Passenger Roster</Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {passengers.length} Assigned · ₹{totalDues.toLocaleString("en-IN")} Dues
            </Text>
          </View>
        </View>
        <Text style={styles.ratioText}>
          {boardedCount}/{passengers.length}
        </Text>
      </View>

      {/* Filter Pills */}
      <View style={styles.filterRow}>
        <TouchableOpacity
          style={[styles.filterPill, filter === "all" && styles.filterPillActive]}
          onPress={() => setFilter("all")}
          activeOpacity={0.8}
        >
          <Text style={[styles.filterText, filter === "all" && styles.filterTextActive]}>
            All ({passengers.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.filterPill, filter === "boarded" && styles.filterPillActive]}
          onPress={() => setFilter("boarded")}
          activeOpacity={0.8}
        >
          <Text style={[styles.filterText, filter === "boarded" && styles.filterTextActive]}>
            Boarded ({boardedCount})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.filterPill, filter === "fee_due" && styles.filterPillActive]}
          onPress={() => setFilter("fee_due")}
          activeOpacity={0.8}
        >
          <Text style={[styles.filterText, filter === "fee_due" && styles.filterTextActive]}>
            Fee Due
          </Text>
        </TouchableOpacity>
      </View>

      {/* List */}
      <FlatList
        data={filtered}
        keyExtractor={(item) => String(item.user_id)}
        renderItem={renderItem}
        contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + 96 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadRoster(true)} tintColor="#5300B7" />
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <MaterialIcons name="people-outline" size={34} color="#94A3B8" />
            <Text style={styles.emptyTitle}>
              {errorMessage
                ? "Roster Unavailable"
                : passengers.length === 0
                  ? "No Passengers Assigned"
                  : "No Matching Passengers"}
            </Text>
            <Text style={styles.emptySub}>
              {errorMessage
                ? errorMessage
                : passengers.length === 0
                  ? "No passengers are currently subscribed to this bus route."
                  : "Try switching the filter tab above."}
            </Text>
          </View>
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#FAF9FC",
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FAF9FC",
  },
  loadingText: {
    marginTop: 12,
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
  ratioText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#4A4455",
  },
  filterRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  filterPillActive: {
    backgroundColor: "#5300B7",
    borderColor: "#5300B7",
  },
  filterText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  filterTextActive: {
    color: "#FFFFFF",
  },
  listContent: {
    paddingHorizontal: 16,
    gap: 10,
  },
  rosterCard: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E6E4EB",
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  rosterName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1A1C1D",
  },
  rosterMeta: {
    fontSize: 12.5,
    color: "#4A4455",
    marginTop: 2,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  statusPillText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  feeDueText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#8F4200",
  },
  feePaidText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#006C4A",
  },
  feePayrollText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#4A4455",
  },
  emptyBox: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E6E4EB",
    padding: 28,
    alignItems: "center",
    marginTop: 12,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1A1C1D",
    marginTop: 10,
    marginBottom: 4,
  },
  emptySub: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 19,
  },
});

export default PassengerRosterScreen;
