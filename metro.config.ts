import { getSentryExpoConfig } from "@sentry/react-native/metro";

const baseConfig = getSentryExpoConfig(import.meta.dirname);

// @supabase/supabase-js ma opcjonalny dynamiczny require("@opentelemetry/api"),
// którego Metro statycznie nie akceptuje bez zainstalowanej paczki.
// Ponadto @sentry/react-native próbuje w try/catch wykonać require("expo-router/build/global-state/router-store"),
// który został usunięty w expo-router@58.0.33+.
// Zwracamy pusty moduł na poziomie resolvera Metro, dzięki czemu Metro nie wypisuje ostrzeżeń.
const upstreamResolveRequest = baseConfig.resolver?.resolveRequest;

const config: typeof baseConfig = {
  ...baseConfig,
  resolver: {
    ...baseConfig.resolver,
    resolveRequest(context, moduleName, platform) {
      if (
        moduleName === "@opentelemetry/api" ||
        moduleName === "expo-router/build/global-state/router-store"
      ) {
        return { type: "empty" };
      }
      if (upstreamResolveRequest) {
        return upstreamResolveRequest(context, moduleName, platform);
      }
      return context.resolveRequest(context, moduleName, platform);
    },
  },
};

export default config;
