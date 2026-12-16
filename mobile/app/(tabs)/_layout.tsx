import React from "react";
import { View } from "react-native";
import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radius } from "../../src/theme";

function TabIcon({
  focused,
  activeName,
  inactiveName,
  color,
}: {
  focused: boolean;
  activeName: keyof typeof Ionicons.glyphMap;
  inactiveName: keyof typeof Ionicons.glyphMap;
  color: string;
}) {
  return (
    <View
      style={{
        width: 50,
        height: 30,
        borderRadius: radius.pill,
        backgroundColor: focused ? "rgba(134, 239, 172, 0.16)" : "transparent",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Ionicons
        name={focused ? activeName : inactiveName}
        size={22}
        color={color}
      />
    </View>
  );
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 12);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          backgroundColor: "#0B110B",
          borderTopWidth: 1,
          borderTopColor: "#1B281B",
          height: 64 + bottomPad,
          paddingTop: 8,
          paddingBottom: bottomPad,
          paddingHorizontal: 10,
          elevation: 0,
        },
        tabBarIconStyle: {
          width: 52,
          height: 32,
          marginBottom: 2,
        },
        tabBarItemStyle: {
          paddingVertical: 2,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "700",
          letterSpacing: 0.2,
          marginTop: 2,
        },
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: "Home",
          tabBarIcon: ({ focused, color }) => (
            <TabIcon
              focused={focused}
              activeName="home"
              inactiveName="home-outline"
              color={typeof color === "string" ? color : colors.textSecondary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="transactions"
        options={{
          title: "Ledger",
          tabBarIcon: ({ focused, color }) => (
            <TabIcon
              focused={focused}
              activeName="receipt"
              inactiveName="receipt-outline"
              color={typeof color === "string" ? color : colors.textSecondary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="parties"
        options={{
          title: "Parties",
          tabBarIcon: ({ focused, color }) => (
            <TabIcon
              focused={focused}
              activeName="people"
              inactiveName="people-outline"
              color={typeof color === "string" ? color : colors.textSecondary}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "Settings",
          tabBarIcon: ({ focused, color }) => (
            <TabIcon
              focused={focused}
              activeName="settings"
              inactiveName="settings-outline"
              color={typeof color === "string" ? color : colors.textSecondary}
            />
          ),
        }}
      />
    </Tabs>
  );
}
