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
import Svg, { Path } from "react-native-svg";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/apiAuth";
import { getAccountContactFormContent, type AccountContactFormContent } from "@/lib/directus";

function MailCheckIcon({ size = 40, color = "#2D6A4F" }: { size?: number; color?: string }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d="M22 13V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v12c0 1.1.9 2 2 2h8" />
      <Path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
      <Path d="m16 19 2 2 4-4" />
    </Svg>
  );
}

function RefreshCwIcon({ size = 20, color = "#18222f" }: { size?: number; color?: string }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
      <Path d="M21 3v5h-5" />
      <Path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
      <Path d="M8 16H3v5" />
    </Svg>
  );
}

const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);
const INPUT_FOCUS_TRANSITION = {
  borderColor: { default: "#18222f", ":focus": "#fc6c14" },
  transitionProperty: "borderColor",
  transitionDuration: 180,
  transitionTimingFunction: "ease-out",
} as const;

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
      const res = await apiFetch("/api/account-contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: subject.trim(),
          message: message.trim(),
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
          <MailCheckIcon size={42} color="#2D6A4F" />
          <Text style={s.successText}>{t.success_message}</Text>
          <TouchableOpacity
            style={s.resetBtn}
            onPress={() => {
              setStatus("idle");
              setErrorMsg(undefined);
            }}
            activeOpacity={0.8}
          >
            <RefreshCwIcon size={20} color="#18222f" />
            <Text style={s.resetBtnText}>Neue Nachricht senden</Text>
          </TouchableOpacity>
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
    padding: 22,
    alignItems: "center",
    gap: 14,
  },
  successText: {
    fontFamily: "FiraSansCondensed_600SemiBold",
    fontSize: 15,
    color: "#14532d",
    lineHeight: 22,
    textAlign: "center",
  },
  resetBtn: {
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 10,
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: "#18222f",
    borderRadius: 8,
    marginTop: 4,
  },
  resetBtnText: {
    fontFamily: "FiraSansCondensed_700Bold",
    fontSize: 13,
    color: "#18222f",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
});
