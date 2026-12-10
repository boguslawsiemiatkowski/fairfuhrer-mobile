import { type ComponentRef, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  Alert,
} from "react-native";
import { Image } from "expo-image";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { restoreAndCheckPro } from "@/lib/revenuecat";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import Animated from "react-native-reanimated";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/context/AuthContext";
import { AuthWeakPasswordError } from "@supabase/supabase-js";
import MenuButton from "@/components/MenuButton";
import PlanCompareCard, { type Feature } from "@/components/PlanCompareCard";
import AccountBenefitsCard from "@/components/AccountBenefitsCard";
import { getAuthScreenContent, type AuthScreenContent } from "@/lib/directus";
import { openExternalUrl } from "@/lib/openExternalUrl";
import PasswordInput from "@/components/PasswordInput";

type AuthView = "welcome" | "login" | "register" | "forgot";

const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);
const INPUT_FOCUS_TRANSITION = {
  borderColor: { default: "#18222f", ":focus": "#fc6c14" },
  transitionProperty: "borderColor",
  transitionDuration: 180,
  transitionTimingFunction: "ease-out",
} as const;

// Fallback-Texte, falls Directus nichts liefert.
// Content-Fields: Miriam pflegt sie in Directus (Kollektion `auth_screen_content`).
// Fehler- & Validierungsmeldungen und Eingabefeld-Platzhalter bleiben hardcoded.
const DEFAULTS = {
  welcome_eyebrow: "DEIN FAIRFÜHRER-KONTO",
  welcome_headline: "ENTDECKE\nMEHR.\nBEWEGE\nMEHR.",
  welcome_subtitle:
    "Kostenlos registrieren – Audio-Guides hören, faire Orte entdecken und die Community mitgestalten.",
  welcome_btn_register: "Kostenlos registrieren",
  welcome_btn_login: "Ich habe schon ein Konto",
  welcome_btn_premium: "Jetzt FAIRFÜHRER+ holen",
  brand_title: "FAIRFÜHRER",
  headline_register: "Konto erstellen",
  headline_login: "Reisender",
  tab_login: "Anmelden",
  tab_register: "Registrieren",
  btn_register: "Konto erstellen",
  btn_login: "Anmelden",
  forgot_link: "Passwort vergessen?",
  partner_info: "Werde unser Partner.",
  partner_link: "Hier erfahren Sie mehr.",
  forgot_headline: "Passwort vergessen",
  forgot_hint:
    "Gib deine E-Mail-Adresse ein. Wir senden dir einen Link, mit dem du ein neues Passwort festlegen kannst.",
  forgot_success:
    "Wenn ein Konto mit dieser E-Mail-Adresse existiert, haben wir dir einen Link zum Zurücksetzen des Passworts gesendet. Bitte prüfe dein Postfach.",
  forgot_btn: "Link senden",
  back_to_login: "Zurück zum Login",
  reg_success_title: "Fast fertig!",
  reg_success_text: "Bitte prüfe deine E-Mails und bestätige deine Registrierung.",
  back_btn: "← Zurück",
  plans_free_title: "Kostenlos",
  // Die Zeilen zu „50 % / 100 % der Pins in Sehenswertes" sind entfallen:
  // alle Audiopins sind für jeden frei. Offline-Karten sind die
  // Gegenleistung für FAIRFÜHRER+. Texte kommen aus Directus, das hier
  // sind die Rückfalltexte — dort nachziehen.
  plans_free_features: [
    { text: "Audio-Guides zu allen Orten anhören" },
    { text: "Alle Audiopins, auch „Sehenswertes“" },
    { text: "Alle Kategorien entdecken (Gastronomie, Einkaufen, Engagement …)" },
    { text: "Karte & Ortsuche" },
    { text: "Offline-Karten", locked: true },
    { text: "Orte vorschlagen & Pins erstellen", locked: true },
  ] as Feature[],
  plans_premium_title: "FAIRFÜHRER+",
  plans_premium_features: [
    { text: "Alles aus der kostenlosen Version" },
    { text: "Offline-Karten für unterwegs" },
    { text: "Neue Orte vorschlagen & eigene Pins erstellen" },
    { text: "Pins werden von unseren Redakteuren geprüft" },
    { text: "Du hältst den Fairführer frei und unabhängig" },
  ] as Feature[],
  returning_headline: "Schon FAIRFÜHRER+ gekauft?",
  returning_text:
    "Dann kauf es nicht noch einmal. Mit Konto: melde dich an — dein Abo ist sofort wieder aktiv. Ohne Konto gekauft: stelle deinen Kauf auf diesem Gerät wieder her.",
  returning_btn_login: "Anmelden",
  returning_btn_restore: "Käufe wiederherstellen",
  password_hint:
    "Mindestens 8 Zeichen mit Groß- und Kleinbuchstaben, einer Zahl und einem Sonderzeichen (z. B. !, @, #). Wähle ein einzigartiges Passwort – wir empfehlen einen Passwort-Manager (z. B. Dashlane, 1Password) zum Erstellen sicherer Passwörter.",
  consent_prefix: "Ich habe die",
  consent_terms_link: "Nutzungsbedingungen",
  consent_middle: "und die",
  consent_privacy_link: "Datenschutzerklärung",
  consent_suffix: "gelesen und stimme ihnen zu.",
};

