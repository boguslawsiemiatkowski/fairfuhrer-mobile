import { AppState } from "react-native";
import { createClient } from "@supabase/supabase-js";
import AsyncStorage from "@react-native-async-storage/async-storage";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

export const supabase = createClient(supabaseUrl, supabasePublishableKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Powiązanie pętli odświeżania tokenu JWT ze stanem aplikacji (AppState)
// zgodnie z oficjalną dokumentacją Expo i Supabase:
// - po powrocie na pierwszy plan ('active') natychmiast wznawia auto-refresh
//   i odświeża token, jeśli wygasł w czasie uśpienia,
// - po przejściu w tło zatrzymuje timer odświeżania.
AppState.addEventListener("change", (state) => {
  if (state === "active") {
    supabase.auth.startAutoRefresh();
  } else {
    supabase.auth.stopAutoRefresh();
  }
});
