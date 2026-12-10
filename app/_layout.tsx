import { useEffect, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Platform } from "react-native";
import { Stack, useNavigationContainerRef, type ErrorBoundaryProps } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import * as SplashScreen from "expo-splash-screen";
import * as Sentry from "@sentry/react-native";
import { useFonts } from "expo-font";
import { Anton_400Regular } from "@expo-google-fonts/anton/400Regular";
import { FiraSansCondensed_400Regular } from "@expo-google-fonts/fira-sans-condensed/400Regular";
import { FiraSansCondensed_500Medium } from "@expo-google-fonts/fira-sans-condensed/500Medium";
import { FiraSansCondensed_600SemiBold } from "@expo-google-fonts/fira-sans-condensed/600SemiBold";
import { FiraSansCondensed_700Bold } from "@expo-google-fonts/fira-sans-condensed/700Bold";
import NetInfo from "@react-native-community/netinfo";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { DrawerProvider, useDrawer } from "@/context/DrawerContext";
import { ModalBackdropProvider } from "@/context/ModalBackdropContext";
import { usePlacesStore } from "@/stores/placesStore";
import AnimatedSplash from "@/components/AnimatedSplash";
import AppDrawer from "@/components/AppDrawer";
import GlobalAudioPlayer from "@/components/GlobalAudioPlayer";
import MiniPlayer from "@/components/MiniPlayer";
import DataErrorScreen from "@/components/DataErrorScreen";
import { initializePurchases } from "@/lib/revenuecat";

// Tracing für die Navigation (expo-router nutzt React Navigation darunter).
// Wird unten via registerNavigationContainer mit dem Router verbunden.
const navigationIntegration = Sentry.reactNavigationIntegration({
  enableTimeToInitialDisplay: true,
});

Sentry.init({
  dsn: "https://56408b4e34df2ce6230499434808286c@o4511537387339776.ingest.de.sentry.io/4511537588338768",

  // Nichts aus dem Dev-Client melden.
  //
  // Vorher landeten eigene Testläufe neben echten Nutzerfehlern in derselben
  // Liste: beim Durchsehen am 2026-11-25 waren zwei von vier offenen Issues
  // gar keine Nutzerfehler, sondern Ereignisse vom Entwicklungsgerät —
  // darunter ein Absturz, der nur den Dev-Launcher betrifft und in einem
  // Release-Build nicht vorkommen kann.
  //
  // `__DEV__` statt `process.env.NODE_ENV`: NODE_ENV existiert in React Native
  // zur Laufzeit nicht. `__DEV__` ist das Gegenstück, das Metro beim Bündeln
  // fest einsetzt — true im Dev-Client, false in jedem kompilierten Build.
  // Auch EAS-Profile taugen hier nicht als Unterscheidung: `production-apk`
  // wird ebenfalls intern verteilt.
  enabled: !__DEV__,

  // Explizit gesetzt, damit in Sentry nach Umgebung gefiltert werden kann.
  // Bleibt bei `development` nur deshalb erhalten, weil `enabled: false`
  // ohnehin nichts sendet — so steht beides nicht im Widerspruch.
  environment: __DEV__ ? "development" : "production",

  // Keine PII an Sentry senden (keine IP, kein user.id/email, keine Cookies).
  // Erforderlich für die Datenschutz-Deklarationen im App Store und Google Play.
  sendDefaultPii: false,

  // Keine Konsolen-Logs an Sentry (können versehentlich PII enthalten).
  enableLogs: false,

  // Performance Monitoring: 20 % der Transaktionen sampeln (in Produktion sinnvoll).
  tracesSampleRate: 0.2,

  integrations: [navigationIntegration],
});

SplashScreen.preventAutoHideAsync();
initializePurchases();

export const unstable_settings = {
  // Gwarantuje, że grupa (tabs) jest zawsze pierwszym ekranem na głównym stosie,
  // nawet gdy aplikacja otwiera się bezpośrednio z deep linku (np. /place/123).
  anchor: "(tabs)",
};

// Wspólne opcje dla ekranów kartowych z szuflady (iOS full-screen swipe back).
const CARD_SCREEN_OPTIONS = {
  presentation: "card" as const,
  animation: "slide_from_right" as const,
  fullScreenGestureEnabled: true,
};

