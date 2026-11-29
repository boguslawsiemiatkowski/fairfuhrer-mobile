import { useCallback, useEffect } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  useWindowDimensions,
} from "react-native";
import { Image } from "expo-image";
import { useRouter, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  FadeInDown,
  FadeOutDown,
  useReducedMotion,
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  clamp,
  interpolate,
  Extrapolation,
} from "react-native-reanimated";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import { scheduleOnRN } from "react-native-worklets";
import Svg, { Path, Polygon, Rect } from "react-native-svg";
import {
  usePlaylistStore,
  selectCurrentPlace,
  selectIsPlaylistActive,
} from "@/stores/playlistStore";
import { getMainImageUrl } from "@/lib/mediaUrls";
import { resolveMediaUri } from "@/lib/mediaCache";
import { triggerSelectionHaptic } from "@/lib/haptics";

// ─── Layout constants ───────────────────────────────────────────────────────
// Musi być zsynchronizowane z app/(tabs)/_layout.tsx:
//   height: 60 + Math.max(insets.bottom, 16)
// MiniPlayer siedzi NAD tab-barem, więc jego bottom = wysokość tab-bara.
const TAB_BAR_BASE_HEIGHT = 60;
const TAB_BAR_MIN_BOTTOM_PADDING = 16;

// Stała wysokość paska MiniPlayera (44px miniatura + 2×8px paddingVertical + 1px borderTop).
// Eksportowana do app/(tabs)/_layout.tsx, gdzie `sceneStyle` dodaje `paddingBottom: MINI_PLAYER_HEIGHT`,
// aby MiniPlayer nigdy nie zasłaniał dolnego paska kategorii (`KategorieBar`) na Liste i Karte.
export const MINI_PLAYER_HEIGHT = 61;

// ─── Ikony (spójne z AudioPlayer.tsx) ───────────────────────────────────────

function PlayIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Polygon points="9.5,7.5 16.5,12 9.5,16.5" fill="#fff" />
    </Svg>
  );
}

function PauseIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Rect x="9" y="7.5" width="2.5" height="9" fill="#fff" rx="0.5" />
      <Rect x="12.5" y="7.5" width="2.5" height="9" fill="#fff" rx="0.5" />
    </Svg>
  );
}

function NextIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      <Polygon points="7,6 15,12 7,18" fill="#fff" />
      <Rect x="15.5" y="6" width="2" height="12" fill="#fff" />
    </Svg>
  );
}

