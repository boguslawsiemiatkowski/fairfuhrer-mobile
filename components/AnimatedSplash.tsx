import { useCallback, useEffect, useRef } from "react";
import { StyleSheet } from "react-native";
import { Image } from "expo-image";
import Animated from "react-native-reanimated";

interface Props {
  onFinished: () => void;
}

const SPLASH_DURATION_MS = 900;
const FALLBACK_TIMEOUT_MS = 1500;

const SPLASH_EXIT_KEYFRAMES = {
  from: {
    opacity: 1,
    transform: [{ scale: 1 }],
  },
  to: {
    opacity: 0,
    transform: [{ scale: 1.1 }],
  },
} as const;

export default function AnimatedSplash({ onFinished }: Props) {
  const called = useRef(false);

  const finish = useCallback(() => {
    if (called.current) return;
    called.current = true;
    onFinished();
  }, [onFinished]);

  useEffect(() => {
    // Safety net: gdyby callback animacji nie odpalił, wywołujemy finish
    // z timera JS po 1500 ms. Guard `called` chroni przed podwójnym wywołaniem.
    const fallback = setTimeout(finish, FALLBACK_TIMEOUT_MS);
    return () => clearTimeout(fallback);
  }, [finish]);

  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        styles.container,
        {
          animationName: SPLASH_EXIT_KEYFRAMES,
          animationDuration: SPLASH_DURATION_MS,
          animationTimingFunction: "ease-out",
          animationFillMode: "forwards",
        },
      ]}
      onCSSAnimationEnd={finish}
    >
      <Image source={require("@/assets/splash.png")} style={styles.logo} contentFit="contain" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: "#FE6918",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 999,
  },
  logo: {
    width: 180,
    height: 229,
  },
});
