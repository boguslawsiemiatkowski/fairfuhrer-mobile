import { useState, useRef, useEffect, useCallback } from "react";
import * as Location from "expo-location";
import * as Sentry from "@sentry/react-native";
import { useIsFocused } from "expo-router";
import { withPositionTimeout, locationErrorLevel } from "@/lib/location";

const DEFAULT_CENTER: [number, number] = [10.0, 51.0];
const DEFAULT_ZOOM = 5;

export function useTabGpsCenter(dataReady: boolean): {
  center: [number, number];
  zoom: number;
  hasPermission: boolean;
  markPermissionGranted: () => void;
} {
  const [center, setCenter] = useState<[number, number]>(DEFAULT_CENTER);
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [hasPermission, setHasPermission] = useState(false);
  const isFocused = useIsFocused();
  // Zapala sie dopiero po ustawieniu realnej pozycji. Wczesniej byl ustawiany
  // od razu na wejsciu do efektu, wiec jedna odmowa uprawnien albo jeden
  // nieudany fix GPS zostawialy mape na domyslnym centrum Niemiec az do
  // restartu aplikacji — bez zadnej proby ponowienia.
  const doneRef = useRef(false);
  // Chroni przed rownoleglymi przebiegami przy szybkim przelaczaniu zakladek.
  const inFlightRef = useRef(false);
  // Nieudany odczyt raportujemy do Sentry raz na sesje. Bez tego ponawianie
  // zamienialoby jedno zepsute GPS w strumien identycznych zdarzen.
  const reportedRef = useRef(false);

  // Chroni przed wielokrotnym wywoływaniem systemowego Activity uprawnień
  // (requestForegroundPermissionsAsync) przy każdym przełączeniu zakładki,
  // co na Androidzie powoduje jednoklatkowe mignięcie systemowego paska statusu.
  const askedPermissionRef = useRef(false);

  const markPermissionGranted = useCallback(() => {
    setHasPermission(true);
  }, []);

  useEffect(() => {
    if (!dataReady || !isFocused || doneRef.current || inFlightRef.current) return;
    inFlightRef.current = true;

    let mounted = true;

    const apply = (lat: number, lng: number) => {
      if (!mounted) return;
      setCenter([lng, lat]);
      setZoom(10);
      doneRef.current = true;
    };

    (async () => {
      try {
        // 1. Najpierw cichy odczyt getForegroundPermissionsAsync() — nie otwiera
        //    systemowego okna GrantPermissionsActivity, więc nie powoduje mignięcia
        //    zegarka i ikonek na pasku statusu Androida przy przełączaniu zakładek.
        let perm = await Location.getForegroundPermissionsAsync();
        if (perm.status !== "granted" && perm.canAskAgain && !askedPermissionRef.current) {
          askedPermissionRef.current = true;
          perm = await Location.requestForegroundPermissionsAsync();
        }

        if (perm.status !== "granted") {
          Sentry.addBreadcrumb({
            category: "gps-tab-center",
            message: `permission ${perm.status}`,
            level: "info",
          });
          return;
        }

        if (mounted) {
          setHasPermission(true);
        }

        // Pozycja z cache jest natychmiastowa i w praktyce ratuje sytuacje,
        // gdy fix GPS sie nie lapie. Dokladniejszy odczyt i tak ja nadpisze.
        const lastPos = await Location.getLastKnownPositionAsync().catch(() => null);
        if (lastPos) apply(lastPos.coords.latitude, lastPos.coords.longitude);

        const pos = await withPositionTimeout(
          Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
        );
        apply(pos.coords.latitude, pos.coords.longitude);
      } catch (e) {
        // Zostaje ostatnie znane centrum (albo domyslne) — logujemy powod.
        if (!reportedRef.current) {
          reportedRef.current = true;
          Sentry.captureException(e, {
            level: locationErrorLevel(e),
            tags: { feature: "gps-tab-center" },
          });
        }
      } finally {
        inFlightRef.current = false;
      }
    })();

    return () => {
      mounted = false;
    };
  }, [dataReady, isFocused]);

  return { center, zoom, hasPermission, markPermissionGranted };
}
