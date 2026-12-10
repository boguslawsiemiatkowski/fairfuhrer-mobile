import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  useWindowDimensions,
  BackHandler,
  ActivityIndicator,
  Platform,
} from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { StatusBar } from "expo-status-bar";
import * as Sentry from "@sentry/react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
} from "react-native-reanimated";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import { scheduleOnRN } from "react-native-worklets";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Line, Path, Polyline } from "react-native-svg";

import { AudioPlayer } from "@/components/AudioPlayer";
import { CategoryIcon, categoryColorFor } from "@/components/CategoryIcon";
import { ModalSheetFrame } from "@/components/ModalSheetFrame";
import { RoutePlannerCard } from "@/components/RoutePlannerCard";
import { DescriptionSkeleton } from "@/components/SkeletonLoader";
import { usePlacesStore } from "@/stores/placesStore";
import { useRouteStore } from "@/stores/routeStore";
import { useAuth } from "@/context/AuthContext";
import { getMainImageUrl, getAudioUrl, getGalleryUrls } from "@/lib/mediaUrls";
import { resolveMediaUri } from "@/lib/mediaCache";
import { openExternalUrl } from "@/lib/openExternalUrl";

import type { DirectusKategorie, DirectusOrte } from "@/types";

const SCREEN_WIDTH = Dimensions.get("window").width;
// Na Androidzie ModalSheetFrame ma marginHorizontal: 14 (28px łącznie), więc szerokość
// treści wewnątrz styles.body (paddingHorizontal: 20 → 40px) jest mniejsza o 28px.
const SHEET_HORIZONTAL_MARGIN = Platform.OS === "android" ? 28 : 0;
const BODY_CONTENT_WIDTH = SCREEN_WIDTH - SHEET_HORIZONTAL_MARGIN - 40;
// 2 kolumny z zapasem 2px, aby kafelki nigdy nie zawijały się do 1 kolumny na różnych DPI.
const GALLERY_IMAGE_SIZE = Math.floor((BODY_CONTENT_WIDTH - 12) / 2);
const ZERT_CARD_WIDTH = Math.floor((BODY_CONTENT_WIDTH - 14) / 2);
const IMAGE_HEIGHT = 250;

const DIRECTUS_URL = process.env.EXPO_PUBLIC_DIRECTUS_URL ?? "";

// ── Helpers ───────────────────────────────────────────────────────────────────

function getCategories(place: DirectusOrte): DirectusKategorie[] {
  if (!place.Kategorie) return [];
  return place.Kategorie.map((k) => k.Kategorie_id).filter(Boolean) as DirectusKategorie[];
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&rsquo;/g, "\u2019")
    .replace(/&lsquo;/g, "\u2018")
    .replace(/&rdquo;/g, "\u201D")
    .replace(/&ldquo;/g, "\u201C")
    .replace(/&bdquo;/g, "\u201E")
    .replace(/&sbquo;/g, "\u201A")
    .replace(/&ndash;/g, "\u2013")
    .replace(/&mdash;/g, "\u2014")
    .replace(/&hellip;/g, "\u2026")
    .replace(/&euro;/g, "\u20AC")
    .replace(/&times;/g, "\u00D7")
    .replace(/&copy;/g, "\u00A9")
    .replace(/&reg;/g, "\u00AE")
    .replace(/&trade;/g, "\u2122")
    .replace(/&laquo;/g, "\u00AB")
    .replace(/&raquo;/g, "\u00BB")
    .replace(/&auml;/g, "ä")
    .replace(/&ouml;/g, "ö")
    .replace(/&uuml;/g, "ü")
    .replace(/&Auml;/g, "Ä")
    .replace(/&Ouml;/g, "Ö")
    .replace(/&Uuml;/g, "Ü")
    .replace(/&szlig;/g, "ß")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

interface RichBlock {
  type: "heading" | "list-item" | "paragraph";
  text: string;
}

/**
 * Zamienia HTML z Directus/Worda na uporządkowane bloki tekstu (akapity, nagłówki, listy),
 * dzięki czemu opis na ekranie Audiopinu ma czytelne odstępy i wypunktowania jak na Webie.
 */
