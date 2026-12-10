import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Platform } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import AccountBenefitsCard from "@/components/AccountBenefitsCard";

export default function PurchaseSuccessScreen() {
  const router = useRouter();

  const handleCreateAccount = () => {
    // `register=1` öffnet im Profil-Tab direkt das Registrierungsformular —
    // ohne den Umweg über die Konto-Zwischenseite und den Welcome-View, der
    // ausgerechnet hier FAIRFÜHRER+ bewerben würde.
    // Nach erfolgreicher Anmeldung mergt RevenueCat den anonymen Kauf
    // automatisch mit der neuen Supabase-user.id (Purchases.logIn).
    router.dismissTo({ pathname: "/(tabs)/profil", params: { register: "1" } });
  };

  const handleLater = () => {
    router.dismissTo("/(tabs)");
  };

  return (
    <SafeAreaView style={s.container} edges={["top", "bottom"]}>
      <StatusBar style={Platform.OS === "ios" ? "light" : "auto"} />
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <View style={s.header}>
          <Text style={s.emoji}>🎉</Text>
          <Text style={s.title}>FAIRFÜHRER+ ist aktiv!</Text>
          <Text style={s.subtitle}>Vielen Dank für deine Unterstützung.</Text>
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>Dein Beitrag wirkt sofort</Text>
          <View style={s.featureRow}>
            <Text style={s.check}>✓</Text>
            <Text style={s.featureText}>FAIRFÜHRER+ Status ist auf diesem Gerät aktiviert</Text>
          </View>
          <View style={s.featureRow}>
            <Text style={s.check}>✓</Text>
            <Text style={s.featureText}>Du hältst den Fairführer frei und unabhängig</Text>
          </View>
        </View>

        {/* Direkt nach dem Kauf ist die wichtigste Information nicht mehr,
            dass ein Konto optional ist, sondern woran der Kauf ab dann
            hängt — deshalb die eigene, hervorgehobene Fußnote. */}
        <AccountBenefitsCard
          onCtaPress={handleCreateAccount}
          tone="brand"
          footnoteVariant="post_purchase"
        />

        <View style={s.ctaSection}>
          <TouchableOpacity style={s.secondaryBtn} onPress={handleLater} activeOpacity={0.7}>
            <Text style={s.secondaryBtnText}>Später anlegen</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8f8ff" },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingVertical: 32,
    gap: 20,
  },
  header: {
    alignItems: "center",
    gap: 10,
    paddingTop: 16,
  },
  emoji: {
    fontSize: 56,
  },
  title: {
    fontFamily: "Anton_400Regular",
    fontSize: 32,
    color: "#18222f",
    letterSpacing: 1,
    textAlign: "center",
  },
  subtitle: {
    fontFamily: "FiraSansCondensed_400Regular",
    fontSize: 15,
    color: "#4a5568",
    textAlign: "center",
  },
  section: {
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: "#18222f",
    borderRadius: 8,
    padding: 18,
    gap: 10,
  },
  sectionTitle: {
    fontFamily: "FiraSansCondensed_700Bold",
    fontSize: 12,
    color: "#fc6c14",
    letterSpacing: 1.5,
    textTransform: "uppercase",
    marginBottom: 4,
  },
  featureRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  check: {
    fontSize: 15,
    color: "#2D6A4F",
    fontFamily: "FiraSansCondensed_700Bold",
    lineHeight: 22,
    width: 18,
  },
  iconAdd: {
    fontSize: 18,
    color: "#fc6c14",
    fontFamily: "FiraSansCondensed_700Bold",
    lineHeight: 22,
    width: 18,
  },
  featureText: {
    flex: 1,
    fontSize: 15,
    fontFamily: "FiraSansCondensed_400Regular",
    color: "#18222f",
    lineHeight: 22,
  },
  hint: {
    fontSize: 12,
    fontFamily: "FiraSansCondensed_400Regular",
    color: "#4a5568",
    lineHeight: 17,
    marginTop: 6,
    fontStyle: "italic",
  },
  ctaSection: {
    gap: 10,
    marginTop: 4,
  },
  primaryBtn: {
    backgroundColor: "#18222f",
    paddingVertical: 15,
    borderRadius: 8,
    alignItems: "center",
  },
  primaryBtnText: {
    color: "#fc6c14",
    fontSize: 18,
    fontFamily: "FiraSansCondensed_700Bold",
    letterSpacing: 0.5,
  },
  secondaryBtn: {
    paddingVertical: 13,
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: "#18222f",
    borderRadius: 8,
    backgroundColor: "#ffffff",
  },
  secondaryBtnText: {
    color: "#18222f",
    fontSize: 15,
    fontFamily: "FiraSansCondensed_700Bold",
  },
});
