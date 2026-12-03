import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import type { MapMode, MapStop } from "../types/map.types";

interface StopDetailCardProps {
  stop: MapStop | null;
  mode: MapMode;
  onScanPress?: () => void;
}

const STATUS_BADGE = {
  done: { label: "Done", bg: "#E8F8F0", text: "#006C4A" },
  next: { label: "Next Stop", bg: "#FFF3E6", text: "#B45309" },
  upcoming: { label: "Upcoming", bg: "#F5F3FF", text: "#5300B7" },
  college: { label: "Destination", bg: "#F1F5F9", text: "#1E293B" },
} as const;

export const StopDetailCard: React.FC<StopDetailCardProps> = ({
  stop,
  mode,
  onScanPress,
}) => {
  if (!stop) return null;

  const badge = STATUS_BADGE[stop.status] || STATUS_BADGE.upcoming;

  const parts: string[] = [];
  if (typeof stop.distanceKm === "number") {
    parts.push(`${stop.distanceKm.toFixed(1)} km ahead`);
  }
  if (typeof stop.etaMinutes === "number") {
    parts.push(stop.etaMinutes === 0 ? "Arriving now" : `ETA ${stop.etaMinutes} min`);
  }
  if (mode === "driver" && typeof stop.expected === "number") {
    parts.push(`${stop.boarded ?? 0} boarded, ${stop.waiting ?? 0} waiting`);
  }

  return (
    <View style={styles.card}>
      <View style={styles.left}>
        <View style={styles.titleRow}>
          <Text style={styles.stopName} numberOfLines={1}>
            {stop.name}
          </Text>
          <View style={[styles.badge, { backgroundColor: badge.bg }]}>
            <Text style={[styles.badgeText, { color: badge.text }]}>
              {badge.label}
            </Text>
          </View>
        </View>

        <Text style={styles.metaText} numberOfLines={2}>
          {parts.length > 0 ? parts.join(" · ") : "Scheduled route stop"}
        </Text>
      </View>

      {mode === "driver" && onScanPress ? (
        <TouchableOpacity
          style={styles.scanBtn}
          onPress={onScanPress}
          activeOpacity={0.85}
        >
          <MaterialIcons name="qr-code-scanner" size={18} color="#FFFFFF" />
          <Text style={styles.scanBtnText}>Scan</Text>
        </TouchableOpacity>
      ) : stop.isUserBoardingStop ? (
        <View style={styles.yourStopPill}>
          <Text style={styles.yourStopText}>Your Stop</Text>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginTop: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  left: {
    flex: 1,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  stopName: {
    fontSize: 16,
    fontWeight: "800",
    color: "#111827",
    flexShrink: 1,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  metaText: {
    marginTop: 5,
    fontSize: 12.5,
    color: "#64748B",
    lineHeight: 18,
  },
  scanBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#5300B7",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  scanBtnText: {
    color: "#FFFFFF",
    fontSize: 13.5,
    fontWeight: "700",
  },
  yourStopPill: {
    backgroundColor: "#F5F3FF",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#DDD6FE",
  },
  yourStopText: {
    color: "#5300B7",
    fontSize: 11.5,
    fontWeight: "700",
  },
});
