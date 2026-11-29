import { ReactNode, useEffect, useRef } from "react";
import { useEventListener } from "expo";
import { useAudioPlayer, setAudioModeAsync } from "expo-audio";
import { usePlaylistStore, selectCurrentPlace } from "@/stores/playlistStore";
import { getAudioUrl, getMainImageUrl } from "@/lib/mediaUrls";
import { resolveMediaUri } from "@/lib/mediaCache";
import { PlayerProvider } from "@/context/PlayerContext";

// ─────────────────────────────────────────────────────────────────────────────
// GlobalAudioPlayer — komponent-host w root layoucie.
//
// Tworzy JEDNĄ instancję AudioPlayer'a (bo useAudioPlayer nie deduplikuje po
// URL — każde wywołanie tworzy nowy natywny player). Ten singleton jest
// udostępniany dzieciom przez PlayerContext, żeby player.tsx i MiniPlayer
// mogły odczytywać jego status i sterować seekiem.
//
// Bez tego context'u były 2 różne playery: ten w GlobalAudioPlayer faktycznie
// grał audio, a te w UI-komponentach były martwe (currentTime=0, seekTo
// bez efektu w tle bo GlobalAudioPlayer o tym nie wiedział).
//
// Ustawia: audio mode, auto-advance (didJustFinish → next), reset counter
// (seekTo 0 przy replay/jumpTo), lock-screen metadata.
// ─────────────────────────────────────────────────────────────────────────────

export default function GlobalAudioPlayer({ children }: { children: ReactNode }) {
  const currentPlace = usePlaylistStore(selectCurrentPlace);
  const isPlaying = usePlaylistStore((s) => s.isPlaying);
  const resetCounter = usePlaylistStore((s) => s.resetCounter);
  const next = usePlaylistStore((s) => s.next);

  const audioUrl = currentPlace ? resolveMediaUri(getAudioUrl(currentPlace), "audio") : null;
  const player = useAudioPlayer(audioUrl);
  const lockScreenActiveRef = useRef(false);

  // ── Audio mode: gra w cichym trybie (iOS) + background + doNotMix ──
  // interruptionMode: 'doNotMix' JEST WYMAGANE przez expo-audio żeby
  // setActiveForLockScreen faktycznie zadziałało (bez tego OS nie kojarzy
  // kontrolek lock-screen z naszym playerem).
  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: "doNotMix",
    }).catch(() => {
      // Ignoruj — na starszych patchach expo-audio pole może nie istnieć
    });
  }, []);

  // ── Auto-advance przez oficjalny hook useEventListener z pakietu `expo` ──
  useEventListener(player, "playbackStatusUpdate", (status) => {
    if (status.didJustFinish) {
      // Ostatni pin gra do końca → status.didJustFinish=true → next() ustawi
      // isPlaying=false (bo playlistStore.next widzi że nie ma następnego).
      // Kolejne piny w środku playlisty → next() przesuwa currentIndex.
      next();
    }
  });

  // ── Sync play/pause: store → player ──
  useEffect(() => {
    if (!player || !audioUrl) return;
    if (isPlaying) {
      player.play();
    } else {
      player.pause();
    }
  }, [isPlaying, player, audioUrl]);

  // ── Reset counter: gdy user wywoła jumpTo / replay / next / previous,
  // przewiń audio na początek. Ten sam player, więc seekTo(0) faktycznie
  // przewija (a nie na "martwej" kopii jak było wcześniej).
  useEffect(() => {
    if (!player || resetCounter === 0) return;
    try {
      void player.seekTo(0);
    } catch {
      // player może być jeszcze bez source — ignoruj
    }
  }, [resetCounter, player]);

  // ── Lock-screen controls: aktywuj przy starcie playlisty, aktualizuj metadane
  // przy zmianie utworu bez migania powiadomienia i wyczyść dopiero przy końcu playlisty ──
  useEffect(() => {
    if (!player) return;

    if (!currentPlace) {
      if (lockScreenActiveRef.current) {
        lockScreenActiveRef.current = false;
        try {
          player.clearLockScreenControls();
        } catch {
          // ignoruj
        }
      }
      return;
    }

    const artworkUrl = resolveMediaUri(getMainImageUrl(currentPlace), "image") ?? undefined;
    const metadata = {
      title: currentPlace.Name,
      artist: currentPlace.Stadt || "Fairführer",
      albumTitle: "Fairführer Audioguide",
      artworkUrl,
    };

    try {
      if (!lockScreenActiveRef.current) {
        player.setActiveForLockScreen(true, metadata, {
          showSeekForward: true,
          showSeekBackward: true,
        });
        lockScreenActiveRef.current = true;
      } else {
        player.updateLockScreenMetadata(metadata);
      }
    } catch {
      // Jeżeli metoda nie istnieje — po prostu pomiń.
    }
  }, [player, currentPlace]);

  return <PlayerProvider player={player}>{children}</PlayerProvider>;
}
