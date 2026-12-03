import React from "react";
import { Stack } from "expo-router";

export default function DriverLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="live-map" />
      <Stack.Screen name="trip-summary" />
      <Stack.Screen name="bus-qr" />
      <Stack.Screen name="leave" />
      <Stack.Screen name="payslips" />
      <Stack.Screen name="notifications" />
    </Stack>
  );
}
