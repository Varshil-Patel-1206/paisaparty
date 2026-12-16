import React, { useEffect } from "react";
import { AppState, Platform } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { Ionicons } from "@expo/vector-icons";
import { NavigationBar } from "expo-navigation-bar";
import { Stack, useRouter, useSegments } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "../src/providers/auth-provider";
import { colors } from "../src/theme";

function applyImmersiveAndroidNav() {
  if (Platform.OS !== "android") return;
  try {
    NavigationBar.setStyle("light");
    NavigationBar.setHidden(true);
  } catch {
    // Ignore on unsupported Android builds
  }
}

function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, profile, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;

    const segs = segments as string[];
    const first = segs[0];
    const inAuthGroup = first === "(auth)";
    const currentLeaf = segs[1];

    if (!user) {
      if (!inAuthGroup || currentLeaf !== "login") {
        router.replace("/(auth)/login");
      }
      return;
    }

    if (!profile) {
      if (!inAuthGroup || currentLeaf !== "onboarding") {
        router.replace("/(auth)/onboarding");
      }
      return;
    }

    if (inAuthGroup || !first) {
      router.replace("/(tabs)/dashboard");
    }
  }, [loading, user, profile, segments, router]);

  return <>{children}</>;
}

export default function RootLayout() {
  useFonts(Ionicons.font);

  useEffect(() => {
    applyImmersiveAndroidNav();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        applyImmersiveAndroidNav();
      }
    });
    return () => sub.remove();
  }, []);

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="light" />
        {Platform.OS === "android" ? (
          <NavigationBar hidden style="light" />
        ) : null}
        <AuthGate>
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.bg },
            }}
          />
        </AuthGate>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
