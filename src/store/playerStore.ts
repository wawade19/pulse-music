import { create } from 'zustand';
import { upsertTrack } from '@/db/database';
import { resolveTrackToYouTube } from '@/services/catalogApi';
import { useLibraryStore } from '@/store/libraryStore';
import type { RepeatMode, Track } from '@/types/music';

export type ActivePlaybackMode = 'none' | 'local' | 'youtube' | 'preview';

let resolveGeneration = 0;

function shuffleKeepingFirst(tracks: Track[], currentIndex: number): Track[] {
  if (tracks.length <= 1) return [...tracks];
  const current = tracks[currentIndex];
  const rest = tracks.filter((_, idx) => idx !== currentIndex);
  for (let i = rest.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return current ? [current, ...rest] : rest;
}

interface PlayerState {
  queue: Track[];
  originalQueue: Track[];
  currentIndex: number;
  currentTrack: Track | null;
  activePlaybackMode: ActivePlaybackMode;
  activeYoutubeId: string | null;
  activeAudioUri: string | null;
  isPlaying: boolean;
  isResolving: boolean;
  playbackError: string | null;
  positionSec: number;
  durationSec: number;
  isShuffled: boolean;
  repeatMode: RepeatMode;
  isExpanded: boolean;
  isQueueVisible: boolean;
  pendingSeekSec: number | null;
  replayNonce: number;

  playTrack: (track: Track, contextQueue?: Track[]) => Promise<void>;
  playQueue: (tracks: Track[], startIndex?: number, shuffle?: boolean) => Promise<void>;
  jumpToQueueIndex: (index: number) => Promise<void>;
  togglePlayPause: () => void;
  nextTrack: (autoTriggered?: boolean) => Promise<void>;
  previousTrack: () => Promise<void>;
  seekTo: (seconds: number) => void;
  clearPendingSeek: () => void;
  addToQueue: (track: Track) => void;
  playNext: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  moveQueueItem: (fromIndex: number, toIndex: number) => void;
  clearUpcomingQueue: () => void;
  toggleShuffle: () => void;
  cycleRepeatMode: () => void;
  setExpanded: (expanded: boolean) => void;
  setQueueVisible: (visible: boolean) => void;
  syncProgress: (positionSec: number, durationSec: number) => void;
  setEnginePlaying: (playing: boolean) => void;
  setPlaybackError: (error: string | null) => void;
  handleTrackEnded: () => Promise<void>;
  stopAndClose: () => void;
}

async function activateTrackAtIndex(
  set: (partial: Partial<PlayerState>) => void,
  get: () => PlayerState,
  index: number
) {
  const { queue } = get();
  const track = queue[index];
  if (!track) return;

  const gen = ++resolveGeneration;

  set({
    currentIndex: index,
    currentTrack: track,
    positionSec: 0,
    durationSec: track.durationSec || 0,
    playbackError: null,
    pendingSeekSec: null,
    replayNonce: get().replayNonce + 1,
  });

  // Persist played track to local SQLite silently
  upsertTrack(track).catch(() => {});

  if (track.source === 'local' && track.localUri) {
    set({
      activePlaybackMode: 'local',
      activeAudioUri: track.localUri,
      activeYoutubeId: null,
      isResolving: false,
      isPlaying: true,
    });
    return;
  }

  // Free open-catalog direct stream (Audius / Internet Archive) — plays full track via expo-audio with 0 YouTube quota
  if (track.downloadUrl) {
    set({
      activePlaybackMode: 'local',
      activeAudioUri: track.downloadUrl,
      activeYoutubeId: null,
      isResolving: false,
      isPlaying: true,
    });
    return;
  }

  // Online track: resolve to YouTube (cache -> free API) or fall back to 30s preview
  set({
    isResolving: true,
    isPlaying: false,
    activeAudioUri: null,
    activeYoutubeId: null,
  });

  const apiKey = useLibraryStore.getState().youtubeApiKey;
  let videoId: string | null = null;
  let resolveErr: string | null = null;

  try {
    videoId = await resolveTrackToYouTube(track, apiKey);
    if (videoId) {
      useLibraryStore.getState().refreshYouTubeCacheCount().catch(() => {});
    }
  } catch (err) {
    resolveErr = err instanceof Error ? err.message : 'Could not resolve YouTube video.';
  }

  // Ignore stale async resolution if user skipped tracks quickly
  if (gen !== resolveGeneration) return;

  if (videoId) {
    const updatedTrack: Track = { ...track, youtubeVideoId: videoId };
    const updatedQueue = [...get().queue];
    if (updatedQueue[index]?.id === track.id) {
      updatedQueue[index] = updatedTrack;
    }
    set({
      queue: updatedQueue,
      currentTrack: updatedTrack,
      activePlaybackMode: 'youtube',
      activeYoutubeId: videoId,
      activeAudioUri: null,
      isResolving: false,
      isPlaying: true,
      playbackError: null,
    });
    return;
  }

  if (track.previewUrl) {
    set({
      activePlaybackMode: 'preview',
      activeAudioUri: track.previewUrl,
      activeYoutubeId: null,
      isResolving: false,
      isPlaying: true,
      playbackError: resolveErr
        ? `${resolveErr} Playing 30s preview instead.`
        : 'Playing 30s preview. Add a free YouTube API key in Settings for full songs.',
    });
    return;
  }

  set({
    activePlaybackMode: 'none',
    activeAudioUri: null,
    activeYoutubeId: null,
    isResolving: false,
    isPlaying: false,
    playbackError:
      resolveErr ?? 'No playable stream found. Add your free YouTube API key in Settings.',
  });
}

export const usePlayerStore = create<PlayerState>((set, get) => ({
  queue: [],
  originalQueue: [],
  currentIndex: -1,
  currentTrack: null,
  activePlaybackMode: 'none',
  activeYoutubeId: null,
  activeAudioUri: null,
  isPlaying: false,
  isResolving: false,
  playbackError: null,
  positionSec: 0,
  durationSec: 0,
  isShuffled: false,
  repeatMode: 'off',
  isExpanded: false,
  isQueueVisible: false,
  pendingSeekSec: null,
  replayNonce: 0,

  playTrack: async (track, contextQueue) => {
    const baseQueue = contextQueue && contextQueue.length > 0 ? [...contextQueue] : [track];
    let idx = baseQueue.findIndex((t) => t.id === track.id);
    if (idx === -1) {
      baseQueue.unshift(track);
      idx = 0;
    }

    const { isShuffled } = get();
    if (isShuffled) {
      const shuffled = shuffleKeepingFirst(baseQueue, idx);
      set({
        originalQueue: baseQueue,
        queue: shuffled,
      });
      await activateTrackAtIndex(set, get, 0);
    } else {
      set({
        originalQueue: baseQueue,
        queue: baseQueue,
      });
      await activateTrackAtIndex(set, get, idx);
    }
  },

  playQueue: async (tracks, startIndex = 0, shuffle = false) => {
    if (tracks.length === 0) return;
    const safeStart = Math.max(0, Math.min(startIndex, tracks.length - 1));
    if (shuffle) {
      const randomIdx = startIndex === 0 ? Math.floor(Math.random() * tracks.length) : safeStart;
      const shuffled = shuffleKeepingFirst(tracks, randomIdx);
      set({
        originalQueue: [...tracks],
        queue: shuffled,
        isShuffled: true,
      });
      await activateTrackAtIndex(set, get, 0);
    } else {
      set({
        originalQueue: [...tracks],
        queue: [...tracks],
        isShuffled: false,
      });
      await activateTrackAtIndex(set, get, safeStart);
    }
  },

  jumpToQueueIndex: async (index) => {
    const { queue } = get();
    if (index < 0 || index >= queue.length) return;
    await activateTrackAtIndex(set, get, index);
  },

  togglePlayPause: () => {
    const { currentTrack, activePlaybackMode, isPlaying } = get();
    if (!currentTrack || activePlaybackMode === 'none') return;
    set({ isPlaying: !isPlaying });
  },

  nextTrack: async (autoTriggered = false) => {
    const { queue, currentIndex, repeatMode } = get();
    if (queue.length === 0) return;

    if (autoTriggered && repeatMode === 'one') {
      set({ pendingSeekSec: 0, positionSec: 0, isPlaying: true, replayNonce: get().replayNonce + 1 });
      return;
    }

    const nextIdx = currentIndex + 1;
    if (nextIdx < queue.length) {
      await activateTrackAtIndex(set, get, nextIdx);
    } else if (repeatMode === 'all') {
      await activateTrackAtIndex(set, get, 0);
    } else if (autoTriggered) {
      set({ isPlaying: false, positionSec: 0 });
    } else {
      await activateTrackAtIndex(set, get, 0);
    }
  },

  previousTrack: async () => {
    const { queue, currentIndex, positionSec, repeatMode } = get();
    if (queue.length === 0) return;

    if (positionSec > 3) {
      set({ pendingSeekSec: 0, positionSec: 0 });
      return;
    }

    const prevIdx = currentIndex - 1;
    if (prevIdx >= 0) {
      await activateTrackAtIndex(set, get, prevIdx);
    } else if (repeatMode === 'all') {
      await activateTrackAtIndex(set, get, queue.length - 1);
    } else {
      set({ pendingSeekSec: 0, positionSec: 0 });
    }
  },

  seekTo: (seconds) => {
    const clamped = Math.max(0, seconds);
    set({ pendingSeekSec: clamped, positionSec: clamped });
  },

  clearPendingSeek: () => set({ pendingSeekSec: null }),

  addToQueue: (track) => {
    const { queue, originalQueue, currentTrack } = get();
    if (!currentTrack || queue.length === 0) {
      get().playTrack(track, [track]).catch(() => {});
      return;
    }
    set({
      queue: [...queue, track],
      originalQueue: [...originalQueue, track],
    });
  },

  playNext: (track) => {
    const { queue, originalQueue, currentIndex, currentTrack } = get();
    if (!currentTrack || queue.length === 0) {
      get().playTrack(track, [track]).catch(() => {});
      return;
    }
    const insertAt = Math.min(currentIndex + 1, queue.length);
    const nextQueue = [...queue];
    nextQueue.splice(insertAt, 0, track);
    set({
      queue: nextQueue,
      originalQueue: [...originalQueue, track],
    });
  },

  removeFromQueue: (index) => {
    const { queue, currentIndex } = get();
    if (index < 0 || index >= queue.length) return;
    if (index === currentIndex) return; // Keep currently playing track intact

    const nextQueue = queue.filter((_, i) => i !== index);
    const nextCurrentIndex = index < currentIndex ? currentIndex - 1 : currentIndex;
    set({
      queue: nextQueue,
      currentIndex: nextCurrentIndex,
    });
  },

  moveQueueItem: (fromIndex, toIndex) => {
    const { queue, currentIndex } = get();
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= queue.length ||
      toIndex >= queue.length ||
      fromIndex === toIndex
    ) {
      return;
    }
    const nextQueue = [...queue];
    const [moved] = nextQueue.splice(fromIndex, 1);
    nextQueue.splice(toIndex, 0, moved);

    let nextCurrent = currentIndex;
    if (fromIndex === currentIndex) {
      nextCurrent = toIndex;
    } else if (fromIndex < currentIndex && toIndex >= currentIndex) {
      nextCurrent = currentIndex - 1;
    } else if (fromIndex > currentIndex && toIndex <= currentIndex) {
      nextCurrent = currentIndex + 1;
    }

    set({
      queue: nextQueue,
      currentIndex: nextCurrent,
    });
  },

  clearUpcomingQueue: () => {
    const { queue, currentIndex } = get();
    if (currentIndex < 0 || !queue[currentIndex]) return;
    const kept = queue.slice(0, currentIndex + 1);
    set({
      queue: kept,
      originalQueue: kept,
    });
  },

  toggleShuffle: () => {
    const { isShuffled, queue, originalQueue, currentIndex, currentTrack } = get();
    if (queue.length <= 1) {
      set({ isShuffled: !isShuffled });
      return;
    }
    if (!isShuffled) {
      const shuffled = shuffleKeepingFirst(queue, currentIndex);
      set({
        isShuffled: true,
        originalQueue: originalQueue.length ? originalQueue : [...queue],
        queue: shuffled,
        currentIndex: 0,
      });
    } else {
      const restored = originalQueue.length ? [...originalQueue] : [...queue];
      const newIdx = currentTrack
        ? Math.max(
            0,
            restored.findIndex((t) => t.id === currentTrack.id)
          )
        : 0;
      set({
        isShuffled: false,
        queue: restored,
        currentIndex: newIdx,
      });
    }
  },

  cycleRepeatMode: () => {
    const { repeatMode } = get();
    const next: RepeatMode =
      repeatMode === 'off' ? 'all' : repeatMode === 'all' ? 'one' : 'off';
    set({ repeatMode: next });
  },

  setExpanded: (expanded) => set({ isExpanded: expanded }),
  setQueueVisible: (visible) => set({ isQueueVisible: visible }),

  syncProgress: (positionSec, durationSec) => {
    set({
      positionSec: Number.isFinite(positionSec) ? positionSec : 0,
      durationSec: Number.isFinite(durationSec) && durationSec > 0 ? durationSec : get().durationSec,
    });
  },

  setEnginePlaying: (playing) => set({ isPlaying: playing }),
  setPlaybackError: (error) => set({ playbackError: error }),

  handleTrackEnded: async () => {
    await get().nextTrack(true);
  },

  stopAndClose: () => {
    resolveGeneration += 1;
    set({
      queue: [],
      originalQueue: [],
      currentIndex: -1,
      currentTrack: null,
      activePlaybackMode: 'none',
      activeYoutubeId: null,
      activeAudioUri: null,
      isPlaying: false,
      isResolving: false,
      playbackError: null,
      positionSec: 0,
      durationSec: 0,
      isExpanded: false,
      isQueueVisible: false,
      pendingSeekSec: null,
    });
  },
}));
