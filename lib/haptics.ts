import { Platform } from "react-native";
import * as Haptics from "expo-haptics";

/**
 * Zgodnie z dokumentacją `expo-haptics` (SDK 58):
 * Na Androidzie zamiast emulacji przez przestarzały serwis `Vibrator` (wymagający
 * uprawnienia `VIBRATE`), używamy `performAndroidHapticsAsync`, które korzysta
 * bezpośrednio z natywnego silnika haptycznego urządzenia (analogicznie do
 * Taptic Engine na iOS).
 */
export function triggerSelectionHaptic(): void {
  if (Platform.OS === "android") {
    void Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Clock_Tick).catch(() => {});
    return;
  }
  void Haptics.selectionAsync().catch(() => {});
}

export function triggerLightImpactHaptic(): void {
  if (Platform.OS === "android") {
    void Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Context_Click).catch(() => {});
    return;
  }
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}
