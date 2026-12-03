import React from "react";
import { ConductorScreen } from "@/features/bus";
import { PassengerLiveMapScreen } from "@/features/map";
import { useAuthStore } from "@store/authStore";
import { hasBusConductorAccess } from "@/utils/busAccess";

export default function FacultyBusTrackingRoute() {
  const user = useAuthStore((state) => state.user);

  if (hasBusConductorAccess(user)) {
    return <ConductorScreen />;
  }

  return <PassengerLiveMapScreen />;
}