interface AuthScreenProps {
  /**
   * Startansicht. Default "welcome" (Hero + PlanCompareCards).
   * Aufrufer, die den Nutzer schon abgeholt haben, überspringen Welcome —
   * sonst wirkt es wie ein zweiter Verkaufstext: das auth-modal kommt vom
   * Paywall ("login"), der Post-Kauf-Flow will direkt zur Registrierung
   * ("register").
   */
  initialView?: AuthView;
  /**
   * Ersetzt das Verhalten des "← Zurück"-Buttons im Login-/Register-View.
   * Ohne Callback führt er in den Welcome-View — für Nutzer, die
   * FAIRFÜHRER+ bereits gekauft haben, wäre das falsch, weil Welcome
   * genau dieses Abo bewirbt.
   */
  onBack?: () => void;
  /**
   * True wenn der Screen innerhalb eines formSheet/Modals gerendert wird:
   * reduziert den oberen Padding (kein Notch-Inset im Sheet) und blendet
   * den Drawer-MenuButton aus.
   */
  isModal?: boolean;
}

export default function AuthScreen({
  initialView = "welcome",
  onBack,
  isModal = false,
}: AuthScreenProps = {}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [view, setView] = useState<AuthView>(initialView);
  const [prevInitialView, setPrevInitialView] = useState<AuthView>(initialView);
  if (initialView !== prevInitialView) {
    setPrevInitialView(initialView);
    if (initialView !== "welcome") {
      setView(initialView);
    }
  }
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [registerSuccess, setRegisterSuccess] = useState(false);
  const [pendingEmail, setPendingEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpFocused, setOtpFocused] = useState(false);
  const otpInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [forgotSuccess, setForgotSuccess] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [content, setContent] = useState<AuthScreenContent | null>(null);
  const [restoring, setRestoring] = useState(false);
  const { refreshPro } = useAuth();

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  useEffect(() => {
    let active = true;
    getAuthScreenContent().then((c) => {
      if (active) setContent(c);
    });
    return () => {
      active = false;
    };
  }, []);

  // Repeater-Felder (features) niemals mit || fallbacken — leeres Array ist
  // truthy, aber semantisch "Miriam hat absichtlich alles gelöscht". Wir
  // nutzen also nur den Fallback, wenn Directus komplett nichts liefert
  // (undefined/null) — nicht bei leeren Arrays.
  const t = {
    welcome_eyebrow: content?.welcome_eyebrow || DEFAULTS.welcome_eyebrow,
    welcome_headline: content?.welcome_headline || DEFAULTS.welcome_headline,
    welcome_subtitle: content?.welcome_subtitle || DEFAULTS.welcome_subtitle,
    welcome_btn_register: content?.welcome_btn_register || DEFAULTS.welcome_btn_register,
    welcome_btn_login: content?.welcome_btn_login || DEFAULTS.welcome_btn_login,
    welcome_btn_premium: content?.welcome_btn_premium || DEFAULTS.welcome_btn_premium,
    brand_title: content?.brand_title || DEFAULTS.brand_title,
    headline_register: content?.headline_register || DEFAULTS.headline_register,
    headline_login: content?.headline_login || DEFAULTS.headline_login,
    tab_login: content?.tab_login || DEFAULTS.tab_login,
    tab_register: content?.tab_register || DEFAULTS.tab_register,
    btn_register: content?.btn_register || DEFAULTS.btn_register,
    btn_login: content?.btn_login || DEFAULTS.btn_login,
    forgot_link: content?.forgot_link || DEFAULTS.forgot_link,
    partner_info: content?.partner_info || DEFAULTS.partner_info,
    partner_link: content?.partner_link || DEFAULTS.partner_link,
    forgot_headline: content?.forgot_headline || DEFAULTS.forgot_headline,
    forgot_hint: content?.forgot_hint || DEFAULTS.forgot_hint,
    forgot_success: content?.forgot_success || DEFAULTS.forgot_success,
    forgot_btn: content?.forgot_btn || DEFAULTS.forgot_btn,
    back_to_login: content?.back_to_login || DEFAULTS.back_to_login,
    reg_success_title: content?.reg_success_title || DEFAULTS.reg_success_title,
    reg_success_text: content?.reg_success_text || DEFAULTS.reg_success_text,
    back_btn: content?.back_btn || DEFAULTS.back_btn,
    plans_free_title: content?.plans_free_title || DEFAULTS.plans_free_title,
    plans_free_features: content?.plans_free_features ?? DEFAULTS.plans_free_features,
    plans_premium_title: content?.plans_premium_title || DEFAULTS.plans_premium_title,
    plans_premium_features: content?.plans_premium_features ?? DEFAULTS.plans_premium_features,
    returning_headline: content?.returning_headline || DEFAULTS.returning_headline,
    returning_text: content?.returning_text || DEFAULTS.returning_text,
    returning_btn_login: content?.returning_btn_login || DEFAULTS.returning_btn_login,
    returning_btn_restore: content?.returning_btn_restore || DEFAULTS.returning_btn_restore,
    password_hint: content?.password_hint || DEFAULTS.password_hint,
    consent_prefix: content?.consent_prefix || DEFAULTS.consent_prefix,
    consent_terms_link: content?.consent_terms_link || DEFAULTS.consent_terms_link,
    consent_middle: content?.consent_middle || DEFAULTS.consent_middle,
    consent_privacy_link: content?.consent_privacy_link || DEFAULTS.consent_privacy_link,
    consent_suffix: content?.consent_suffix || DEFAULTS.consent_suffix,
  };

  const reset = () => {
    setUsername("");
    setEmail("");
    setPassword("");
    setConfirmPassword("");
    setError(null);
    setRegisterSuccess(false);
    setPendingEmail("");
    setOtpCode("");
    setOtpError(null);
    setResendMessage(null);
    setResendCooldown(0);
    setForgotSuccess(false);
  };

  const switchView = (v: AuthView) => {
    reset();
    setView(v);
  };

  // Käufe wiederherstellen ohne Konto: hängt das Store-Abo an die aktuelle
  // (anonyme) App-User-ID. Für Nutzer, die ohne Konto gekauft haben oder die
  // App neu installiert haben — mit Konto ist Anmelden der richtige Weg.
  const handleRestore = async () => {
    setRestoring(true);
    try {
      const recovered = await restoreAndCheckPro();
      await refreshPro();
      // Bei Erfolg wechselt der Profil-Tab von selbst auf den Premium-Screen
      // (isPro ist dann true) — eine Erfolgsmeldung wäre nur ein Klick mehr.
      if (!recovered) {
        Alert.alert(
          "Keine Käufe gefunden",
          "Auf diesem Gerät ist kein Kauf hinterlegt. Wenn du beim Kauf ein Konto hattest, melde dich bitte mit diesem Konto an.",
        );
      }
    } catch {
      Alert.alert("Fehler", "Wiederherstellung fehlgeschlagen.");
    } finally {
      setRestoring(false);
    }
  };

  const handleLogin = async () => {
    setError(null);
    if (!email.trim() || !password) {
      setError("Bitte E-Mail und Passwort eingeben.");
      return;
    }
    setIsLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setIsLoading(false);
    if (error) {
      if (error.message.includes("Email not confirmed")) {
        setPendingEmail(email.trim());
        setOtpCode("");
        setOtpError(
          "Deine E-Mail-Adresse wurde noch nicht bestätigt. Gib den 6-stelligen Code aus deiner E-Mail ein oder fordere einen neuen an.",
        );
        setResendMessage(null);
        setRegisterSuccess(true);
        return;
      }
      setError("E-Mail oder Passwort ist falsch.");
    }
  };

  const handleForgotPassword = async () => {
    setError(null);
    if (!email.trim()) {
      setError("Bitte gib deine E-Mail-Adresse ein.");
      return;
    }
    setIsLoading(true);
    // Link führt zum Web-Reset-Flow – mobile öffnet ihn im Browser.
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${process.env.EXPO_PUBLIC_SITE_URL}/passwort-zuruecksetzen`,
    });
    setIsLoading(false);
    // Aus Sicherheitsgründen immer Erfolg anzeigen (keine Account-Enumeration).
    if (error) {
      setError("Anfrage fehlgeschlagen. Bitte erneut versuchen.");
    } else {
      setForgotSuccess(true);
    }
  };

  const handleRegister = async () => {
    setError(null);
    const trimmedUsername = username.trim();
    const trimmedEmail = email.trim();

    if (!trimmedUsername || !trimmedEmail || !password || !confirmPassword) {
      setError("Bitte alle Felder ausfüllen.");
      return;
    }
    if (trimmedUsername.length < 2) {
      setError("Der Benutzername muss mindestens 2 Zeichen lang sein.");
      return;
    }
    if (trimmedUsername.length > 60) {
      setError("Der Benutzername darf höchstens 60 Zeichen lang sein.");
      return;
    }
    if (!consentAccepted) {
      setError("Bitte stimme den Nutzungsbedingungen und der Datenschutzerklärung zu.");
      return;
    }
    if (password.length < 8) {
      setError("Passwort muss mindestens 8 Zeichen lang sein.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwörter stimmen nicht überein.");
      return;
    }
    setIsLoading(true);
    const { data, error } = await supabase.auth.signUp({
      email: trimmedEmail,
      password,
      options: {
        data: { role: "consumer", username: trimmedUsername },
        // Fallback-Link für Web-Bestätigung; primärer Mobile-Flow nutzt den 6-stelligen OTP-Code.
        emailRedirectTo: `${process.env.EXPO_PUBLIC_SITE_URL}/callback`,
      },
    });
    setIsLoading(false);
    if (error) {
      if (error instanceof AuthWeakPasswordError) {
        setError(
          "Dieses Passwort ist zu schwach oder bereits bekannt. Bitte wähle ein einzigartiges Passwort – am besten mit einem Passwort-Manager wie Bitwarden oder 1Password.",
        );
      } else if (error.message.includes("already registered")) {
        setError("Diese E-Mail-Adresse ist bereits registriert.");
      } else {
        setError("Registrierung fehlgeschlagen. Bitte erneut versuchen.");
      }
      return;
    }

    if (!data.user?.identities || data.user.identities.length === 0) {
      setError("Diese E-Mail-Adresse ist bereits registriert.");
      return;
    }

    setPendingEmail(trimmedEmail);
    setOtpCode("");
    setOtpError(null);
    setResendMessage(null);
    setResendCooldown(60);
    setRegisterSuccess(true);
  };

  const handleVerifyOtp = async () => {
    setOtpError(null);
    setResendMessage(null);
    const cleanCode = otpCode.replace(/\D/g, "");
    if (cleanCode.length !== 6) {
      setOtpError("Bitte gib den vollständigen 6-stelligen Code ein.");
      return;
    }
    setOtpLoading(true);
    const { error } = await supabase.auth.verifyOtp({
      email: pendingEmail,
      token: cleanCode,
      type: "signup",
    });
    setOtpLoading(false);
    if (error) {
      setOtpError(
        "Der Code ist ungültig oder abgelaufen. Bitte prüfe deine E-Mail oder fordere einen neuen Code an.",
      );
    }
    // Bei Erfolg feuert AuthContext.onAuthStateChange("SIGNED_IN") und
    // wechselt automatisch in den eingeloggten Zustand.
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || !pendingEmail) return;
    setOtpError(null);
    setResendMessage(null);
    setOtpLoading(true);
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: pendingEmail,
      options: {
        emailRedirectTo: `${process.env.EXPO_PUBLIC_SITE_URL}/callback`,
      },
    });
    setOtpLoading(false);
    if (error) {
      setOtpError(
        "Code konnte nicht erneut gesendet werden. Bitte warte einen Moment und versuche es erneut.",
      );
      return;
    }
    setResendCooldown(60);
    setResendMessage("Ein neuer Code wurde gesendet. Bitte prüfe auch deinen Spam-Ordner.");
  };

  if (registerSuccess) {
    return (
      <View style={[s.container, { paddingTop: insets.top }]}>
        <View style={s.headerPlaceholder}>
          <TouchableOpacity onPress={() => switchView("login")} style={s.headerSpacer} hitSlop={8}>
            <Text style={s.backBtnText}>{t.back_btn}</Text>
          </TouchableOpacity>
          <View style={s.headerMenuSlot}>
            <MenuButton />
          </View>
        </View>

        <KeyboardAwareScrollView
          bottomOffset={24}
          contentContainerStyle={s.formContent}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={s.formTitle}>{t.brand_title}</Text>
          <Text style={s.successTitle}>{t.reg_success_title}</Text>
          <Text style={s.successText}>
            Wir haben einen 6-stelligen Bestätigungscode an{" "}
            <Text style={s.boldText}>{pendingEmail}</Text> gesendet. Gib den Code unten ein, um dein
            Konto direkt in der App zu aktivieren.
          </Text>

          {otpError && <Text style={s.errorText}>{otpError}</Text>}
          {resendMessage && <Text style={s.infoSuccessText}>{resendMessage}</Text>}

          <View style={s.fieldGroup}>
            <Text style={s.fieldLabel}>6-stelliger Bestätigungscode</Text>
            <Pressable
              style={s.otpBoxesRow}
              onPress={() => otpInputRef.current?.focus()}
              accessible={false}
            >
              {Array.from({ length: 6 }).map((_, idx) => {
                const digit = otpCode[idx] ?? "";
                const isActive =
                  otpFocused && (idx === otpCode.length || (otpCode.length === 6 && idx === 5));
                const isFilled = digit.length > 0;
                return (
                  <View
                    key={idx}
                    style={[s.otpBox, isFilled && s.otpBoxFilled, isActive && s.otpBoxActive]}
                  >
                    <Text style={[s.otpBoxText, !isFilled && s.otpBoxPlaceholder]}>
                      {digit || "•"}
                    </Text>
                  </View>
                );
              })}
              <TextInput
                ref={otpInputRef}
                style={s.otpHiddenInput}
                value={otpCode}
                onChangeText={(val) => setOtpCode(val.replace(/\D/g, "").slice(0, 6))}
                onFocus={() => setOtpFocused(true)}
                onBlur={() => setOtpFocused(false)}
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
                maxLength={6}
                caretHidden
                editable={!otpLoading}
                accessibilityLabel="6-stelliger Bestätigungscode"
              />
            </Pressable>
          </View>

          <TouchableOpacity
            style={[s.button, (otpLoading || otpCode.length !== 6) && s.buttonDisabled]}
            onPress={handleVerifyOtp}
            disabled={otpLoading || otpCode.length !== 6}
          >
            {otpLoading ? (
              <ActivityIndicator color="#fc6c14" />
            ) : (
              <Text style={s.buttonText}>Code bestätigen</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleResendOtp}
            disabled={resendCooldown > 0 || otpLoading}
            hitSlop={8}
          >
            <Text style={[s.link, (resendCooldown > 0 || otpLoading) && s.linkDisabled]}>
              {resendCooldown > 0
                ? `Neuen Code senden (${resendCooldown}s)`
                : "Keinen Code erhalten? Erneut senden"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => switchView("login")} hitSlop={8}>
            <Text style={s.secondaryLink}>{t.back_to_login}</Text>
          </TouchableOpacity>
        </KeyboardAwareScrollView>
      </View>
    );
  }

  if (view === "welcome") {
    return (
      <View style={[s.container, { paddingTop: insets.top }]}>
        <ScrollView
          contentContainerStyle={s.welcomeContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={s.welcomeHero}>
            <Image
              source={require("@/assets/images/fair-fuehrer-guide-hero.jpg")}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
            />
            <LinearGradient
              colors={["rgba(24,23,22,0.35)", "rgba(24,23,22,0.75)"]}
              style={StyleSheet.absoluteFill}
            />
            <View style={s.welcomeMenuBtn}>
              <MenuButton tint="#fff" />
            </View>
            <View style={s.welcomeHeroContent}>
              <Text style={s.welcomeEyebrow}>{t.welcome_eyebrow}</Text>
              <Text style={s.welcomeHeadline}>{t.welcome_headline}</Text>
              <Text style={s.welcomeSubtitle}>{t.welcome_subtitle}</Text>

              <TouchableOpacity style={s.welcomeBtnPrimary} onPress={() => switchView("register")}>
                <Text style={s.welcomeBtnPrimaryText}>{t.welcome_btn_register}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.welcomeBtnSecondary} onPress={() => switchView("login")}>
                <Text style={s.welcomeBtnSecondaryText}>{t.welcome_btn_login}</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={s.welcomeValueSection}>
            {/* Steht bewusst VOR den Plan-Karten: wer schon bezahlt hat, soll
                nicht erst an einem Kaufangebot vorbei. Betrifft vor allem
                abgemeldete Nutzer — ihr Abo hängt an der Konto-ID, das Gerät
                zeigt hier sonst nur wieder den Verkaufstext. */}
            <View style={s.returningCard}>
              <Text style={s.returningHeadline}>{t.returning_headline}</Text>
              <Text style={s.returningText}>{t.returning_text}</Text>
              <TouchableOpacity style={s.returningBtnPrimary} onPress={() => switchView("login")}>
                <Text style={s.returningBtnPrimaryText}>{t.returning_btn_login}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={s.returningBtnSecondary}
                onPress={handleRestore}
                disabled={restoring}
                activeOpacity={0.7}
              >
                {restoring ? (
                  <ActivityIndicator color="#181716" size="small" />
                ) : (
                  <Text style={s.returningBtnSecondaryText}>{t.returning_btn_restore}</Text>
                )}
              </TouchableOpacity>
            </View>

            <PlanCompareCard title={t.plans_free_title} features={t.plans_free_features} />

            <PlanCompareCard
              title={t.plans_premium_title}
              isPremium
              features={t.plans_premium_features}
              button={
                <TouchableOpacity
                  style={s.welcomeBtnPremium}
                  onPress={() => router.navigate("/custom-paywall")}
                >
                  <Text style={s.welcomeBtnPremiumText}>{t.welcome_btn_premium}</Text>
                </TouchableOpacity>
              }
            />

            {/* Prominenter Hinweis: Konto ist optional, aber schaltet
                Offline-Karten und Pin-Vorschläge frei. Ohne CTA-Button,
                weil die primären Register/Login-Buttons oben schon sichtbar
                sind — sonst wäre das doppelt gemoppelt. */}
            <AccountBenefitsCard />
          </View>
        </ScrollView>
      </View>
    );
  }

  if (view === "forgot") {
    return (
      <View style={[s.container, { paddingTop: isModal ? 8 : insets.top }]}>
        <View style={s.headerPlaceholder}>
          <TouchableOpacity onPress={() => switchView("login")} style={s.headerSpacer} hitSlop={8}>
            <Text style={s.backBtnText}>{t.back_btn}</Text>
          </TouchableOpacity>
          {!isModal && (
            <View style={s.headerMenuSlot}>
              <MenuButton />
            </View>
          )}
        </View>

        <KeyboardAwareScrollView
          bottomOffset={24}
          contentContainerStyle={s.formContent}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={s.formTitle}>{t.brand_title}</Text>
          <Text style={s.formHeadline}>{t.forgot_headline}</Text>

          {forgotSuccess ? (
            <>
              <Text style={s.successText}>{t.forgot_success}</Text>
              <TouchableOpacity onPress={() => switchView("login")}>
                <Text style={s.link}>{t.back_to_login}</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <Text style={s.hintText}>{t.forgot_hint}</Text>

              {error && <Text style={s.errorText}>{error}</Text>}

              <View style={s.fieldGroup}>
                <Text style={s.fieldLabel}>E-Mail</Text>
                <AnimatedTextInput
                  style={[s.input, INPUT_FOCUS_TRANSITION]}
                  placeholder="deine@email.de"
                  placeholderTextColor="rgba(24, 23, 22, 0.5)"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoComplete="email"
                />
              </View>

              <TouchableOpacity
                style={[s.button, isLoading && s.buttonDisabled]}
                onPress={handleForgotPassword}
                disabled={isLoading}
              >
                {isLoading ? (
                  <ActivityIndicator color="#fc6c14" />
                ) : (
                  <Text style={s.buttonText}>{t.forgot_btn}</Text>
                )}
              </TouchableOpacity>
            </>
          )}
        </KeyboardAwareScrollView>
      </View>
    );
  }

  const isReg = view === "register";
  return (
    <View style={[s.container, { paddingTop: isModal ? 8 : insets.top }]}>
      <View style={s.headerPlaceholder}>
        <TouchableOpacity
          onPress={onBack ?? (() => switchView("welcome"))}
          style={s.headerSpacer}
          hitSlop={8}
        >
          <Text style={s.backBtnText}>{t.back_btn}</Text>
        </TouchableOpacity>
        {!isModal && (
          <View style={s.headerMenuSlot}>
            <MenuButton />
          </View>
        )}
      </View>

      <KeyboardAwareScrollView
        bottomOffset={24}
        contentContainerStyle={s.formContent}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={s.formTitle}>{t.brand_title}</Text>
        <Text style={s.formHeadline}>{isReg ? t.headline_register : t.headline_login}</Text>

        <View style={s.tabRow}>
          <TouchableOpacity style={s.tabBtn} onPress={() => switchView("login")}>
            <Text style={[s.tabBtnText, !isReg && s.tabBtnTextActive]}>{t.tab_login}</Text>
            {!isReg && <View style={s.tabUnderline} />}
          </TouchableOpacity>
          <TouchableOpacity style={s.tabBtn} onPress={() => switchView("register")}>
            <Text style={[s.tabBtnText, isReg && s.tabBtnTextActive]}>{t.tab_register}</Text>
            {isReg && <View style={s.tabUnderline} />}
          </TouchableOpacity>
        </View>

        {error && <Text style={s.errorText}>{error}</Text>}

        {isReg && (
          <View style={s.fieldGroup}>
            <Text style={s.fieldLabel}>Benutzername</Text>
            <AnimatedTextInput
              style={[s.input, INPUT_FOCUS_TRANSITION]}
              placeholder="z. B. anna_bodensee"
              placeholderTextColor="rgba(24, 23, 22, 0.5)"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoComplete="username"
              maxLength={60}
            />
            <Text style={s.fieldHint}>
              Dein öffentlich sichtbarer Name in der Community (2–60 Zeichen).
            </Text>
          </View>
        )}

        <View style={s.fieldGroup}>
          <Text style={s.fieldLabel}>E-Mail</Text>
          <AnimatedTextInput
            style={[s.input, INPUT_FOCUS_TRANSITION]}
            placeholder="deine@email.de"
            placeholderTextColor="rgba(24, 23, 22, 0.5)"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
          />
        </View>

        <View style={s.fieldGroup}>
          <Text style={s.fieldLabel}>Passwort</Text>
          <PasswordInput
            style={s.input}
            placeholder="min. 8 Zeichen"
            placeholderTextColor="rgba(24, 23, 22, 0.5)"
            value={password}
            onChangeText={setPassword}
            autoComplete={isReg ? "new-password" : "password"}
          />
          {isReg && <Text style={s.fieldHint}>{t.password_hint}</Text>}
        </View>

        {isReg && (
          <View style={s.fieldGroup}>
            <Text style={s.fieldLabel}>Passwort wiederholen</Text>
            <PasswordInput
              style={s.input}
              placeholder="Passwort bestätigen"
              placeholderTextColor="rgba(24, 23, 22, 0.5)"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              autoComplete="new-password"
            />
          </View>
        )}

        {isReg && (
          <TouchableOpacity
            style={s.consentRow}
            onPress={() => setConsentAccepted((v) => !v)}
            activeOpacity={0.7}
          >
            <View style={[s.checkbox, consentAccepted && s.checkboxChecked]}>
              {consentAccepted && <Text style={s.checkmark}>✓</Text>}
            </View>
            <Text style={s.consentText}>
              {t.consent_prefix}{" "}
              <Text style={s.consentLink} onPress={() => router.navigate("/(drawer)/agb")}>
                {t.consent_terms_link}
              </Text>{" "}
              {t.consent_middle}{" "}
              <Text style={s.consentLink} onPress={() => router.navigate("/(drawer)/datenschutz")}>
                {t.consent_privacy_link}
              </Text>{" "}
              {t.consent_suffix}
            </Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={[s.button, isLoading && s.buttonDisabled]}
          onPress={isReg ? handleRegister : handleLogin}
          disabled={isLoading}
        >
          {isLoading ? (
            <ActivityIndicator color="#fc6c14" />
          ) : (
            <Text style={s.buttonText}>{isReg ? t.btn_register : t.btn_login}</Text>
          )}
        </TouchableOpacity>

        {!isReg && (
          <TouchableOpacity onPress={() => switchView("forgot")} hitSlop={8}>
            <Text style={s.forgotLink}>{t.forgot_link}</Text>
          </TouchableOpacity>
        )}

        <Text style={s.partnerInfo}>
          {t.partner_info}{" "}
          <Text
            style={s.partnerLink}
            onPress={() =>
              openExternalUrl(
                "https://www.fairfuehrer.guide/partner-werden",
                "Die Seite ist derzeit nicht erreichbar. Besuchen Sie fairfuehrer.guide/partner-werden.",
              )
            }
          >
            {t.partner_link}
          </Text>
        </Text>
      </KeyboardAwareScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8f8ff" },
  centerContent: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
    paddingVertical: 40,
    gap: 16,
  },
  tabRow: {
    flexDirection: "row",
    width: "100%",
    borderBottomWidth: 2,
    borderBottomColor: "#18222f",
    marginBottom: 4,
  },
  tabBtn: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 12,
    position: "relative",
  },
  tabBtnText: {
    fontSize: 15,
    fontFamily: "FiraSansCondensed_600SemiBold",
    color: "#8a94a0",
  },
  tabBtnTextActive: { color: "#18222f" },
  tabUnderline: {
    position: "absolute",
    bottom: -2,
    left: "12%",
    right: "12%",
    height: 3,
    backgroundColor: "#fc6c14",
    borderRadius: 2,
  },
  fieldGroup: { width: "100%", gap: 6 },
  fieldHint: {
    fontSize: 12,
    fontFamily: "FiraSansCondensed_400Regular",
    color: "#4a5568",
    paddingLeft: 4,
    lineHeight: 17,
  },
  fieldLabel: {
    fontSize: 11,
    fontFamily: "FiraSansCondensed_700Bold",
    color: "#18222f",
    letterSpacing: 1.5,
    textTransform: "uppercase",
    paddingLeft: 4,
  },
  input: {
    width: "100%",
    borderWidth: 1.5,
    borderColor: "#18222f",
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 13,
    fontSize: 16,
    color: "#18222f",
    backgroundColor: "#fff",
    fontFamily: "FiraSansCondensed_400Regular",
  },
  button: {
    width: "100%",
    backgroundColor: "#18222f",
    paddingTop: 12,
    paddingBottom: 15,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 4,
  },
  buttonDisabled: { opacity: 0.4 },
  buttonText: {
    color: "#fc6c14",
    fontSize: 19,
    fontFamily: "FiraSansCondensed_700Bold",
    letterSpacing: 0.5,
  },
  headerPlaceholder: {
    height: 76,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    backgroundColor: "#ffffff",
    borderBottomWidth: 2,
    borderBottomColor: "#18222f",
  },
  headerSpacer: { width: 84, justifyContent: "center" },
  headerMenuSlot: { width: 84, alignItems: "flex-end" },
  formContent: {
    flexGrow: 1,
    alignItems: "center",
    paddingHorizontal: 24,
    paddingVertical: 24,
    gap: 16,
  },
  consentRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    width: "100%",
    marginTop: 4,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: "#18222f",
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
    flexShrink: 0,
  },
  checkboxChecked: {
    backgroundColor: "#fc6c14",
    borderColor: "#18222f",
  },
  checkmark: {
    color: "#fff",
    fontSize: 13,
    fontFamily: "FiraSansCondensed_700Bold",
    lineHeight: 16,
  },
  consentText: {
    flex: 1,
    fontSize: 13,
    color: "#4a5568",
    fontFamily: "FiraSansCondensed_400Regular",
    lineHeight: 19,
  },
  consentLink: {
    color: "#fc6c14",
    fontFamily: "FiraSansCondensed_600SemiBold",
    textDecorationLine: "underline",
  },
  link: {
    color: "#fc6c14",
    fontSize: 14,
    fontFamily: "FiraSansCondensed_600SemiBold",
  },
  linkDisabled: {
    opacity: 0.45,
  },
  secondaryLink: {
    color: "#4a5568",
    fontSize: 14,
    fontFamily: "FiraSansCondensed_600SemiBold",
    marginTop: 4,
  },
  boldText: {
    fontFamily: "FiraSansCondensed_700Bold",
    color: "#18222f",
  },
  otpBoxesRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
    width: "100%",
    position: "relative",
    marginTop: 4,
  },
  otpBox: {
    flex: 1,
    height: 58,
    backgroundColor: "#ffffff",
    borderWidth: 2,
    borderColor: "#18222f",
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#18222f",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  otpBoxFilled: {
    backgroundColor: "#fffaf6",
  },
  otpBoxActive: {
    borderColor: "#fc6c14",
    backgroundColor: "#fff5ef",
    shadowColor: "#fc6c14",
  },
  otpBoxText: {
    fontFamily: "Anton_400Regular",
    fontSize: 28,
    color: "#18222f",
    lineHeight: 34,
  },
  otpBoxPlaceholder: {
    color: "rgba(24, 34, 47, 0.22)",
    fontSize: 22,
  },
  otpHiddenInput: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.01,
    fontSize: 1,
  },
  infoSuccessText: {
    color: "#2D6A4F",
    fontSize: 13,
    backgroundColor: "#f0faf5",
    borderWidth: 1.5,
    borderColor: "#2D6A4F",
    padding: 10,
    borderRadius: 8,
    width: "100%",
    fontFamily: "FiraSansCondensed_400Regular",
  },
  errorText: {
    color: "#c0392b",
    fontSize: 13,
    backgroundColor: "#fff0ee",
    borderWidth: 1.5,
    borderColor: "#c0392b",
    padding: 10,
    borderRadius: 8,
    width: "100%",
    fontFamily: "FiraSansCondensed_400Regular",
  },
  successTitle: { fontSize: 26, fontFamily: "Anton_400Regular", color: "#18222f" },
  successText: {
    fontSize: 15,
    color: "#4a5568",
    textAlign: "center",
    lineHeight: 22,
    fontFamily: "FiraSansCondensed_400Regular",
  },
  welcomeContent: {
    paddingBottom: 48,
  },
  welcomeHero: {
    minHeight: 420,
    justifyContent: "flex-end",
    borderBottomWidth: 2,
    borderBottomColor: "#18222f",
  },
  welcomeMenuBtn: {
    position: "absolute",
    top: 16,
    right: 16,
    backgroundColor: "rgba(24,34,47,0.45)",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.3)",
    padding: 6,
    zIndex: 10,
  },
  welcomeHeroContent: {
    paddingHorizontal: 24,
    paddingTop: 60,
    paddingBottom: 32,
    gap: 14,
  },
  welcomeEyebrow: {
    fontSize: 11,
    fontFamily: "FiraSansCondensed_700Bold",
    color: "#fc6c14",
    letterSpacing: 2.5,
  },
  welcomeHeadline: {
    fontFamily: "Anton_400Regular",
    fontSize: 52,
    color: "#fff",
    lineHeight: 54,
    letterSpacing: 1,
  },
  welcomeSubtitle: {
    fontSize: 16,
    fontFamily: "FiraSansCondensed_400Regular",
    color: "rgba(255,255,255,0.88)",
    lineHeight: 22,
  },
  welcomeBtnPrimary: {
    backgroundColor: "#fc6c14",
    borderRadius: 8,
    paddingTop: 12,
    paddingBottom: 15,
    alignItems: "center",
    marginTop: 4,
  },
  welcomeBtnPrimaryText: {
    color: "#fff",
    fontSize: 19,
    fontFamily: "FiraSansCondensed_700Bold",
    letterSpacing: 0.5,
  },
  welcomeBtnSecondary: {
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.5)",
    borderRadius: 8,
    paddingVertical: 13,
    alignItems: "center",
  },
  welcomeBtnSecondaryText: {
    color: "rgba(255,255,255,0.92)",
    fontSize: 16,
    fontFamily: "FiraSansCondensed_600SemiBold",
  },
  welcomeValueSection: {
    paddingHorizontal: 20,
    paddingTop: 24,
    gap: 16,
  },
  returningCard: {
    borderWidth: 2,
    borderColor: "#18222f",
    backgroundColor: "#fff5ef",
    borderRadius: 8,
    padding: 18,
    gap: 10,
  },
  returningHeadline: {
    fontFamily: "Anton_400Regular",
    fontSize: 22,
    color: "#18222f",
    letterSpacing: 0.5,
  },
  returningText: {
    fontSize: 15,
    fontFamily: "FiraSansCondensed_400Regular",
    color: "#18222f",
    lineHeight: 21,
  },
  returningBtnPrimary: {
    backgroundColor: "#18222f",
    borderRadius: 8,
    paddingVertical: 13,
    alignItems: "center",
    marginTop: 4,
  },
  returningBtnPrimaryText: {
    color: "#fc6c14",
    fontSize: 17,
    fontFamily: "FiraSansCondensed_700Bold",
    letterSpacing: 0.5,
  },
  returningBtnSecondary: {
    borderWidth: 1.5,
    borderColor: "#18222f",
    borderRadius: 8,
    paddingVertical: 11,
    alignItems: "center",
    backgroundColor: "#fff",
  },
  returningBtnSecondaryText: {
    fontFamily: "FiraSansCondensed_700Bold",
    fontSize: 15,
    color: "#18222f",
  },
  welcomeBtnPremium: {
    backgroundColor: "#18222f",
    borderRadius: 8,
    paddingTop: 12,
    paddingBottom: 15,
    alignItems: "center",
    marginTop: 8,
  },
  welcomeBtnPremiumText: {
    color: "#fc6c14",
    fontSize: 19,
    fontFamily: "FiraSansCondensed_700Bold",
    letterSpacing: 0.5,
  },
  backBtnText: {
    fontSize: 15,
    fontFamily: "FiraSansCondensed_700Bold",
    color: "#fc6c14",
  },
  partnerInfo: {
    fontSize: 15,
    fontFamily: "FiraSansCondensed_400Regular",
    color: "#18222f",
    textAlign: "center",
    lineHeight: 20,
    marginTop: 32,
    marginBottom: 20,
  },
  partnerLink: {
    color: "#fc6c14",
    fontFamily: "FiraSansCondensed_700Bold",
    textDecorationLine: "underline",
  },
  formTitle: {
    fontFamily: "Anton_400Regular",
    fontSize: 38,
    color: "#fc6c14",
    textAlign: "center",
    letterSpacing: 3,
  },
  formHeadline: {
    fontSize: 28,
    fontFamily: "Anton_400Regular",
    color: "#18222f",
    letterSpacing: 1,
    alignSelf: "center",
  },
  hintText: {
    fontSize: 14,
    color: "#4a5568",
    fontFamily: "FiraSansCondensed_400Regular",
    textAlign: "center",
    lineHeight: 20,
    width: "100%",
  },
  forgotLink: {
    fontSize: 14,
    color: "#fc6c14",
    fontFamily: "FiraSansCondensed_700Bold",
    textAlign: "center",
  },
});
