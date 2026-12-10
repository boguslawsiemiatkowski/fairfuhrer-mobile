import React, { createContext, useCallback, useContext, useRef } from "react";
import { Easing, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";

interface ModalBackdropContextValue {
  /** 0 = normalny widok (tabs), 1 = otwarty arkusz modalny (tło cofnięte). */
  backdropProgress: SharedValue<number>;
  /** Zgłasza otwarcie arkusza (ref-counted dla zagnieżdżonych modali, np. auth nad paywallem). */
  acquireBackdrop: () => void;
  /** Zgłasza zamknięcie arkusza — cofa tło do 0 dopiero gdy zamyka się ostatni arkusz. */
  releaseBackdrop: () => void;
  /** Aktualizuje progres tła w trakcie przeciągania uchwytu (tylko gdy to jedyny arkusz). */
  setBackdropDragRatio: (ratio: number) => void;
  /** Przywraca tło do 1 po puszczeniu uchwytu bez zamknięcia. */
  restoreBackdrop: () => void;
}

const ModalBackdropContext = createContext<ModalBackdropContextValue | null>(null);

export const SHEET_OPEN_DURATION = 540;
export const SHEET_CLOSE_DURATION = 440;
export const SHEET_OPEN_EASING = Easing.bezier(0.16, 1, 0.3, 1);
export const SHEET_CLOSE_EASING = Easing.bezier(0.45, 0, 0.55, 1);

export function ModalBackdropProvider({ children }: { children: React.ReactNode }) {
  const backdropProgress = useSharedValue(0);
  const openCountRef = useRef(0);

  const acquireBackdrop = useCallback(() => {
    openCountRef.current += 1;
    if (openCountRef.current === 1) {
      backdropProgress.set(
        withTiming(1, {
          duration: SHEET_OPEN_DURATION,
          easing: SHEET_OPEN_EASING,
        }),
      );
    }
  }, [backdropProgress]);

  const releaseBackdrop = useCallback(() => {
    openCountRef.current = Math.max(0, openCountRef.current - 1);
    if (openCountRef.current === 0) {
      backdropProgress.set(
        withTiming(0, {
          duration: SHEET_CLOSE_DURATION,
          easing: SHEET_CLOSE_EASING,
        }),
      );
    }
  }, [backdropProgress]);

  const setBackdropDragRatio = useCallback(
    (ratio: number) => {
      if (openCountRef.current > 1) return;
      backdropProgress.set(Math.max(0, Math.min(1, ratio)));
    },
    [backdropProgress],
  );

  const restoreBackdrop = useCallback(() => {
    if (openCountRef.current > 1) return;
    backdropProgress.set(
      withTiming(1, {
        duration: 220,
        easing: Easing.out(Easing.cubic),
      }),
    );
  }, [backdropProgress]);

  return (
    <ModalBackdropContext.Provider
      value={{
        backdropProgress,
        acquireBackdrop,
        releaseBackdrop,
        setBackdropDragRatio,
        restoreBackdrop,
      }}
    >
      {children}
    </ModalBackdropContext.Provider>
  );
}

export function useModalBackdrop() {
  const ctx = useContext(ModalBackdropContext);
  if (!ctx) {
    throw new Error("useModalBackdrop must be used inside ModalBackdropProvider");
  }
  return ctx;
}
