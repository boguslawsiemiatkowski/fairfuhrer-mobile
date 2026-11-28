import { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import Animated from "react-native-reanimated";
import { useAuth } from "@/context/AuthContext";
import { getAccountContactFormContent, type AccountContactFormContent } from "@/lib/directus";

const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);
const INPUT_FOCUS_TRANSITION = {
  borderColor: { default: "#18222f", ":focus": "#fc6c14" },
  transitionProperty: "borderColor",
  transitionDuration: 180,
  transitionTimingFunction: "ease-out",
} as const;

const WEB_URL = process.env.EXPO_PUBLIC_SITE_URL ?? "";

// Fallback-Texte, falls Directus nichts liefert
const DEFAULTS = {
  title: "Kontakt aufnehmen",
  lead_text:
    "Sie haben eine Frage oder ein Anliegen? Schreiben Sie uns direkt — wir antworten in der Regel innerhalb von 1–2 Werktagen.",
  label_absender: "Absender",
  label_betreff: "Betreff",
  label_nachricht: "Nachricht",
  button_text: "Nachricht senden",
  success_message:
    "Vielen Dank für Ihre Nachricht! Wir melden uns so schnell wie möglich bei Ihnen.",
  error_message: "Ein Fehler ist aufgetreten.",
  validation_message: "Bitte fülle alle Felder aus.",
};

export default function KontaktForm() {
  const { user } = useAuth();
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState<string | undefined>();
  const [content, setContent] = useState<AccountContactFormContent | null>(null);

  useEffect(() => {
    let active = true;
    getAccountContactFormContent().then((c) => {
      if (active) setContent(c);
    });
    return () => {
      active = false;
    };
  }, []);

  const t = {
    title: content?.title || DEFAULTS.title,
    lead_text: content?.lead_text || DEFAULTS.lead_text,
    label_absender: content?.label_absender || DEFAULTS.label_absender,
    label_betreff: content?.label_betreff || DEFAULTS.label_betreff,
    label_nachricht: content?.label_nachricht || DEFAULTS.label_nachricht,
    button_text: content?.button_text || DEFAULTS.button_text,
    success_message: content?.success_message || DEFAULTS.success_message,
    error_message: content?.error_message || DEFAULTS.error_message,
    validation_message: content?.validation_message || DEFAULTS.validation_message,
  };

  const displayEmail = user?.email ?? "";

  const handleSubmit = async () => {
    if (!subject.trim() || !message.trim()) {
      setErrorMsg(t.validation_message);
      return;
    }
    setErrorMsg(undefined);
    setStatus("submitting");

    try {
      const res = await fetch(`${WEB_URL}/api/account-contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: subject.trim(),
          message: message.trim(),
          user_id: user?.id ?? null,
          email: displayEmail,
          name: null,
          username: null,
          account_type: "reisender",
        }),
      });

      if (res.ok) {
        setStatus("success");
        setSubject("");
        setMessage("");
      } else {
        const data = await res.json().catch(() => ({}));
        setErrorMsg(data.error ?? t.error_message);
        setStatus("error");
      }
    } catch {
      setErrorMsg(t.error_message);
      setStatus("error");
    }
  };

  if (status === "success") {
    return (
      <View style={s.section}>
        <View style={s.successBox}>
          <Text style={s.successText}>{t.success_message}</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={s.section}>
      <Text style={s.title}>{t.title}</Text>
      <Text style={s.lead}>{t.lead_text}</Text>

      {status === "error" && errorMsg && <Text style={s.errorMsg}>{errorMsg}</Text>}

      <View style={s.infoRow}>
        <Text style={s.infoLabel}>{t.label_absender}</Text>
        <Text style={s.infoValue} numberOfLines={1}>
          {displayEmail}
        </Text>
      </View>

      <View style={s.field}>
        <Text style={s.label}>{t.label_betreff}</Text>
        <AnimatedTextInput
          style={[s.input, INPUT_FOCUS_TRANSITION]}
          value={subject}
          onChangeText={setSubject}
          editable={status !== "submitting"}
          autoComplete="off"
          autoCorrect={false}
          returnKeyType="next"
        />
      </View>

      <View style={s.field}>
        <Text style={s.label}>{t.label_nachricht}</Text>
        <AnimatedTextInput
          style={[s.textarea, INPUT_FOCUS_TRANSITION]}
          value={message}
          onChangeText={setMessage}
          editable={status !== "submitting"}
          multiline
          numberOfLines={6}
          textAlignVertical="top"
        />
      </View>

      <TouchableOpacity
        style={[s.button, status === "submitting" && s.buttonDisabled]}
        onPress={handleSubmit}
        disabled={status === "submitting"}
        activeOpacity={0.85}
      >
        {status === "submitting" ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={s.buttonText}>{t.button_text}</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const s = StyleSheet.create({
  section: {
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: "#18222f",
    borderRadius: 8,
    padding: 18,
    marginTop: 8,
    gap: 12,
  },
  title: {
    fontFamily: "FiraSansCondensed_700Bold",
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 1.2,
    color: "#fc6c14",
  },
  lead: {
    fontFamily: "FiraSansCondensed_400Regular",
    fontSize: 14,
    color: "#4a5568",
    lineHeight: 20,
  },
  infoRow: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
  },
  infoLabel: {
    fontFamily: "FiraSansCondensed_700Bold",
    fontSize: 13,
    color: "#18222f",
  },
  infoValue: {
    fontFamily: "FiraSansCondensed_400Regular",
    fontSize: 13,
    color: "#4a5568",
    flex: 1,
  },
  field: { gap: 4 },
  label: {
    fontFamily: "FiraSansCondensed_700Bold",
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.8,
    color: "#18222f",
  },
  input: {
    borderWidth: 1.5,
    borderColor: "#18222f",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: "FiraSansCondensed_400Regular",
    fontSize: 15,
    color: "#18222f",
    backgroundColor: "#f8f8ff",
  },
  textarea: {
    borderWidth: 1.5,
    borderColor: "#18222f",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: "FiraSansCondensed_400Regular",
    fontSize: 15,
    color: "#18222f",
    backgroundColor: "#f8f8ff",
    minHeight: 120,
  },
  button: {
    backgroundColor: "#18222f",
    borderRadius: 8,
    paddingVertical: 13,
    paddingHorizontal: 24,
    alignSelf: "flex-start",
    alignItems: "center",
    minWidth: 160,
  },
  buttonDisabled: { opacity: 0.55 },
  buttonText: {
    fontFamily: "FiraSansCondensed_700Bold",
    fontSize: 14,
    color: "#fc6c14",
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  errorMsg: {
    fontFamily: "FiraSansCondensed_400Regular",
    fontSize: 14,
    color: "#c0392b",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1.5,
    borderColor: "#c0392b",
    borderRadius: 8,
    backgroundColor: "#fdf0ef",
  },
  successBox: {
    borderWidth: 1.5,
    borderColor: "#2D6A4F",
    borderRadius: 8,
    backgroundColor: "#f0faf4",
    padding: 20,
  },
  successText: {
    fontFamily: "FiraSansCondensed_400Regular",
    fontSize: 14,
    color: "#18222f",
    lineHeight: 20,
    textAlign: "center",
  },
});
