import React from "react";
import { Stack } from "expo-router";

export default function FacultyLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="lecturer-history" />
      <Stack.Screen name="assignments/[id]" />
      <Stack.Screen name="leave" />
      <Stack.Screen name="payslips" />
      <Stack.Screen name="announcements" />
      <Stack.Screen name="bus-tracking" />
      <Stack.Screen name="clearance" />
      <Stack.Screen name="live-map" />
      <Stack.Screen name="notifications" />
      <Stack.Screen name="library" />
      <Stack.Screen name="my-profile" />
      <Stack.Screen name="register-face" />
      <Stack.Screen name="self-attendance" />
      <Stack.Screen name="student-directory" />
      <Stack.Screen name="syllabus-tracker" />
      <Stack.Screen name="valuation" />
      <Stack.Screen name="valuation-bundle/[id]" />
    </Stack>
  );
}
