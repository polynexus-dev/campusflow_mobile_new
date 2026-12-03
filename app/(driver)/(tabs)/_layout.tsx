import React from "react";
import { Tabs } from "expo-router";
import { MaterialIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AnimatedTabBarButton } from "@/shared/ui/AnimatedTabBarButton";

export default function DriverTabsLayout() {
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: "#5300B7",
        tabBarInactiveTintColor: "#4A4455",
        tabBarStyle: {
          backgroundColor: "#FFFFFF",
          borderTopWidth: 1,
          borderTopColor: "#ECEAEF",
          height: 60 + (insets.bottom > 0 ? insets.bottom : 8),
          paddingTop: 6,
          paddingBottom: insets.bottom > 0 ? insets.bottom : 10,
          overflow: "hidden",
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "600",
        },
        tabBarButton: (props) => <AnimatedTabBarButton {...props} />,
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: "Trip",
          tabBarIcon: ({ color }) => (
            <MaterialIcons name="directions-bus" size={22} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="scan"
        options={{
          title: "Scan",
          tabBarIcon: ({ color }) => (
            <MaterialIcons name="qr-code-scanner" size={22} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="passengers"
        options={{
          title: "Roster",
          tabBarIcon: ({ color }) => (
            <MaterialIcons name="groups" size={22} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color }) => (
            <MaterialIcons name="person-outline" size={22} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
