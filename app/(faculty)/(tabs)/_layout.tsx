import React from "react";
import { Tabs } from "expo-router";
import { MaterialIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Platform } from "react-native";
import { AnimatedTabBarButton } from "@/shared/ui/AnimatedTabBarButton";

export default function FacultyTabsLayout() {
  const insets = useSafeAreaInsets();

  const activeColor = "#5300B7";
  const inactiveColor = "#4A4455";
  const borderColor = "#E3E2E4";
  const backgroundColor = "#FFFFFF";

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: activeColor,
        tabBarInactiveTintColor: inactiveColor,
        tabBarStyle: {
          backgroundColor,
          borderTopWidth: 1,
          borderTopColor: borderColor,
          height: Platform.OS === "ios" ? 54 + insets.bottom : 60,
          paddingTop: 6,
          paddingBottom: Platform.OS === "ios" ? insets.bottom : 8,
          elevation: 0,
          shadowOpacity: 0,
          overflow: "hidden",
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "600",
          marginTop: 2,
        },
        tabBarItemStyle: {
          justifyContent: "center",
          alignItems: "center",
        },
        tabBarButton: (props) => <AnimatedTabBarButton {...props} />,
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: "Home",
          tabBarIcon: ({ color }) => (
            <MaterialIcons
              name="home"
              size={24}
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="timetable"
        options={{
          title: "Timetable",
          tabBarIcon: ({ color }) => (
            <MaterialIcons
              name="calendar-month"
              size={22}
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="attendance"
        options={{
          title: "Attendance",
          tabBarIcon: ({ color }) => (
            <MaterialIcons
              name="fact-check"
              size={22}
              color={color}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="academics"
        options={{
          title: "Academics",
          tabBarIcon: ({ color }) => (
            <MaterialIcons
              name="school"
              size={24}
              color={color}
            />
          ),
        }}
      />
      {/* Hidden helper routes */}
      <Tabs.Screen
        name="assignments"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          href: null,
        }}
      />
    </Tabs>
  );
}
