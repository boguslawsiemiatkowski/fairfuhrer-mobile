import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";

export default function NotFoundScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={s.container}>
      <View style={s.card}>
        <Text style={s.eyebrow}>FEHLER 404</Text>
        <Text style={s.title}>SEITE NICHT GEFUNDEN</Text>
        <Text style={s.subtitle}>Der aufgerufene Link existiert nicht oder wurde verschoben.</Text>
        <TouchableOpacity
          style={s.btn}
          onPress={() => router.replace("/(tabs)")}
          activeOpacity={0.85}
        >
          <Text style={s.btnText}>ZURÜCK ZUR ÜBERSICHT</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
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
    fontSize: 28,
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
