import { useEffect, useRef } from 'react';
import {
  setAudioModeAsync,
  setIsAudioActiveAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
} from 'expo-audio';
import { usePlayerStore } from '@/store/playerStore';

/**
 * Headless audio controller backed by Expo SDK 58 `expo-audio`.
 * Handles local offline audio files and 30-second catalog previews, including
 * background audio mode, lockscreen metadata, seeking, and end-of-track auto-advance.
 */
export function AudioEngine() {
  const player = useAudioPlayer(null, { updateInterval: 250 });
  const status = useAudioPlayerStatus(player);

  const activePlaybackMode = usePlayerStore((s) => s.activePlaybackMode);
  const activeAudioUri = usePlayerStore((s) => s.activeAudioUri);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const pendingSeekSec = usePlayerStore((s) => s.pendingSeekSec);
  const replayNonce = usePlayerStore((s) => s.replayNonce);

  const loadedKeyRef = useRef<string | null>(null);
  const finishedHandledRef = useRef<boolean>(false);

  const isExpoAudioActive =
    (activePlaybackMode === 'local' || activePlaybackMode === 'preview') &&
    Boolean(activeAudioUri);

  // Configure background playback and audio focus once on startup,
  // and guarantee lockscreen notification/audio session cleanup on unmount.
  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
      allowsRecording: false,
      shouldRouteThroughEarpiece: false,
    }).catch(() => {});

    return () => {
      try {
        player.pause();
        player.setActiveForLockScreen(false);
        setIsAudioActiveAsync(false).catch(() => {});
      } catch {
        // Ignore teardown errors
      }
    };
  }, [player]);

  // Load or unload audio source whenever active track changes
  useEffect(() => {
    if (!isExpoAudioActive || !activeAudioUri) {
      if (loadedKeyRef.current !== null) {
        loadedKeyRef.current = null;
      }
      try {
        player.pause();
        player.setActiveForLockScreen(false);
        if (activePlaybackMode === 'none') {
          setIsAudioActiveAsync(false).catch(() => {});
        }
      } catch {
        // Ignore release edge cases
      }
      return;
    }

    const sourceKey = `${activeAudioUri}::${replayNonce}`;
    if (loadedKeyRef.current !== sourceKey) {
      loadedKeyRef.current = sourceKey;
      finishedHandledRef.current = false;
      try {
        setIsAudioActiveAsync(true).catch(() => {});
        player.replace({ uri: activeAudioUri });
        if (currentTrack) {
          player.setActiveForLockScreen(true, {
            title: currentTrack.title,
            artist: currentTrack.artist,
            albumTitle: currentTrack.album || undefined,
            artworkUrl: currentTrack.artworkUrl || undefined,
          });
        }
        if (usePlayerStore.getState().isPlaying) {
          player.play();
        }
      } catch (err) {
        usePlayerStore
          .getState()
          .setPlaybackError(err instanceof Error ? err.message : 'Unable to load audio file.');
      }
    }
  }, [isExpoAudioActive, activeAudioUri, activePlaybackMode, replayNonce, currentTrack, player]);

  // Play / Pause synchronization
  useEffect(() => {
    if (!isExpoAudioActive) return;
    try {
      if (isPlaying) {
        player.play();
      } else {
        player.pause();
      }
    } catch {
      // Ignore transient state errors while loading
    }
  }, [isExpoAudioActive, isPlaying, player]);

  // Handle user seek requests
  useEffect(() => {
    if (!isExpoAudioActive || pendingSeekSec === null) return;
    const target = pendingSeekSec;
    usePlayerStore.getState().clearPendingSeek();
    player.seekTo(target).catch(() => {});
  }, [isExpoAudioActive, pendingSeekSec, player]);

  // Sync progress & detect natural completion
  useEffect(() => {
    if (!isExpoAudioActive) return;
    const store = usePlayerStore.getState();

    if (status.error) {
      store.setPlaybackError(status.error);
    }

    if (status.isLoaded) {
      store.syncProgress(status.currentTime, status.duration);
    }

    if (status.didJustFinish && !finishedHandledRef.current) {
      finishedHandledRef.current = true;
      store.handleTrackEnded().catch(() => {});
    } else if (!status.didJustFinish) {
      finishedHandledRef.current = false;
    }
  }, [
    isExpoAudioActive,
    status.currentTime,
    status.duration,
    status.didJustFinish,
    status.isLoaded,
    status.error,
  ]);

  return null;
}
