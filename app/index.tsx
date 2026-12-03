import React from "react";
import { Redirect } from "expo-router";
import { useAuthStore } from "@store/authStore";
import { hasBusConductorAccess } from "@/utils/busAccess";
import { isFacultyOrStaffRole } from "@/utils/roleAccess";

export default function Index() {
  const { isAuthenticated, user } = useAuthStore();

  if (isAuthenticated) {
    if (user?.role === "guardian") {
      return <Redirect href="/(guardian)" />;
    }
    if (hasBusConductorAccess(user)) {
      return <Redirect href="/(driver)/(tabs)/dashboard" />;
    }
    if (isFacultyOrStaffRole(user?.role)) {
      return <Redirect href="/(faculty)/(tabs)/dashboard" />;
    }
    return <Redirect href="/(student)/(tabs)/dashboard" />;
  }

  return <Redirect href="/(auth)/login" />;
}
