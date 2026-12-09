import { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter, useScrollToTop } from "expo-router";
import Svg, { Path } from "react-native-svg";
import {
  KeyboardAwareScrollView,
  type KeyboardAwareScrollViewRef,
} from "react-native-keyboard-controller";
import { useAuth } from "@/context/AuthContext";
import MenuButton from "@/components/MenuButton";
import AuthScreen from "@/components/auth/AuthScreen";
import PremiumWithoutAccountScreen from "@/components/auth/PremiumWithoutAccountScreen";
import ProfilSection from "@/components/profil/ProfilSection";
import EinstellungenSection from "@/components/profil/EinstellungenSection";
import PremiumSection from "@/components/profil/PremiumSection";
import RedaktionSection from "@/components/profil/RedaktionSection";
import OfflineKartenSection from "@/components/profil/OfflineKartenSection";

type AccountSection = "profil" | "einstellungen" | "offline-karten" | "premium" | "redaktion";

function SparklesIcon({ size = 13, color = "#ffffff" }: { size?: number; color?: string }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
      <Path d="M20 3v4" />
      <Path d="M22 5h-4" />
      <Path d="M4 17v2" />
      <Path d="M5 18H3" />
    </Svg>
  );
}

function AccountScreen() {
  const { user, profile, isPro, signOut, deleteAccount, refreshProfile, refreshPro } = useAuth();
  const insets = useSafeAreaInsets();
  const [activeSection, setActiveSection] = useState<AccountSection>("profil");
  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null);
  useScrollToTop(scrollRef);

  return (
    <View style={[s.container, { paddingTop: insets.top }]}>
      {/* Header — Markenname + einheitlicher Plan-Badge (analog Web-App). */}
      <View style={s.accountHeader}>
        <View style={s.accountHeaderInfo}>
          <Text style={s.brandTitle}>FAIRFÜHRER</Text>
          <View style={[s.planBadge, isPro && s.planBadgePro]}>
            {isPro && <SparklesIcon size={13} color="#ffffff" />}
            <Text style={s.planBadgeText}>{isPro ? "Fairführer+ (Pro)" : "Basis-Konto"}</Text>
          </View>
        </View>
        <MenuButton />
      </View>

      {/* Nav */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={s.navScroll}
        contentContainerStyle={s.navContent}
      >
        {(
          ["profil", "einstellungen", "offline-karten", "redaktion", "premium"] as AccountSection[]
        ).map((sec) => (
          <TouchableOpacity
            key={sec}
            style={[s.navItem, activeSection === sec && s.navItemActive]}
            onPress={() => setActiveSection(sec)}
          >
            <Text style={[s.navItemText, activeSection === sec && s.navItemTextActive]}>
              {sec === "profil"
                ? "Profil"
                : sec === "einstellungen"
                  ? "Einstellungen"
                  : sec === "offline-karten"
                    ? "Offline-Karten"
                    : sec === "premium"
                      ? "Premium"
                      : "Redaktion"}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Content */}
      <KeyboardAwareScrollView
        ref={scrollRef}
        bottomOffset={24}
        style={{ flex: 1 }}
        contentContainerStyle={s.sectionContent}
        keyboardShouldPersistTaps="handled"
      >
        {activeSection === "profil" && (
          <ProfilSection user={user} profile={profile} signOut={signOut} />
        )}
        {activeSection === "einstellungen" && (
          <EinstellungenSection
            user={user}
            profile={profile}
            signOut={signOut}
            deleteAccount={deleteAccount}
            refreshProfile={refreshProfile}
          />
        )}
        {activeSection === "offline-karten" && <OfflineKartenSection isPro={isPro} />}
        {activeSection === "premium" && (
          <PremiumSection isPro={isPro} refreshPro={refreshPro} profile={profile} />
        )}
        {activeSection === "redaktion" && <RedaktionSection user={user} />}
      </KeyboardAwareScrollView>
    </View>
  );
}

export default function ProfilScreen() {
  const { user, isPro, isLoading } = useAuth();
  const insets = useSafeAreaInsets();
  // `?register=1` — gesetzt von Screens, deren CTA schon "Konto anlegen"
  // heißt (purchase-success). Der Nutzer landet dann sofort im Formular
  // statt auf einer weiteren Zwischenseite mit demselben Button.
  const { register } = useLocalSearchParams<{ register?: string }>();
  const router = useRouter();
  // Der Wunsch "direkt zur Registrierung" gilt genau EINMAL. Ihn nur über den
  // Param zu steuern hat nicht gereicht: `setParams({ register: undefined })`
  // räumt ihn am Tab nicht zuverlässig ab, er klebte dort weiter — und nach
  // dem Abmelden landete der Nutzer wieder im Registrierungsformular statt
  // im Welcome-View, das der Profil-Tab dann zeigen soll.
  const wantsRegister = register === "1";

  useEffect(() => {
    // Erst wenn der Auth-Status steht — solange geladen wird, ist noch kein
    // Kind gerendert, das den Startzustand übernehmen könnte.
    if (isLoading) return;
    if (register === "1") {
      // Die Kind-Komponenten haben den Startzustand in diesem Render bereits
      // übernommen; ab jetzt darf der Param nichts mehr auslösen. Wir
      // überschreiben ihn mit einem leeren String — anders als `undefined`
      // wird dieser am Tab zuverlässig übernommen, sodass der Nutzer nach dem
      // Abmelden im Welcome-View landet und ein späterer Kauf `?register=1`
      // erneut setzen kann.
      router.setParams({ register: "" });
    }
  }, [isLoading, register, router]);

  if (isLoading) {
    return (
      <View style={[s.container, { paddingTop: insets.top }]}>
        <View style={s.centerContent}>
          <ActivityIndicator color="#fc6c14" />
        </View>
      </View>
    );
  }

  // Zalogowany → pełny AccountScreen (z premium sekcjami)
  if (user) return <AccountScreen />;
  // Bez konta ale z premium (kupił anonimowo) → dedykowany ekran z zachętą
  // do założenia konta dla Offline-Karten i Ort-Vorschläge
  if (isPro) return <PremiumWithoutAccountScreen startWithRegister={wantsRegister} />;
  // Bez konta i bez premium → standardowy welcome/login
  return <AuthScreen initialView={wantsRegister ? "register" : "welcome"} />;
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8f8ff" },
  centerContent: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  accountHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 18,
    gap: 16,
    backgroundColor: "#ffffff",
    borderBottomWidth: 2,
    borderBottomColor: "#18222f",
  },
  accountHeaderInfo: { flex: 1, gap: 6 },
  brandTitle: {
    fontFamily: "Anton_400Regular",
    fontSize: 26,
    color: "#fc6c14",
    letterSpacing: 2.2,
    lineHeight: 30,
  },
  planBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    alignSelf: "flex-start",
    borderWidth: 1.5,
    borderColor: "#18222f",
    backgroundColor: "#18222f",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 4,
  },
  planBadgePro: {
    backgroundColor: "#fc6c14",
    borderColor: "#18222f",
  },
  planBadgeText: {
    color: "#ffffff",
    fontFamily: "FiraSansCondensed_700Bold",
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 0.7,
  },
  navScroll: {
    backgroundColor: "#ffffff",
    borderBottomWidth: 2,
    borderBottomColor: "#18222f",
    flexGrow: 0,
  },
  navContent: {
    paddingHorizontal: 16,
    gap: 8,
    flexDirection: "row",
    paddingVertical: 10,
  },
  navItem: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: "#18222f",
    backgroundColor: "#f8f8ff",
  },
  navItemActive: {
    backgroundColor: "#18222f",
    borderColor: "#18222f",
  },
  navItemText: {
    fontSize: 14,
    fontFamily: "FiraSansCondensed_600SemiBold",
    color: "#18222f",
  },
  navItemTextActive: { color: "#ffffff" },
  sectionContent: { paddingHorizontal: 20, paddingVertical: 24, gap: 16 },
});
