import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { OSMMap, buildRouteProgress } from "@/features/map";

export interface BusMapStop {
  name: string;
  lat: number;
  lng: number;
}

interface BusMapProps {
  stops: BusMapStop[];
  busLocation?: { lat: number; lng: number } | null;
  boardingStopName?: string | null;
}

export const BusMap: React.FC<BusMapProps> = ({
  stops,
  busLocation,
  boardingStopName,
}) => {
  const progress = useMemo(
    () =>
      buildRouteProgress({
        stops,
        busLocation: busLocation ? { lat: busLocation.lat, lng: busLocation.lng } : null,
        userBoardingStopName: boardingStopName,
      }),
    [stops, busLocation, boardingStopName]
  );

  return (
    <View style={styles.container}>
      <OSMMap
        mode="passenger"
        stops={progress.stopsWithStatus}
        donePolyline={progress.donePolyline}
        aheadPolyline={progress.aheadPolyline}
        busLocation={
          busLocation ? { lat: busLocation.lat, lng: busLocation.lng } : null
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    height: 300,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
});
