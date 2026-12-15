import React, { useEffect } from "react";
import { StatusBar } from "expo-status-bar";
import { Stack, useRouter, useSegments } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider, useAuth } from "../src/providers/auth-provider";
import { colors } from "../src/theme";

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
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="light" />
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