// Wspólne opcje dla pełnoekranowych modali (player, purchase-success).
const MODAL_SCREEN_OPTIONS = {
  presentation: "modal" as const,
  animation: Platform.OS === "android" ? ("slide_from_bottom" as const) : ("default" as const),
  gestureEnabled: true,
  gestureDirection: "vertical" as const,
};

// Elegancki arkusz modalny:
// - iOS: natywny UIModalPresentationPageSheet (tło cofa się i skaluje w głąb,
//   karta wysuwa się od dołu ze 100% natywną koordynacją scrolla).
// - Android: transparentModal + ModalSheetFrame (płynne cofanie tła w (tabs),
//   unosząca się karta z marginesami wokół, zero konfliktów ze scrollem).
const SHEET_SCREEN_OPTIONS =
  Platform.OS === "ios"
    ? {
        presentation: "modal" as const,
        animation: "default" as const,
        gestureEnabled: true,
        contentStyle: { backgroundColor: "#f8f8ff" },
      }
    : {
        presentation: "transparentModal" as const,
        animation: "none" as const,
        gestureEnabled: false,
        contentStyle: { backgroundColor: "transparent" },
      };

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => {
    Sentry.captureException(error, { tags: { boundary: "expo-router-root" } });
  }, [error]);

  return (
    <SafeAreaView style={errorStyles.container}>
      <View style={errorStyles.card}>
        <Text style={errorStyles.eyebrow}>FEHLER</Text>
        <Text style={errorStyles.title}>ETWAS IST SCHIEFGELAUFEN</Text>
        <Text style={errorStyles.subtitle}>
          Ein unerwarteter Fehler ist aufgetreten. Bitte versuche es erneut.
        </Text>
        <TouchableOpacity style={errorStyles.btn} onPress={() => void retry()} activeOpacity={0.85}>
          <Text style={errorStyles.btnText}>ERNEUT VERSUCHEN</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const errorStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8f8ff",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  card: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: "#ffffff",
    borderWidth: 2,
    borderColor: "#18222f",
    padding: 24,
    alignItems: "center",
    gap: 10,
    shadowColor: "#18222f",
    shadowOffset: { width: 4, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 4,
  },
  eyebrow: {
    fontFamily: "FiraSansCondensed_700Bold",
    fontSize: 12,
    color: "#fc6c14",
    letterSpacing: 1.8,
  },
  title: {
    fontFamily: "Anton_400Regular",
    fontSize: 26,
    color: "#18222f",
    letterSpacing: 0.6,
    textAlign: "center",
  },
  subtitle: {
    fontFamily: "FiraSansCondensed_400Regular",
    fontSize: 16,
    lineHeight: 22,
    color: "#4a5568",
    textAlign: "center",
    marginBottom: 8,
  },
  btn: {
    width: "100%",
    backgroundColor: "#fc6c14",
    borderWidth: 2,
    borderColor: "#18222f",
    paddingVertical: 12,
    paddingHorizontal: 20,
    alignItems: "center",
  },
  btnText: {
    fontFamily: "FiraSansCondensed_700Bold",
    fontSize: 16,
    color: "#ffffff",
    letterSpacing: 0.6,
  },
});

