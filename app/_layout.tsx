import React, { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Stack, router, useSegments } from "expo-router";
import Constants from "expo-constants";
import { useShareIntent } from "expo-share-intent";
import { StoreProvider } from "@/lib/store";
import { AuthProvider, useAuth } from "@/lib/auth";
import { PreferencesProvider } from "@/lib/prefs";
import { registerForPush } from "@/lib/notifications";
import { savePushToken } from "@/lib/sync";
import { useTheme } from "@/lib/theme";

// expo-share-intent needs a native build; disable in Expo Go so the app still runs.
const isExpoGo = Constants.executionEnvironment === "storeClient";

function ShareIntentBridge() {
  const { hasShareIntent, shareIntent, resetShareIntent } = useShareIntent({
    debug: false,
    disabled: isExpoGo,
  });

  useEffect(() => {
    if (!hasShareIntent) return;
    const url = shareIntent.webUrl || shareIntent.text || "";
    if (url) {
      router.push({ pathname: "/add", params: { sharedUrl: url } });
    }
    resetShareIntent();
  }, [hasShareIntent, shareIntent, resetShareIntent]);

  return null;
}

/** Redirect to the sign-in screen when Supabase is on and the user is signed out. */
function AuthGate() {
  const { configured, userId, initializing } = useAuth();
  const segments = useSegments();

  useEffect(() => {
    if (!configured || initializing) return;
    const inAuthGroup = segments[0] === "(auth)";
    const isPublic = segments[0] === "share"; // public read-only gifting links
    if (!userId && !inAuthGroup && !isPublic) {
      router.replace("/(auth)/sign-in");
    } else if (userId && inAuthGroup) {
      router.replace("/(tabs)");
    }
  }, [configured, userId, initializing, segments]);

  // Register for push + persist the token against the signed-in profile.
  useEffect(() => {
    registerForPush().then((token) => {
      if (token && configured && userId) savePushToken(userId, token).catch(() => {});
    });
  }, [configured, userId]);

  return null;
}

export default function RootLayout() {
  const t = useTheme();

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <PreferencesProvider>
            <StoreProvider>
              <ShareIntentBridge />
              <AuthGate />
              <StatusBar style="auto" />
              <Stack
                screenOptions={{
                  headerStyle: { backgroundColor: t.bg },
                  headerTintColor: t.text,
                  headerShadowVisible: false,
                  contentStyle: { backgroundColor: t.bg },
                }}
              >
                <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                <Stack.Screen name="(auth)/sign-in" options={{ headerShown: false }} />
                <Stack.Screen
                  name="add"
                  options={{ presentation: "modal", title: "Add to wishlist" }}
                />
                <Stack.Screen name="list/[id]" options={{ title: "" }} />
                <Stack.Screen name="item/[id]" options={{ title: "" }} />
                <Stack.Screen name="share/[slug]" options={{ title: "Shared list" }} />
              </Stack>
            </StoreProvider>
          </PreferencesProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