function parseDescriptionBlocks(html: string): RichBlock[] {
  const normalized = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(h[1-6])[^>]*>([\s\S]*?)<\/\1>/gi, "\n@@H@@$2\n")
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "\n@@LI@@$1\n")
    .replace(/<\/(p|div|ul|ol|blockquote)[^>]*>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n");

  const rawLines = normalized.split(/\n+/);
  const blocks: RichBlock[] = [];

  for (const raw of rawLines) {
    let kind: RichBlock["type"] = "paragraph";
    let content = raw;

    if (content.startsWith("@@H@@")) {
      kind = "heading";
      content = content.slice(5);
    } else if (content.startsWith("@@LI@@")) {
      kind = "list-item";
      content = content.slice(6);
    }

    const stripped = decodeHtmlEntities(content.replace(/<[^>]+>/g, ""))
      .replace(/\s+/g, " ")
      .trim();

    if (!stripped) continue;

    // Obsługa ręcznych punktorów z Worda (np. "• tekst" lub "· tekst")
    if (kind === "paragraph" && /^[•·▪◦]\s*/.test(stripped)) {
      const cleaned = stripped.replace(/^[•·▪◦]\s*/, "").trim();
      if (cleaned) {
        blocks.push({ type: "list-item", text: cleaned });
      }
      continue;
    }

    blocks.push({ type: kind, text: stripped });
  }

  return blocks;
}

