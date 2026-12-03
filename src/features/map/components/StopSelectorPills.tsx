import React from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import type { MapStop } from "../types/map.types";
import { formatShortStopName } from "../utils/geo";

interface StopSelectorPillsProps {
  stops: MapStop[];
  selectedStopId: string | null;
  onSelectStop: (stop: MapStop) => void;
  showCounts?: boolean;
}

export const StopSelectorPills: React.FC<StopSelectorPillsProps> = ({
  stops,
  selectedStopId,
  onSelectStop,
  showCounts = true,
}) => {
  if (stops.length === 0) return null;

  return (
    <View style={styles.wrapper}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {stops.map((stop) => {
          const isSelected = stop.id === selectedStopId;
          const label = formatShortStopName(stop.name);
          const countSuffix =
            showCounts && typeof stop.expected === "number" && stop.expected > 0
              ? ` (${stop.expected})`
              : "";

          return (
            <TouchableOpacity
              key={stop.id}
              onPress={() => onSelectStop(stop)}
              activeOpacity={0.75}
              style={[styles.pill, isSelected && styles.pillSelected]}
            >
              <Text
                style={[styles.pillText, isSelected && styles.pillTextSelected]}
                numberOfLines={1}
              >
                {label}
                {countSuffix}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    marginTop: 12,
  },
  scrollContent: {
    paddingHorizontal: 16,
    gap: 8,
  },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#FFFFFF",
    borderWidth: 1.5,
    borderColor: "#E2E8F0",
  },
  pillSelected: {
    backgroundColor: "#F5F3FF",
    borderColor: "#6D28D9",
  },
  pillText: {
    fontSize: 12.5,
    fontWeight: "600",
    color: "#334155",
  },
  pillTextSelected: {
    color: "#5300B7",
    fontWeight: "700",
  },
});