function RootLayoutNav() {
  const { isLoading, isPro } = useAuth();
  const { isOpen, closeDrawer } = useDrawer();
  const { status, fetchAll, places } = usePlacesStore();
  const [showAnimatedSplash, setShowAnimatedSplash] = useState(true);

  // Daten erst laden, wenn der Auth-Status (inkl. isPro) feststeht — sonst
  // würde der Offline-Cache-Fallback bei Premium-Nutzern fälschlich
  // übersprungen, weil isPro anfangs noch false ist.
  useEffect(() => {
    if (isLoading) return;
    fetchAll(isPro);
  }, [isLoading, isPro, fetchAll]);

  // Auto-Retry: wenn der Nutzer im "error"-Zustand hängt (initialer Fetch
  // ohne Netz fehlgeschlagen) und die Verbindung zurückkommt, laden wir
  // die Daten automatisch nach — ohne dass er die App neu starten muss.
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      if (isLoading) return;
      // Nur bei Übergang offline → online mit nutzbarer Verbindung.
      if (state.isConnected && state.isInternetReachable !== false) {
        const currentStatus = usePlacesStore.getState().status;
        if (currentStatus === "error" || currentStatus === "idle") {
          fetchAll(isPro);
        }
      }
    });
    return unsubscribe;
  }, [isLoading, isPro, fetchAll]);

  const dataReady = status === "success" || status === "error";

  useEffect(() => {
    if (dataReady && !isLoading) {
      SplashScreen.hideAsync();
    }
  }, [dataReady, isLoading]);

  // Vollflächiger Fehler-Screen: wenn der initiale Fetch fehlgeschlagen
  // ist UND wir keine Daten haben (weder online noch aus dem Offline-Cache),
  // zeigen wir statt einer leeren Karte einen erklärenden Bildschirm mit
  // Retry-Button. Sobald ein Retry Erfolg hat, wechselt der Store auf
  // "success" und places.length > 0 → Tabs erscheinen wieder.
  if (status === "error" && places.length === 0) {
    return <DataErrorScreen />;
  }

  return (
    <GlobalAudioPlayer>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: "#f8f8ff" },
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="(drawer)/hilfe" options={CARD_SCREEN_OPTIONS} />
        <Stack.Screen name="(drawer)/datenschutz" options={CARD_SCREEN_OPTIONS} />
        <Stack.Screen name="(drawer)/agb" options={CARD_SCREEN_OPTIONS} />
        <Stack.Screen name="(drawer)/impressum" options={CARD_SCREEN_OPTIONS} />
        <Stack.Screen name="place/[id]" options={SHEET_SCREEN_OPTIONS} />
        <Stack.Screen name="custom-paywall" options={SHEET_SCREEN_OPTIONS} />
        <Stack.Screen name="auth-modal" options={SHEET_SCREEN_OPTIONS} />
        <Stack.Screen
          name="purchase-success"
          options={{
            ...MODAL_SCREEN_OPTIONS,
            gestureEnabled: false,
          }}
        />
        <Stack.Screen
          name="player"
          options={{
            ...MODAL_SCREEN_OPTIONS,
            contentStyle: { backgroundColor: "#18222F" },
            // Wyłączamy natywne zamykanie modala gestem pionowym na całym ekranie,
            // aby użytkownik mógł swobodnie przewijać zawartość odtwarzacza i playlistę
            // w górę i w dół. Do minimalizowania i zamykania służą duże przyciski w nagłówku.
            gestureEnabled: false,
          }}
        />
      </Stack>

      {/* Persistent mini-player nad wszystkim — widoczny gdy playlista aktywna.
          Wewnątrz GlobalAudioPlayer żeby miał dostęp do shared'ego playera
          przez PlayerContext (dla przyszłych ficzerów; obecnie używa tylko store). */}
      <MiniPlayer />

      <AppDrawer visible={isOpen} onClose={closeDrawer} />

      {showAnimatedSplash && dataReady && !isLoading && (
        <AnimatedSplash onFinished={() => setShowAnimatedSplash(false)} />
      )}
    </GlobalAudioPlayer>
  );
}

function RootLayout() {
  // Navigation-Container an Sentry binden, damit Routenwechsel als
  // Transaktionen erfasst werden (Performance-Tracing für expo-router).
  const navigationRef = useNavigationContainerRef();
  useEffect(() => {
    if (navigationRef) {
      navigationIntegration.registerNavigationContainer(navigationRef);
    }
  }, [navigationRef]);

  const [fontsLoaded, fontError] = useFonts({
    Anton_400Regular,
    FiraSansCondensed_400Regular,
    FiraSansCondensed_500Medium,
    FiraSansCondensed_600SemiBold,
    FiraSansCondensed_700Bold,
  });

  useEffect(() => {
    if (fontError) {
      Sentry.captureException(fontError, { tags: { feature: "fonts-init" } });
    }
  }, [fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  // GestureHandlerRootView ist Pflicht für react-native-gesture-handler
  // (z. B. ScrollView aus dieser Lib in SearchSection). expo-router fügt
  // ihn in SDK 55 NICHT mehr automatisch hinzu — daher hier explizit.
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        <AuthProvider>
          <DrawerProvider>
            <ModalBackdropProvider>
              <StatusBar style="dark" animated />
              <RootLayoutNav />
            </ModalBackdropProvider>
          </DrawerProvider>
        </AuthProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

export default Sentry.wrap(RootLayout);