function CloseIcon() {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
      <Path
        d="M18 6L6 18M6 6l12 12"
        stroke="rgba(255,255,255,0.78)"
        strokeWidth={2.2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

const EQ_BAR_1 = {
  from: { transform: [{ scaleY: 0.35 }] },
  to: { transform: [{ scaleY: 1 }] },
} as const;

const EQ_BAR_2 = {
  from: { transform: [{ scaleY: 1 }] },
  to: { transform: [{ scaleY: 0.3 }] },
} as const;

const EQ_BAR_3 = {
  from: { transform: [{ scaleY: 0.5 }] },
  to: { transform: [{ scaleY: 0.95 }] },
} as const;

function EqualizerIndicator({ isPlaying }: { isPlaying: boolean }) {
  const reduceMotion = useReducedMotion();
  const playState = isPlaying && !reduceMotion ? "running" : "paused";
  return (
    <View style={styles.eqWrap}>
      <Animated.View
        style={[
          styles.eqBar,
          {
            animationName: EQ_BAR_1,
            animationDuration: 420,
            animationIterationCount: "infinite",
            animationDirection: "alternate",
            animationTimingFunction: "ease-in-out",
            animationPlayState: playState,
          },
        ]}
      />
      <Animated.View
        style={[
          styles.eqBar,
          {
            animationName: EQ_BAR_2,
            animationDuration: 560,
            animationIterationCount: "infinite",
            animationDirection: "alternate",
            animationTimingFunction: "ease-in-out",
            animationPlayState: playState,
          },
        ]}
      />
      <Animated.View
        style={[
          styles.eqBar,
          {
            animationName: EQ_BAR_3,
            animationDuration: 480,
            animationIterationCount: "infinite",
            animationDirection: "alternate",
            animationTimingFunction: "ease-in-out",
            animationPlayState: playState,
          },
        ]}
      />
    </View>
  );
}

// ─── MiniPlayer ─────────────────────────────────────────────────────────────
//
// Persistent bar renderowany w root layoucie NAD tab-barem. Widoczny tylko gdy
// playlista aktywna (queue.length > 0). Tap otwiera pełnoekranowy player.

// MiniPlayer jest pokazywany TYLKO na ekranach tabów. Modalne ekrany
// (place/[id], player, custom-paywall, auth-modal) same się prezentują
// full-screen, MiniPlayer za ich modalem byłby niewidoczny i i tak nie
// można by go tapnąć.
const TAB_ROUTES = new Set([
  "/",
  "/karte",
  "/liste",
  "/tour",
  "/profil",
  "/(tabs)",
  "/(tabs)/karte",
  "/(tabs)/tour",
  "/(tabs)/profil",
]);

const MINI_PLAYER_ENTER = FadeInDown.duration(220);
const MINI_PLAYER_EXIT = FadeOutDown.duration(180);

export default function MiniPlayer() {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const isActive = usePlaylistStore(selectIsPlaylistActive);
  const currentPlace = usePlaylistStore(selectCurrentPlace);
  const isPlaying = usePlaylistStore((s) => s.isPlaying);
  const togglePlay = usePlaylistStore((s) => s.togglePlay);
  const next = usePlaylistStore((s) => s.next);
  const stop = usePlaylistStore((s) => s.stop);
  const queueLength = usePlaylistStore((s) => s.queue.length);
  const currentIndex = usePlaylistStore((s) => s.currentIndex);

  const translateX = useSharedValue(0);

  // Widoczny tylko na tabach — modalne ekrany zasłaniają MiniPlayera całkowicie.
  const showOnThisRoute = TAB_ROUTES.has(pathname);
  const isVisible = isActive && currentPlace !== null && showOnThisRoute;

  useEffect(() => {
    if (isVisible) {
      translateX.set(0);
    }
  }, [isVisible, currentPlace?.id, translateX]);

  const handleDismiss = useCallback(() => {
    triggerSelectionHaptic();
    stop();
  }, [stop]);

  // Gest przesunięcia w prawo (swipe-to-dismiss) na wątku UI
  const panGesture = usePanGesture({
    enabled: isVisible,
    activeOffsetX: 12,
    failOffsetY: [-18, 18],
    onUpdate: (e) => {
      "worklet";
      translateX.set(clamp(e.translationX, 0, screenWidth));
    },
    onDeactivate: (e) => {
      "worklet";
      if (e.translationX > screenWidth * 0.28 || e.velocityX > 550) {
        translateX.set(
          withTiming(screenWidth, { duration: 160 }, (finished) => {
            if (finished) {
              scheduleOnRN(handleDismiss);
            }
          }),
        );
      } else {
        translateX.set(
          withSpring(0, {
            damping: 26,
            stiffness: 260,
            mass: 0.9,
            velocity: e.velocityX,
            overshootClamping: true,
          }),
        );
      }
    },
  });

  const swipeAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.get() }],
    opacity: interpolate(translateX.get(), [0, screenWidth * 0.85], [1, 0.25], Extrapolation.CLAMP),
  }));

  if (!isVisible || !currentPlace) return null;

  // Wysokość tab-bara — musi zgadzać się z (tabs)/_layout.tsx:
  //   height: 60 + Math.max(insets.bottom, 16)
  // MiniPlayer siedzi tuż nad tab-barem.
  const tabBarHeight = TAB_BAR_BASE_HEIGHT + Math.max(insets.bottom, TAB_BAR_MIN_BOTTOM_PADDING);

  const imageUrl = resolveMediaUri(getMainImageUrl(currentPlace), "image");

  return (
    <GestureDetector gesture={panGesture}>
      <Animated.View
        entering={MINI_PLAYER_ENTER}
        exiting={MINI_PLAYER_EXIT}
        style={[
          styles.wrapper,
          {
            bottom: tabBarHeight,
            // Na Androidzie dodać cień żeby MiniPlayer nie zlał się z tab-barem
            ...(Platform.OS === "android" ? { elevation: 8 } : {}),
          },
        ]}
      >
        <Animated.View style={[styles.swipeLayer, swipeAnimatedStyle]}>
          <TouchableOpacity
            activeOpacity={0.9}
            style={styles.container}
            onPress={() => router.navigate("/player")}
          >
            {imageUrl ? (
              <Image
                source={{ uri: imageUrl }}
                recyclingKey={String(currentPlace.id)}
                style={styles.thumb}
                contentFit="cover"
                transition={120}
                cachePolicy="memory-disk"
              />
            ) : (
              <View style={[styles.thumb, styles.thumbPlaceholder]} />
            )}

            <View style={styles.info}>
              <View style={styles.titleRow}>
                <EqualizerIndicator isPlaying={isPlaying} />
                <Text style={styles.title} numberOfLines={1}>
                  {currentPlace.Name}
                </Text>
              </View>
              <Text style={styles.subtitle} numberOfLines={1}>
                {currentIndex + 1} / {queueLength}
                {currentPlace.Stadt ? ` · ${currentPlace.Stadt}` : ""}
              </Text>
            </View>

            <TouchableOpacity
              onPress={(e) => {
                e.stopPropagation();
                togglePlay();
              }}
              style={styles.controlBtn}
              hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
            >
              {isPlaying ? <PauseIcon /> : <PlayIcon />}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={(e) => {
                e.stopPropagation();
                next();
              }}
              style={styles.controlBtn}
              hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
            >
              <NextIcon />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={(e) => {
                e.stopPropagation();
                handleDismiss();
              }}
              style={styles.closeBtn}
              hitSlop={{ top: 12, bottom: 12, left: 8, right: 12 }}
              accessibilityRole="button"
              accessibilityLabel="Player schließen"
            >
              <CloseIcon />
            </TouchableOpacity>
          </TouchableOpacity>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    // Position absolute — nad tab-barem, a dzięki sceneStyle.paddingBottom w (tabs)/_layout.tsx
    // nie zasłania KategorieBar ani treści zakładek.
    position: "absolute",
    left: 0,
    right: 0,
    height: MINI_PLAYER_HEIGHT,
  },
  swipeLayer: {
    flex: 1,
    backgroundColor: "#18222F",
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.06)",
    // iOS cień
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  container: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  thumb: {
    width: 44,
    height: 44,
    borderRadius: 6,
    backgroundColor: "#333",
  },
  thumbPlaceholder: {
    backgroundColor: "#333",
  },
  info: {
    flex: 1,
    minWidth: 0,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  eqWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    height: 12,
  },
  eqBar: {
    width: 2.5,
    height: 12,
    borderRadius: 1.5,
    backgroundColor: "#fc6c14",
  },
  title: {
    flex: 1,
    color: "#fff",
    fontSize: 14,
    fontWeight: "600",
    fontFamily: "FiraSansCondensed_600SemiBold",
  },
  subtitle: {
    color: "#bbb",
    fontSize: 12,
    marginTop: 2,
    fontFamily: "FiraSansCondensed_400Regular",
  },
  controlBtn: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 19,
    backgroundColor: "rgba(252,108,20,0.9)",
  },
  closeBtn: {
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 15,
    backgroundColor: "rgba(255,255,255,0.1)",
  },
});
