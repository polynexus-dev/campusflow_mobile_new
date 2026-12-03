import React from "react";
import { LecturerDashboardScreen, SupportStaffDashboardScreen } from "@/features/dashboard";
import { useAuthStore } from "@store/authStore";
import { isFacultyRole } from "@/utils/roleAccess";

export default function FacultyDashboardRoute() {
  const role = useAuthStore((state) => state.user?.role);

  if (isFacultyRole(role)) {
    return <LecturerDashboardScreen />;
  }

  return <SupportStaffDashboardScreen />;
}
