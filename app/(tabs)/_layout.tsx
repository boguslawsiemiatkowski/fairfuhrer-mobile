import { Platform, StyleSheet, View } from "react-native";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { Extrapolation, interpolate, useAnimatedStyle } from "react-native-reanimated";
import Svg, { Path, Circle, Polygon } from "react-native-svg";
import { useModalBackdrop } from "@/context/ModalBackdropContext";
import {
  usePlaylistStore,
  selectCurrentPlace,
  selectIsPlaylistActive,
} from "@/stores/playlistStore";
import { MINI_PLAYER_HEIGHT } from "@/components/MiniPlayer";

// Tab-Farben an einer Stelle: Icons und Labels müssen dieselben Werte nutzen,
// sonst driften sie beim nächsten Design-Update auseinander. Inaktiv ist
// Schwarz statt Grau — Vorgabe für die Konsistenz mit der Website.
const TAB_ACTIVE = "#fc6c14";
const TAB_INACTIVE = "#181716";

function ListeIcon({ focused }: { focused: boolean }) {
  const color = focused ? TAB_ACTIVE : TAB_INACTIVE;
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
      <Path
        d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function KarteIcon({ focused }: { focused: boolean }) {
  const color = focused ? TAB_ACTIVE : TAB_INACTIVE;
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
      <Path
        d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx={12} cy={10} r={3} stroke={color} strokeWidth={2} />
    </Svg>
  );
}

function TourIcon({ focused }: { focused: boolean }) {
  const color = focused ? TAB_ACTIVE : TAB_INACTIVE;
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={12} r={10} stroke={color} strokeWidth={2} />
      <Polygon points="10,8 16,12 10,16" fill={color} />
    </Svg>
  );
}

function ProfilIcon({ focused }: { focused: boolean }) {
  const color = focused ? TAB_ACTIVE : TAB_INACTIVE;
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={8} r={4} stroke={color} strokeWidth={2} />
      <Path
        d="M4 20c0-4 3.582-7 8-7s8 3 8 7"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const isPlaylistActive = usePlaylistStore(selectIsPlaylistActive);
  const currentPlace = usePlaylistStore(selectCurrentPlace);
  const showMiniPlayerSpace = isPlaylistActive && currentPlace !== null;
  const { backdropProgress } = useModalBackdrop();

  // Na Androidzie płynnie cofamy i skalujemy tło (tabs) przy otwieraniu arkusza modalnego
  // (odpowiednik natywnego efektu iOS pageSheet).
  const androidBackdropStyle = useAnimatedStyle(() => {
    const p = backdropProgress.get();
    const scale = interpolate(p, [0, 1], [1, 0.93], Extrapolation.CLAMP);
    const translateY = interpolate(p, [0, 1], [0, 8], Extrapolation.CLAMP);
    const borderRadius = interpolate(p, [0, 1], [0, 12], Extrapolation.CLAMP);
    return {
      transform: [{ scale }, { translateY }],
      borderRadius,
    };
  });

  const tabsNode = (
    <Tabs
      backBehavior="history"
      screenOptions={{
        headerShown: false,
        // Renderuj wszystkie taby od razu (lazy=false) żeby Tour nie miał
        // opóźnienia przy pierwszym tapnięciu — filtrowanie ~500 pinów
        // (withAudioOnly + cityStats + categoryStats) trwa ~100ms na Androidzie,
        // widoczne jako lag. Z lazy=false Tour renderuje się w tle podczas
        // ekranu splash, więc pierwszy tap jest natychmiastowy.
        lazy: false,
        tabBarLabelPosition: "below-icon",
        sceneStyle: {
          backgroundColor: "#f8f8ff",
          paddingBottom: showMiniPlayerSpace ? MINI_PLAYER_HEIGHT : 0,
        },
        tabBarActiveTintColor: TAB_ACTIVE,
        tabBarInactiveTintColor: TAB_INACTIVE,
        tabBarStyle: {
          backgroundColor: "#fff",
          borderTopWidth: 2,
          borderTopColor: "#000000",
          height: 60 + Math.max(insets.bottom, 16),
          paddingBottom: Math.max(insets.bottom, 16),
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "600",
          fontFamily: "FiraSansCondensed_600SemiBold",
        },
      }}
    >
      {/* Kolejność: Liste | Karte | Tour | Profil (Liste na pierwszym miejscu) */}
      <Tabs.Screen
        name="index"
        options={{
          tabBarLabel: "Liste",
          tabBarIcon: ({ focused }) => <ListeIcon focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="karte"
        options={{
          tabBarLabel: "Karte",
          tabBarIcon: ({ focused }) => <KarteIcon focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="tour"
        options={{
          tabBarLabel: "Tour",
          tabBarIcon: ({ focused }) => <TourIcon focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="profil"
        options={{
          tabBarLabel: "Profil",
          tabBarIcon: ({ focused }) => <ProfilIcon focused={focused} />,
        }}
      />
    </Tabs>
  );

  if (Platform.OS !== "android") {
    return tabsNode;
  }

  return (
    <View style={tabsStyles.androidStage}>
      <Animated.View style={[tabsStyles.androidSurface, androidBackdropStyle]}>
        {tabsNode}
      </Animated.View>
    </View>
  );
}

const tabsStyles = StyleSheet.create({
  androidStage: {
    flex: 1,
    backgroundColor: "#18222f",
  },
  androidSurface: {
    flex: 1,
    overflow: "hidden",
    backgroundColor: "#f8f8ff",
  },
});
