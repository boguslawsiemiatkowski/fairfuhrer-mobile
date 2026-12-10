import React, { useCallback, useEffect, useRef } from "react";
import { BackHandler, Dimensions, Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import { scheduleOnRN } from "react-native-worklets";
import {
  SHEET_CLOSE_DURATION,
  SHEET_CLOSE_EASING,
  SHEET_OPEN_DURATION,
  SHEET_OPEN_EASING,
  useModalBackdrop,
} from "@/context/ModalBackdropContext";

const SCREEN_HEIGHT = Dimensions.get("window").height;
const DISMISS_DRAG_THRESHOLD = 95;
const DISMISS_VELOCITY_THRESHOLD = 650;

interface ModalSheetFrameProps {
  children: React.ReactNode;
  onDismiss: () => void;
  /** "light" na ciemnym/fotograficznym hero, "dark" na jasnym tle formularza. */
  grabberTone?: "light" | "dark";
  /** Gdy true (np. otwarty lightbox galerii), nie przechwytuje przycisku Back. */
  disableBackDismiss?: boolean;
  /** Opcjonalny ref do wywołania płynnego zamknięcia z zewnątrz (np. przycisk ✕ na paywallu). */
  closeRef?: React.MutableRefObject<(() => void) | null>;
}

/**
 * Elegancki kontener arkusza dla ekranów modalnych:
 * - iOS: przezroczysty pass-through (iOS używa natywnego UIModalPresentationPageSheet
 *   z wbudowanym cofaniem tła i płynną koordynacją scrolla).
 * - Android: unosząca się karta z marginesami wokół, płynną animacją wejścia/wyjścia,
 *   synchronizowanym cofaniem tła (ModalBackdropContext) oraz zamykaniem wyłącznie przez
 *   dedykowany uchwyt u góry, tapnięcie w tło lub przycisk Wstecz — zero konfliktów ze scrollem.
 */
export function ModalSheetFrame({
  children,
  onDismiss,
  grabberTone = "light",
  disableBackDismiss = false,
  closeRef,
}: ModalSheetFrameProps) {
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const { acquireBackdrop, releaseBackdrop, setBackdropDragRatio, restoreBackdrop } =
    useModalBackdrop();

  const progress = useSharedValue(0);
  const dragY = useSharedValue(0);
  const isClosingRef = useRef(false);
  const releasedBackdropRef = useRef(false);

  const safeReleaseBackdrop = useCallback(() => {
    if (releasedBackdropRef.current) return;
    releasedBackdropRef.current = true;
    releaseBackdrop();
  }, [releaseBackdrop]);

  const finishDismiss = useCallback(() => {
    onDismiss();
  }, [onDismiss]);

  const animateClose = useCallback(() => {
    if (Platform.OS !== "android") {
      onDismiss();
      return;
    }
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    safeReleaseBackdrop();

    if (reducedMotion) {
      onDismiss();
      return;
    }

    progress.set(
      withTiming(
        0,
        {
          duration: SHEET_CLOSE_DURATION,
          easing: SHEET_CLOSE_EASING,
        },
        (finished) => {
          if (finished) {
            scheduleOnRN(finishDismiss);
          }
        },
      ),
    );
  }, [finishDismiss, onDismiss, progress, reducedMotion, safeReleaseBackdrop]);

  useEffect(() => {
    if (closeRef) {
      closeRef.current = animateClose;
    }
    return () => {
      if (closeRef) {
        closeRef.current = null;
      }
    };
  }, [animateClose, closeRef]);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    let raf1 = 0;
    let raf2 = 0;
    let cancelled = false;

    const startOpen = () => {
      if (cancelled) return;
      acquireBackdrop();
      progress.set(
        reducedMotion
          ? 1
          : withTiming(1, {
              duration: SHEET_OPEN_DURATION,
              easing: SHEET_OPEN_EASING,
            }),
      );
    };

    // Start animacji dopiero po pierwszym klatkowym mountcie widoku —
    // zapobiega „zjedzeniu” początku płynnego wysuwania przez renderowanie w trybie dev.
    if (reducedMotion) {
      startOpen();
    } else {
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(startOpen);
      });
    }

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      safeReleaseBackdrop();
    };
  }, [acquireBackdrop, progress, reducedMotion, safeReleaseBackdrop]);

  useEffect(() => {
    if (Platform.OS !== "android" || disableBackDismiss) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      animateClose();
      return true;
    });
    return () => sub.remove();
  }, [animateClose, disableBackDismiss]);

  const handleDragUpdate = useCallback(
    (translationY: number) => {
      setBackdropDragRatio(1 - translationY / (SCREEN_HEIGHT * 0.45));
    },
    [setBackdropDragRatio],
  );

  const grabberPan = usePanGesture({
    activeOffsetY: 8,
    onUpdate: (e) => {
      "worklet";
      const clamped = Math.max(0, e.translationY);
      dragY.set(clamped);
      scheduleOnRN(handleDragUpdate, clamped);
    },
    onDeactivate: (e) => {
      "worklet";
      const shouldDismiss =
        e.translationY > DISMISS_DRAG_THRESHOLD || e.velocityY > DISMISS_VELOCITY_THRESHOLD;
      if (shouldDismiss) {
        scheduleOnRN(animateClose);
      } else {
        dragY.set(withSpring(0, { damping: 24, stiffness: 260 }));
        scheduleOnRN(restoreBackdrop);
      }
    },
  });

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [0, 1], [0, 1], Extrapolation.CLAMP),
  }));

  const cardStyle = useAnimatedStyle(() => {
    const p = progress.get();
    const enterTranslateY = interpolate(p, [0, 1], [SCREEN_HEIGHT, 0], Extrapolation.CLAMP);
    const enterScale = interpolate(p, [0, 1], [0.97, 1], Extrapolation.CLAMP);
    return {
      transform: [{ translateY: enterTranslateY + dragY.get() }, { scale: enterScale }],
    };
  });

  if (Platform.OS !== "android") {
    return <>{children}</>;
  }

  const topOffset = Math.max(insets.top, 20) + 18;
  const navBarHeight = insets.bottom;

  return (
    <View style={styles.root}>
      {/* Przyciemnione tło wokół karty — kończy się nad paskiem nawigacji Androida */}
      <Animated.View style={[styles.backdrop, { bottom: navBarHeight }, backdropStyle]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={animateClose} />
      </Animated.View>

      {/* Unosząca się karta: więcej przestrzeni u góry, lekko węższa po bokach, zakotwiczona nad paskiem systemowym */}
      <Animated.View
        style={[
          styles.card,
          {
            marginTop: topOffset,
            marginBottom: navBarHeight,
          },
          cardStyle,
        ]}
      >
        {children}

        {/* Dedykowany pas uchwytu u góry — jedyny obszar przechwytujący swipe-down,
            dzięki czemu ScrollView wewnątrz karty działa bez żadnego konfliktu. */}
        <GestureDetector gesture={grabberPan}>
          <View style={styles.grabberZone}>
            <View
              style={[
                styles.grabberPill,
                grabberTone === "dark" ? styles.grabberDark : styles.grabberLight,
              ]}
            />
          </View>
        </GestureDetector>
      </Animated.View>

      {/* W pełni białe tło pod przyciskami systemowymi Androida (bez półprzezroczystości edge-to-edge) */}
      {navBarHeight > 0 && (
        <View style={[styles.androidNavBarBg, { height: navBarHeight }]} pointerEvents="none" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "transparent",
  },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(24, 34, 47, 0.45)",
  },
  card: {
    flex: 1,
    marginHorizontal: 14,
    marginBottom: 0,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    backgroundColor: "#18222f",
    overflow: "hidden",
    elevation: 18,
  },
  grabberZone: {
    position: "absolute",
    top: 0,
    left: 48,
    right: 48,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 30,
  },
  grabberPill: {
    width: 38,
    height: 4,
    borderRadius: 2,
  },
  grabberLight: {
    backgroundColor: "rgba(255, 255, 255, 0.88)",
    shadowColor: "#18222f",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.4,
    shadowRadius: 2,
    elevation: 4,
  },
  grabberDark: {
    backgroundColor: "rgba(24, 34, 47, 0.28)",
  },
  androidNavBarBg: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "#ffffff",
    zIndex: 40,
  },
});
