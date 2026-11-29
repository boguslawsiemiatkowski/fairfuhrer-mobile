import { View, Text, TouchableOpacity, StyleSheet, Platform } from "react-native";
import { Image } from "expo-image";
import { useRouter, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeInDown, FadeOutDown, useReducedMotion } from "react-native-reanimated";
import Svg, { Polygon, Rect } from "react-native-svg";
import {
  usePlaylistStore,
  selectCurrentPlace,
  selectIsPlaylistActive,
} from "@/stores/playlistStore";
import { getMainImageUrl } from "@/lib/mediaUrls";
import { resolveMediaUri } from "@/lib/mediaCache";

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
  const isActive = usePlaylistStore(selectIsPlaylistActive);
  const currentPlace = usePlaylistStore(selectCurrentPlace);
  const isPlaying = usePlaylistStore((s) => s.isPlaying);
  const togglePlay = usePlaylistStore((s) => s.togglePlay);
  const next = usePlaylistStore((s) => s.next);
  const queueLength = usePlaylistStore((s) => s.queue.length);
  const currentIndex = usePlaylistStore((s) => s.currentIndex);

  // Widoczny tylko na tabach — modalne ekrany zasłaniają MiniPlayera całkowicie.
  const showOnThisRoute = TAB_ROUTES.has(pathname);
  if (!isActive || !currentPlace || !showOnThisRoute) return null;

  // Wysokość tab-bara — musi zgadzać się z (tabs)/_layout.tsx:
  //   height: 60 + Math.max(insets.bottom, 16)
  // MiniPlayer siedzi tuż nad tab-barem.
  const tabBarHeight = TAB_BAR_BASE_HEIGHT + Math.max(insets.bottom, TAB_BAR_MIN_BOTTOM_PADDING);

  const imageUrl = resolveMediaUri(getMainImageUrl(currentPlace), "image");

  return (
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
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          {isPlaying ? <PauseIcon /> : <PlayIcon />}
        </TouchableOpacity>

        <TouchableOpacity
          onPress={(e) => {
            e.stopPropagation();
            next();
          }}
          style={styles.controlBtn}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <NextIcon />
        </TouchableOpacity>
      </TouchableOpacity>
    </Animated.View>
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
    gap: 12,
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
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    backgroundColor: "rgba(252,108,20,0.9)",
  },
});
