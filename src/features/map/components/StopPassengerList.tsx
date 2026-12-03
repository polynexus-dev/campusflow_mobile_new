import React from "react";
import { StyleSheet, Text, View } from "react-native";
import type { MapPassenger } from "../types/map.types";

interface StopPassengerListProps {
  passengers: MapPassenger[];
  stopName: string;
}

export const StopPassengerList: React.FC<StopPassengerListProps> = ({
  passengers,
  stopName,
}) => {
  const waitingCount = passengers.filter((p) => !p.boarded_today).length;

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.headerTitle}>Students & Faculty at This Stop</Text>
        <Text style={styles.headerCount}>{waitingCount} waiting</Text>
      </View>

      {passengers.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>
            No passengers assigned to {stopName}.
          </Text>
        </View>
      ) : (
        <View style={styles.list}>
          {passengers.map((passenger) => {
            const boarded = passenger.boarded_today;
            return (
              <View key={passenger.user_id} style={styles.rowCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name} numberOfLines={1}>
                    {passenger.name}
                  </Text>
                  <Text style={styles.subtitle} numberOfLines={1}>
                    {passenger.role || "Passenger"} ·{" "}
                    {boarded
                      ? `Boarded at ${passenger.boarding_stop}`
                      : `Waiting at ${passenger.boarding_stop}`}
                  </Text>
                </View>

                <View
                  style={[
                    styles.statusBadge,
                    { backgroundColor: boarded ? "#E8F8F0" : "#FFF3E6" },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      { color: boarded ? "#006C4A" : "#B45309" },
                    ]}
                  >
                    {boarded ? "Boarded" : "Waiting"}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: 16,
    paddingHorizontal: 16,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: "#111827",
  },
  headerCount: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#64748B",
  },
  list: {
    gap: 8,
  },
  rowCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  name: {
    fontSize: 14.5,
    fontWeight: "700",
    color: "#111827",
  },
  subtitle: {
    marginTop: 2,
    fontSize: 12,
    color: "#64748B",
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  emptyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    alignItems: "center",
  },
  emptyText: {
    fontSize: 13,
    color: "#64748B",
  },
});