/** Odległość w metrach między dwoma punktami [lon, lat] (wzór Haversine). */
function distanceInMeters(a: [number, number], b: [number, number]): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);

  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLon * sinLon;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${Math.max(50, Math.round(meters / 10) * 10)} m`;
  }
  const km = meters / 1000;
  return `${km < 10 ? km.toFixed(1).replace(".", ",") : Math.round(km)} km`;
}

// ── Ikony SVG (Studio) ────────────────────────────────────────────────────────

function CloseIcon({ color = "#18222f", size = 18 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="18" y1="6" x2="6" y2="18" stroke={color} strokeWidth="2.5" strokeLinecap="round" />
      <Line x1="6" y1="6" x2="18" y2="18" stroke={color} strokeWidth="2.5" strokeLinecap="round" />
    </Svg>
  );
}

function PhoneSvgIcon({ color = "#ffffff", size = 15 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function ExternalLinkSvgIcon({ color = "#ffffff", size = 15 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Polyline
        points="15 3 21 3 21 9"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Line x1="10" y1="14" x2="21" y2="3" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </Svg>
  );
}

function ArrowRightSvgIcon({ color = "#fc6c14", size = 18 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Line x1="5" y1="12" x2="19" y2="12" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
      <Polyline
        points="12 5 19 12 12 19"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

// ── Fullscreen Gallery Viewer ─────────────────────────────────────────────────

interface GalleryViewerProps {
  images: { key: string; uri: string }[];
  initialIndex: number;
  onClose: () => void;
}

function GalleryViewer({ images, initialIndex, onClose }: GalleryViewerProps) {
  const insets = useSafeAreaInsets();
  const { width: winWidth, height: winHeight } = useWindowDimensions();
  const [boxSize, setBoxSize] = useState({ width: winWidth, height: winHeight });
  const [currentIndex, setCurrentIndex] = useState(
    Math.max(0, Math.min(initialIndex, images.length - 1)),
  );
  const translateX = useSharedValue(0);
  const incomingOffsetRef = useRef<number | null>(null);

  // Obsługa sprzętowego przycisku/gestu „Wstecz” na Androidzie:
  // zamiast zamykać cały ekran audiopinu (place/[id]), zamyka wyłącznie pełnoekranową galerię.
  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose]);

  // Po zmianie indeksu płynnie wjeżdżamy nowym zdjęciem bez mignięcia starego po drugiej stronie.
  useEffect(() => {
    const incoming = incomingOffsetRef.current;
    if (incoming !== null) {
      incomingOffsetRef.current = null;
      translateX.set(incoming);
      translateX.set(withTiming(0, { duration: 180 }));
    }
  }, [currentIndex, translateX]);

  const commitTransition = useCallback((nextIndex: number, incomingOffset: number) => {
    incomingOffsetRef.current = incomingOffset;
    setCurrentIndex(nextIndex);
  }, []);

  const goTo = useCallback(
    (nextIndex: number) => {
      if (nextIndex < 0 || nextIndex >= images.length || nextIndex === currentIndex) return;
      const direction = nextIndex > currentIndex ? -1 : 1;
      const slideDist = boxSize.width;
      translateX.set(
        withTiming(direction * slideDist, { duration: 160 }, (finished) => {
          if (finished) {
            scheduleOnRN(commitTransition, nextIndex, -direction * slideDist);
          }
        }),
      );
    },
    [boxSize.width, commitTransition, currentIndex, images.length, translateX],
  );

  const safeIndex = Math.max(0, Math.min(currentIndex, images.length - 1));
  const currentUri = images[safeIndex].uri;
  const lastIndex = images.length - 1;

  const panGesture = usePanGesture({
    activeOffsetX: [-12, 12],
    failOffsetY: [-25, 25],
    onUpdate: (e) => {
      "worklet";
      // Lekki opór na pierwszym i ostatnim zdjęciu (rubber-band effect)
      const isAtFirst = safeIndex === 0 && e.translationX > 0;
      const isAtLast = safeIndex === lastIndex && e.translationX < 0;
      translateX.set(isAtFirst || isAtLast ? e.translationX * 0.28 : e.translationX);
    },
    onDeactivate: (e) => {
      "worklet";
      if ((e.translationX < -50 || e.velocityX < -500) && safeIndex < lastIndex) {
        scheduleOnRN(goTo, safeIndex + 1);
      } else if ((e.translationX > 50 || e.velocityX > 500) && safeIndex > 0) {
        scheduleOnRN(goTo, safeIndex - 1);
      } else {
        translateX.set(
          withSpring(0, {
            damping: 24,
            stiffness: 240,
            mass: 0.8,
            velocity: e.velocityX,
          }),
        );
      }
    },
  });

  const imageAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.get() }],
  }));

  return (
    <GestureDetector gesture={panGesture}>
      <View
        style={galleryStyles.overlay}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          if (width > 0 && height > 0) {
            setBoxSize((prev) =>
              prev.width === width && prev.height === height ? prev : { width, height },
            );
          }
        }}
      >
        {/* Tapnięcie w przyciemnioną przestrzeń wokół zdjęcia zamyka galerię */}
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onClose}
          accessibilityLabel="Galerie schließen"
        />
        <Animated.View
          pointerEvents="box-none"
          style={[
            galleryStyles.imageWrapper,
            { width: boxSize.width, height: boxSize.height },
            imageAnimatedStyle,
          ]}
        >
          <View style={{ width: boxSize.width - 16, height: boxSize.height * 0.76 }}>
            <Image
              key={currentUri}
              source={{ uri: currentUri }}
              style={galleryStyles.fullImage}
              contentFit="contain"
              transition={120}
              cachePolicy="memory-disk"
            />
          </View>
        </Animated.View>
        <TouchableOpacity
          style={[galleryStyles.closeBtn, { top: 16 }]}
          onPress={onClose}
          activeOpacity={0.85}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <CloseIcon color="#18222f" size={18} />
        </TouchableOpacity>
        {safeIndex > 0 && (
          <TouchableOpacity
            style={[galleryStyles.arrowBtn, galleryStyles.arrowLeft]}
            onPress={() => goTo(safeIndex - 1)}
            activeOpacity={0.7}
          >
            <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
              <Line
                x1="15"
                y1="6"
                x2="9"
                y2="12"
                stroke="#18222f"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <Line
                x1="9"
                y1="12"
                x2="15"
                y2="18"
                stroke="#18222f"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </Svg>
          </TouchableOpacity>
        )}
        {safeIndex < lastIndex && (
          <TouchableOpacity
            style={[galleryStyles.arrowBtn, galleryStyles.arrowRight]}
            onPress={() => goTo(safeIndex + 1)}
            activeOpacity={0.7}
          >
            <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
              <Line
                x1="9"
                y1="6"
                x2="15"
                y2="12"
                stroke="#18222f"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <Line
                x1="15"
                y1="12"
                x2="9"
                y2="18"
                stroke="#18222f"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </Svg>
          </TouchableOpacity>
        )}
        <View style={[galleryStyles.counter, { bottom: Math.max(insets.bottom, 12) + 12 }]}>
          <Text style={galleryStyles.counterText}>
            {safeIndex + 1} / {images.length}
          </Text>
        </View>
      </View>
    </GestureDetector>
  );
}

const galleryStyles = StyleSheet.create({
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(24, 34, 47, 0.96)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 100,
  },
  imageWrapper: {
    justifyContent: "center",
    alignItems: "center",
  },
  fullImage: {
    width: "100%",
    height: "100%",
  },
  closeBtn: {
    position: "absolute",
    right: 16,
    width: 38,
    height: 38,
    backgroundColor: "#ffffff",
    borderWidth: 2,
    borderColor: "#18222f",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  arrowBtn: {
    position: "absolute",
    top: "50%",
    width: 40,
    height: 40,
    backgroundColor: "#ffffff",
    borderWidth: 2,
    borderColor: "#18222f",
    alignItems: "center",
    justifyContent: "center",
    marginTop: -20,
    zIndex: 10,
  },
  arrowLeft: { left: 14 },
  arrowRight: { right: 14 },
  counter: {
    position: "absolute",
    alignSelf: "center",
    backgroundColor: "#18222f",
    borderWidth: 1.5,
    borderColor: "#ffffff",
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  counterText: {
    color: "#ffffff",
    fontFamily: "FiraSansCondensed_600SemiBold",
    fontSize: 13,
    letterSpacing: 0.8,
  },
});

// ── Place Screen (Studio Design) ──────────────────────────────────────────────

export default function PlaceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [galleryIndex, setGalleryIndex] = useState<number | null>(null);
  const paywallShownRef = useRef(false);

  const handleClose = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/(tabs)");
    }
  }, [router]);

  const { isPro } = useAuth();
  const placeIdNum = Number(id);
  const [prevPlaceId, setPrevPlaceId] = useState(placeIdNum);
  if (prevPlaceId !== placeIdNum) {
    setPrevPlaceId(placeIdNum);
    setGalleryIndex(null);
  }
  const place = usePlacesStore((s) => s.placesById.get(placeIdNum));
  const allPlaces = usePlacesStore((s) => s.places);
  const storeStatus = usePlacesStore((s) => s.status);
  const lockedSightsIds = usePlacesStore((s) => s.lockedSightsIds);
  const fetchPlaceDescription = usePlacesStore((s) => s.fetchPlaceDescription);
  const isLocked = !isPro && lockedSightsIds.has(placeIdNum);

  // Deep-link guard: if someone navigates directly to a locked place (e.g.
  // shared URL), show the paywall immediately instead of the detail screen.
  useEffect(() => {
    if (!isLocked || paywallShownRef.current) return;
    paywallShownRef.current = true;
    router.replace("/custom-paywall");
  }, [isLocked, router]);

  // Sentry Breadcrumb dla konkretnego audiopinu (bez PII) — ułatwia diagnostykę,
  // bo w React Navigation dynamiczna trasa raportuje się ogólnie jako "place/[id]".
  useEffect(() => {
    if (!place || isLocked) return;
    Sentry.addBreadcrumb({
      category: "navigation",
      level: "info",
      message: `Viewed place: ${place.Name}`,
      data: {
        placeId: place.id,
        stadt: place.Stadt ?? null,
      },
    });
  }, [place, isLocked]);

  // Pobieranie opisu on-demand (jak w panelu bocznym na Webie) — gdy Vollbeschreibung
  // nie przyszło jeszcze w głównym katalogu, dociągamy je w tle, pokazując elegancki szkielet.
  const rawDescription = place?.Vollbeschreibung;
  const isLoadingDescription = Boolean(place && rawDescription === undefined);

  useEffect(() => {
    if (!place || isLocked || rawDescription !== undefined) return;
    void fetchPlaceDescription(place.id);
  }, [place, isLocked, rawDescription, fetchPlaceDescription]);

  // Bloki tekstu opisu
  const descriptionBlocks = useMemo(
    () => (rawDescription ? parseDescriptionBlocks(rawDescription) : []),
    [rawDescription],
  );

  // Do 3 powiązanych / pobliskich miejsc (najpierw z tego samego miasta, potem najbliższe z okolicy)
  const relatedPlaces = useMemo(() => {
    if (!place?.location?.coordinates) return [];
    const coords = place.location.coordinates;
    const unlocked = allPlaces.filter(
      (p) => p.id !== place.id && p.location?.coordinates && (isPro || !lockedSightsIds.has(p.id)),
    );

    const sameCity = place.Stadt
      ? unlocked
          .filter((p) => p.Stadt === place.Stadt)
          .map((p) => ({
            place: p,
            meters: distanceInMeters(coords, p.location!.coordinates),
          }))
          .sort((a, b) => a.meters - b.meters)
      : [];

    const picked = [...sameCity.slice(0, 3)];
    if (picked.length < 3) {
      const usedIds = new Set([place.id, ...picked.map((r) => r.place.id)]);
      const nearby = unlocked
        .filter((p) => !usedIds.has(p.id))
        .map((p) => ({
          place: p,
          meters: distanceInMeters(coords, p.location!.coordinates),
        }))
        .sort((a, b) => a.meters - b.meters)
        .slice(0, 3 - picked.length);
      picked.push(...nearby);
    }

    return picked;
  }, [place, allPlaces, isPro, lockedSightsIds]);

  if (!place) {
    // Gdy użytkownik wejdzie z deep linka (np. fairfuehrer://place/123) zanim katalog
    // zdąży się załadować, pokazujemy stan ładowania zamiast fałszywego "Ort nicht gefunden."
    if (storeStatus === "loading" || storeStatus === "idle") {
      return (
        <View style={styles.notFound}>
          <ActivityIndicator size="large" color="#fc6c14" />
        </View>
      );
    }
    return (
      <View style={styles.notFound}>
        <Text style={styles.notFoundText}>Ort nicht gefunden.</Text>
        <TouchableOpacity onPress={handleClose} style={styles.backBtn}>
          <Text style={styles.backBtnText}>Zurück</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // While paywall is being shown for a locked place, render nothing.
  if (isLocked) return null;

  const imageUrl = resolveMediaUri(getMainImageUrl(place), "image");
  const audioUrl = resolveMediaUri(getAudioUrl(place), "audio");
  const categories = getCategories(place);
  const firstCategory = categories[0];
  const headerColor = categoryColorFor(firstCategory);

  const galleryImages = getGalleryUrls(place).map((url) => ({
    key: url,
    uri: resolveMediaUri(url, "image") ?? url,
  }));

  return (
    <ModalSheetFrame
      onDismiss={handleClose}
      grabberTone="light"
      disableBackDismiss={galleryIndex !== null}
    >
      <View style={styles.container}>
        <StatusBar style="light" hidden={galleryIndex !== null} animated />

        {/* ── ScrollView (cała strona przewija się spójnie jak na Webie; key={place.id} resetuje scroll przy przejściu do innego pinu) ── */}
        <KeyboardAwareScrollView
          key={place.id}
          bottomOffset={24}
          style={styles.scroll}
          contentContainerStyle={{ flexGrow: 1 }}
          showsVerticalScrollIndicator={false}
          bounces={false}
          overScrollMode="never"
          keyboardShouldPersistTaps="handled"
        >
          {/* 1. Zdjęcie główne (poza galerią) */}
          {imageUrl && (
            <View style={styles.mainImageSection}>
              <Image
                source={{ uri: imageUrl }}
                style={styles.mainImage}
                contentFit="cover"
                transition={150}
                cachePolicy="memory-disk"
              />
            </View>
          )}

          {/* 2. Kolorowy nagłówek w barwie kategorii (Studio Header — jak na Webie) */}
          <View
            style={[
              styles.placeHeader,
              {
                backgroundColor: headerColor,
                marginTop: imageUrl ? -1 : 0,
                paddingTop: imageUrl ? 24 : 32,
              },
            ]}
          >
            {/* Odznaki kategorii z ikoną */}
            {categories.length > 0 && (
              <View style={styles.categoryBadges}>
                {categories.map((cat) => (
                  <View key={cat.id} style={styles.categoryBadge}>
                    <CategoryIcon
                      categoryId={cat.id}
                      color="rgba(255,255,255,0.22)"
                      strokeColor="#fff"
                      size={24}
                    />
                    <Text style={styles.categoryBadgeText}>{cat.Name}</Text>
                  </View>
                ))}
              </View>
            )}

            {/* Tytuł miejsca */}
            <Text style={styles.placeName}>{place.Name}</Text>

            {/* Adres i miasto */}
            {(place.Adresse || place.Stadt) && (
              <Text style={styles.placeAddress}>
                {place.Adresse}
                {place.Adresse && place.Stadt ? "\n" : ""}
                {place.Stadt}
                {place.Land ? `, ${place.Land}` : ""}
              </Text>
            )}

            {/* Pigułki kontaktu: Telefon + Strona WWW */}
            {(place.Telefon || place.Link_URL) && (
              <View style={styles.contactRow}>
                {place.Telefon ? (
                  <TouchableOpacity
                    style={styles.contactPill}
                    onPress={() =>
                      openExternalUrl(
                        `tel:${place.Telefon?.replace(/\s+/g, "")}`,
                        "Auf diesem Gerät können keine Anrufe getätigt werden.",
                      )
                    }
                    activeOpacity={0.8}
                  >
                    <PhoneSvgIcon color="#ffffff" size={14} />
                    <Text style={styles.contactPillText}>{place.Telefon}</Text>
                  </TouchableOpacity>
                ) : null}

                {place.Link_URL ? (
                  <TouchableOpacity
                    style={styles.contactPill}
                    onPress={() =>
                      place.Link_URL &&
                      openExternalUrl(place.Link_URL, "Die Website ist derzeit nicht erreichbar.")
                    }
                    activeOpacity={0.8}
                  >
                    <ExternalLinkSvgIcon color="#ffffff" size={14} />
                    <Text style={styles.contactPillText} numberOfLines={1}>
                      {place.Link_Text || "Website besuchen"}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            )}

            {/* Zintegrowany odtwarzacz Audio w nagłówku kategorii */}
            {audioUrl && (
              <View style={styles.audioPlayerWrap}>
                <AudioPlayer src={audioUrl} />
              </View>
            )}
          </View>

          {/* 3. Treść główna na tle Studio (#f8f8ff) */}
          <View style={[styles.body, { paddingBottom: insets.bottom + 36 }]}>
            {/* Sformatowany opis lub estetyczny szkielet ładowania tekstu (jak w panelu na Webie) */}
            {isLoadingDescription ? (
              <View style={styles.infoSection}>
                <DescriptionSkeleton />
              </View>
            ) : (
              descriptionBlocks.length > 0 && (
                <View style={styles.infoSection}>
                  {descriptionBlocks.map((block, idx) => {
                    if (block.type === "heading") {
                      return (
                        <Text key={idx} style={styles.descHeading}>
                          {block.text}
                        </Text>
                      );
                    }
                    if (block.type === "list-item") {
                      return (
                        <View key={idx} style={styles.descListRow}>
                          <Text style={styles.descBullet}>•</Text>
                          <Text style={styles.descListText}>{block.text}</Text>
                        </View>
                      );
                    }
                    return (
                      <Text
                        key={idx}
                        style={[
                          styles.descriptionParagraph,
                          idx === descriptionBlocks.length - 1 && { marginBottom: 0 },
                        ]}
                      >
                        {block.text}
                      </Text>
                    );
                  })}
                </View>
              )
            )}

            {/* Certyfikaty i odznaki zrównoważonego rozwoju */}
            {place.Zertifizierungen && place.Zertifizierungen.length > 0 && (
              <View style={styles.infoSection}>
                <Text style={styles.sectionTitle}>Zertifizierungen & Labels</Text>
                <View style={styles.zertGrid}>
                  {place.Zertifizierungen.map((z) => {
                    const item = z.Zertifizierungen_id;
                    if (!item) return null;
                    return (
                      <View key={item.id} style={styles.zertCard}>
                        {item.Image ? (
                          <Image
                            source={{
                              uri:
                                resolveMediaUri(`${DIRECTUS_URL}/assets/${item.Image}`, "image") ??
                                `${DIRECTUS_URL}/assets/${item.Image}`,
                            }}
                            style={styles.zertLogo}
                            contentFit="contain"
                            cachePolicy="memory-disk"
                          />
                        ) : null}
                        <Text style={styles.zertName} numberOfLines={2}>
                          {item.Name}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Galeria zdjęć w ramkach Studio */}
            {galleryImages.length > 0 && (
              <View style={styles.infoSection}>
                <Text style={styles.sectionTitle}>Bildergalerie</Text>
                <View style={styles.gallery}>
                  {galleryImages.map(({ key, uri }, index) => (
                    <TouchableOpacity
                      key={key}
                      onPress={() => setGalleryIndex(index)}
                      activeOpacity={0.85}
                      style={styles.galleryItemWrap}
                    >
                      <Image
                        source={{ uri }}
                        style={styles.galleryImage}
                        contentFit="cover"
                        transition={150}
                        cachePolicy="memory-disk"
                      />
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {/* Sekcja „Lage & Routenplaner” — w 100% wewnątrz aplikacji (Mapbox) */}
            {(place.location?.coordinates || place.Adresse) && (
              <View style={styles.infoSection}>
                <Text style={styles.sectionTitle}>Lage & Routenplaner</Text>
                <RoutePlannerCard
                  place={place}
                  firstCategory={firstCategory}
                  headerColor={headerColor}
                  onOpenOnMap={() => {
                    router.dismissTo("/(tabs)/karte");
                  }}
                />
              </View>
            )}

            {/* Sekcja „Weitere Orte” (jak na Webie) */}
            {relatedPlaces.length > 0 && (
              <View style={styles.infoSection}>
                <Text style={styles.sectionTitle}>
                  {place.Stadt ? `Weitere Orte in ${place.Stadt}` : "Weitere Orte in der Nähe"}
                </Text>
                <View style={styles.relatedList}>
                  {relatedPlaces.map(({ place: other, meters }) => {
                    const otherCats = getCategories(other);
                    const otherCat = otherCats[0];
                    return (
                      <TouchableOpacity
                        key={other.id}
                        style={styles.relatedCard}
                        onPress={() => {
                          if (other.location?.coordinates) {
                            useRouteStore
                              .getState()
                              .focusMapOnCoords(other.location.coordinates, 16, other.id);
                          } else {
                            useRouteStore.getState().setSelectedPlaceId(other.id);
                          }
                          router.replace(`/place/${other.id}`);
                        }}
                        activeOpacity={0.85}
                      >
                        <CategoryIcon
                          categoryId={otherCat?.id ?? null}
                          color={categoryColorFor(otherCat)}
                          strokeColor="#fff"
                          size={36}
                        />
                        <View style={styles.relatedCardBody}>
                          <Text style={styles.relatedCardName} numberOfLines={1}>
                            {other.Name}
                          </Text>
                          <Text style={styles.relatedCardMeta} numberOfLines={1}>
                            {[otherCat?.Name, other.Stadt, formatDistance(meters)]
                              .filter(Boolean)
                              .join(" · ")}
                          </Text>
                        </View>
                        <ArrowRightSvgIcon color="#fc6c14" size={18} />
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}
          </View>
        </KeyboardAwareScrollView>

        {/* ── Pełnoekranowa przeglądarka zdjęć ── */}
        {galleryIndex !== null && galleryImages.length > 0 && (
          <GalleryViewer
            images={galleryImages}
            initialIndex={galleryIndex}
            onClose={() => setGalleryIndex(null)}
          />
        )}
      </View>
    </ModalSheetFrame>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#18222f",
  },
  scroll: {
    flex: 1,
    backgroundColor: "transparent",
  },
  notFound: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f8f8ff",
    gap: 16,
  },
  notFoundText: {
    fontFamily: "FiraSansCondensed_600SemiBold",
    fontSize: 18,
    color: "#18222f",
  },
  backBtn: {
    backgroundColor: "#fc6c14",
    borderWidth: 2,
    borderColor: "#18222f",
    paddingVertical: 10,
    paddingHorizontal: 24,
  },
  backBtnText: {
    color: "#fff",
    fontFamily: "FiraSansCondensed_700Bold",
    fontSize: 16,
    textTransform: "uppercase",
  },

  // Zdjęcie główne
  mainImageSection: {
    width: "100%",
    height: IMAGE_HEIGHT,
    backgroundColor: "#18222f",
    borderBottomWidth: 2,
    borderBottomColor: "#18222f",
  },
  mainImage: {
    width: "100%",
    height: "100%",
  },

  // Nagłówek w kolorze kategorii (Studio Header)
  placeHeader: {
    alignItems: "center",
    paddingHorizontal: 22,
    paddingBottom: 24,
    borderBottomWidth: 2,
    borderBottomColor: "#18222f",
    gap: 10,
  },
  categoryBadges: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "center",
  },
  categoryBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(0, 0, 0, 0.2)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.32)",
    paddingVertical: 4,
    paddingLeft: 5,
    paddingRight: 12,
    borderRadius: 999,
  },
  categoryBadgeText: {
    color: "#ffffff",
    fontSize: 13,
    fontFamily: "FiraSansCondensed_700Bold",
    textTransform: "uppercase",
    letterSpacing: 0.8,
  },
  placeName: {
    fontFamily: "Anton_400Regular",
    fontSize: 30,
    lineHeight: 36,
    color: "#ffffff",
    textAlign: "center",
    letterSpacing: 0.5,
    marginTop: 2,
  },
  placeAddress: {
    fontFamily: "FiraSansCondensed_400Regular",
    fontSize: 16,
    lineHeight: 22,
    color: "rgba(255, 255, 255, 0.94)",
    textAlign: "center",
  },
  contactRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    marginTop: 2,
  },
  contactPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255, 255, 255, 0.16)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.35)",
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 14,
  },
  contactPillText: {
    color: "#ffffff",
    fontFamily: "FiraSansCondensed_600SemiBold",
    fontSize: 14,
  },
  audioPlayerWrap: {
    width: "100%",
    marginTop: 8,
    paddingTop: 6,
  },

  // Główny obszar treści Studio
  body: {
    flexGrow: 1,
    backgroundColor: "#f8f8ff",
    paddingHorizontal: 20,
    paddingTop: 24,
    gap: 28,
  },
  infoSection: {
    gap: 12,
  },
  sectionTitle: {
    fontFamily: "Anton_400Regular",
    fontSize: 21,
    color: "#18222f",
    textTransform: "uppercase",
    letterSpacing: 0.6,
    paddingBottom: 6,
    borderBottomWidth: 3,
    borderBottomColor: "#fc6c14",
  },

  // Typografia opisu
  descHeading: {
    fontFamily: "FiraSansCondensed_700Bold",
    fontSize: 19,
    lineHeight: 25,
    color: "#18222f",
    marginTop: 6,
  },
  descriptionParagraph: {
    fontFamily: "FiraSansCondensed_400Regular",
    fontSize: 17,
    lineHeight: 26,
    color: "#18222f",
    textAlign: "justify",
    marginBottom: 8,
  },
  descListRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    paddingLeft: 4,
    marginBottom: 4,
  },
  descBullet: {
    fontFamily: "FiraSansCondensed_700Bold",
    fontSize: 18,
    lineHeight: 25,
    color: "#fc6c14",
  },
  descListText: {
    flex: 1,
    fontFamily: "FiraSansCondensed_400Regular",
    fontSize: 17,
    lineHeight: 25,
    color: "#18222f",
  },

  // Certyfikaty (Studio Cards)
  zertGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 12,
  },
  zertCard: {
    width: ZERT_CARD_WIDTH,
    backgroundColor: "#ffffff",
    borderWidth: 1.5,
    borderColor: "#18222f",
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    shadowColor: "#18222f",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 2,
  },
  zertLogo: {
    width: "100%",
    height: 64,
  },
  zertName: {
    fontFamily: "FiraSansCondensed_600SemiBold",
    fontSize: 13,
    color: "#18222f",
    textAlign: "center",
  },

  // Galeria zdjęć w ramkach Studio
  gallery: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 10,
  },
  galleryItemWrap: {
    width: GALLERY_IMAGE_SIZE,
    height: GALLERY_IMAGE_SIZE,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: "#18222f",
    overflow: "hidden",
    backgroundColor: "#e2e8f0",
  },
  galleryImage: {
    width: "100%",
    height: "100%",
  },

  // Karta „Lage & Route” w stylu Studio
  locationCard: {
    backgroundColor: "#ffffff",
    borderWidth: 2,
    borderColor: "#18222f",
    padding: 16,
    gap: 14,
    shadowColor: "#18222f",
    shadowOffset: { width: 3, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 4,
  },
  locationCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  locationIconWrap: {
    borderWidth: 2,
    borderColor: "#18222f",
    borderRadius: 23,
  },
  locationTextWrap: {
    flex: 1,
  },
  locationPlaceName: {
    fontFamily: "Anton_400Regular",
    fontSize: 18,
    color: "#18222f",
    letterSpacing: 0.3,
  },
  locationAddressText: {
    fontFamily: "FiraSansCondensed_400Regular",
    fontSize: 14,
    color: "#475569",
    marginTop: 2,
    lineHeight: 19,
  },
  locationActions: {
    gap: 8,
  },
  routePrimaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#fc6c14",
    borderWidth: 2,
    borderColor: "#18222f",
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  routePrimaryBtnLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  routePrimaryBtnText: {
    color: "#ffffff",
    fontFamily: "FiraSansCondensed_700Bold",
    fontSize: 15,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  routeSecondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#f8fafc",
    borderWidth: 1.5,
    borderColor: "#18222f",
    paddingVertical: 9,
    paddingHorizontal: 14,
  },
  routeSecondaryBtnText: {
    color: "#18222f",
    fontFamily: "FiraSansCondensed_700Bold",
    fontSize: 14,
  },

  // Karty „Weitere Orte” (spójne z Webem)
  relatedList: {
    gap: 10,
  },
  relatedCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#fff7ed",
    borderWidth: 2,
    borderColor: "#18222f",
    paddingVertical: 12,
    paddingHorizontal: 14,
    shadowColor: "#18222f",
    shadowOffset: { width: 2, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 2,
  },
  relatedCardBody: {
    flex: 1,
    gap: 2,
  },
  relatedCardName: {
    fontFamily: "FiraSansCondensed_700Bold",
    fontSize: 16,
    color: "#18222f",
  },
  relatedCardMeta: {
    fontFamily: "FiraSansCondensed_400Regular",
    fontSize: 13,
    color: "#475569",
  },
});
