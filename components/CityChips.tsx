import React, { useMemo } from "react";
import { ScrollView, TouchableOpacity, Text, StyleSheet } from "react-native";
import { triggerSelectionHaptic } from "@/lib/haptics";
import type { DirectusOrte } from "@/types";

export type Region = {
  label: string;
  name: string;
  land: string; // wartość pola Land w Directus
};

// Bevorzugte Reihenfolge für die Kernländer — alle weiteren Länder aus Directus
// (z. B. Polen, Italien, Liechtenstein …) erscheinen automatisch alphabetisch dahinter.
const PREFERRED_COUNTRY_ORDER = ["Deutschland", "Österreich", "Schweiz"];

export function placesInRegion(places: DirectusOrte[], region: Region): DirectusOrte[] {
  return places.filter((p) => (p.Land ?? "").trim() === region.land);
}

export function CityChips({
  activeRegionName,
  onSelectRegion,
  allPlaces,
  filteredPlaces,
}: {
  activeRegionName: string | null;
  onSelectRegion: (region: Region | null) => void;
  allPlaces: DirectusOrte[];
  filteredPlaces: DirectusOrte[];
}) {
  const visibleRegions = useMemo<Region[]>(() => {
    const uniqueLands = new Set<string>();
    for (const p of allPlaces) {
      const land = (p.Land ?? "").trim();
      if (land) uniqueLands.add(land);
    }
    return Array.from(uniqueLands)
      .sort((a, b) => {
        const idxA = PREFERRED_COUNTRY_ORDER.indexOf(a);
        const idxB = PREFERRED_COUNTRY_ORDER.indexOf(b);
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (idxA !== -1) return -1;
        if (idxB !== -1) return 1;
        return a.localeCompare(b, "de");
      })
      .map((land) => ({ label: land, name: land, land }));
  }, [allPlaces]);

  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const region of visibleRegions) {
      map[region.name] = placesInRegion(filteredPlaces, region).length;
    }
    return map;
  }, [filteredPlaces, visibleRegions]);

  const allCount = filteredPlaces.length;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.chipRow}
      contentContainerStyle={styles.chipRowContent}
    >
      <TouchableOpacity
        style={[styles.chip, !activeRegionName && styles.chipActive]}
        onPress={() => {
          triggerSelectionHaptic();
          onSelectRegion(null);
        }}
        activeOpacity={0.8}
      >
        <Text style={[styles.chipText, !activeRegionName && styles.chipTextActive]}>
          Alle ({allCount})
        </Text>
      </TouchableOpacity>
      {visibleRegions.map((region) => {
        const isActive = activeRegionName === region.name;
        const count = counts[region.name];
        return (
          <TouchableOpacity
            key={region.name}
            style={[styles.chip, isActive && styles.chipActive]}
            onPress={() => {
              triggerSelectionHaptic();
              onSelectRegion(isActive ? null : region);
            }}
            activeOpacity={0.8}
          >
            <Text style={[styles.chipText, isActive && styles.chipTextActive]}>
              {region.label} ({count})
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  chipRow: {
    maxHeight: 40,
  },
  chipRowContent: {
    paddingHorizontal: 20,
    gap: 8,
    alignItems: "center",
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: "#fafafa",
    borderWidth: 1,
    borderColor: "#fc6c14",
  },
  chipActive: {
    backgroundColor: "#181716",
    borderColor: "#181716",
  },
  chipText: {
    fontSize: 14,
    fontFamily: "FiraSansCondensed_600SemiBold",
    color: "#181716",
    letterSpacing: 0.3,
  },
  chipTextActive: {
    color: "#fc6c14",
  },
});
