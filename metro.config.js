const { getSentryExpoConfig } = require("@sentry/react-native/metro");

/** @type {import('expo/metro-config').MetroConfig} */
const config = getSentryExpoConfig(__dirname);

// @supabase/supabase-js ma opcjonalny dynamiczny require("@opentelemetry/api"),
// którego Metro statycznie nie akceptuje bez zainstalowanej paczki.
// Ponadto @sentry/react-native próbuje w try/catch wykonać require("expo-router/build/global-state/router-store"),
// który został usunięty w expo-router@58.0.33+.
// Zwracamy pusty moduł na poziomie resolvera Metro, dzięki czemu Metro nie wypisuje ostrzeżeń.
const upstreamResolveRequest = config.resolver?.resolveRequest;
config.resolver = {
  ...config.resolver,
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
};

module.exports = config;
