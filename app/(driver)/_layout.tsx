import React from "react";
import { Stack } from "expo-router";

export default function DriverLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="leave" />
      <Stack.Screen name="payslips" />
      <Stack.Screen name="notifications" />
    </Stack>
  );
}
