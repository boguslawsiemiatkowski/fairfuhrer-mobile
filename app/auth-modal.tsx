import { useEffect, useRef } from "react";
import { View, StyleSheet } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useRouter } from "expo-router";
import { useAuth } from "@/context/AuthContext";
import AuthScreen from "@/components/auth/AuthScreen";
import { ModalSheetFrame } from "@/components/ModalSheetFrame";

// Modal-Route — wird vom Paywall geöffnet, wenn der Nutzer kein Konto hat.
// Liegt VOR dem Paywall im Stack: nach erfolgreicher Anmeldung schließt sich
// das Modal automatisch (router.back), der Paywall darunter behält seinen
// State (gewähltes Paket) und kann den Kauf direkt fortsetzen.
//
// Wir starten den AuthScreen sofort im Login-View — Welcome mit den
// PlanCompareCards würde wie ein zweiter Paywall wirken und den Nutzer
// verwirren.
export default function AuthModal() {
  const router = useRouter();
  const { session } = useAuth();
  const sheetCloseRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (session) {
      if (sheetCloseRef.current) {
        sheetCloseRef.current();
      } else {
        router.back();
      }
    }
  }, [session, router]);

  return (
    <ModalSheetFrame onDismiss={() => router.back()} grabberTone="dark" closeRef={sheetCloseRef}>
      <View style={styles.container}>
        <StatusBar style="light" />
        <AuthScreen
          initialView="login"
          isModal
          onBack={() => (sheetCloseRef.current ? sheetCloseRef.current() : router.back())}
        />
      </View>
    </ModalSheetFrame>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8f8ff", paddingTop: 14 },
});
