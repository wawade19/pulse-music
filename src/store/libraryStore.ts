import { create } from 'zustand';
import {
  addTrackToPlaylist as dbAddTrackToPlaylist,
  clearYouTubeCache as dbClearYouTubeCache,
  createPlaylist as dbCreatePlaylist,
  deleteLocalTrack as dbDeleteLocalTrack,
  deleteLocalTracksBulk as dbDeleteLocalTracksBulk,
  deletePlaylist as dbDeletePlaylist,
  getLikedTrackIds,
  getLikedTracks,
  getLocalTracks,
  getPlaylists,
  getSetting,
  getYouTubeCacheCount,
  removeTrackFromPlaylist as dbRemoveTrackFromPlaylist,
  removeTracksFromPlaylistBulk as dbRemoveTracksFromPlaylistBulk,
  renamePlaylist as dbRenamePlaylist,
  setSetting,
  toggleLikeTrack as dbToggleLikeTrack,
  unlikeTracksBulk as dbUnlikeTracksBulk,
} from '@/db/database';
import { exportLibraryBackup, importLibraryBackup } from '@/services/backupService';
import {
  deleteDownloadedFileIfOwned,
  downloadFreeTrackOffline,
} from '@/services/freeMusicApi';
import {
  importAudioFilesManually,
  scanDeviceAudioFiles,
  silentAutoScanDeviceAudioFiles,
} from '@/services/localLibrary';
import type { Playlist, Track } from '@/types/music';

const YT_API_KEY_SETTING = 'youtube_api_key';

interface LibraryState {
  hydrated: boolean;
  localTracks: Track[];
  localTrackIds: Set<string>;
  likedTracks: Track[];
  likedIds: Set<string>;
  playlists: Playlist[];
  downloadingIds: Set<string>;
  youtubeApiKey: string;
  youtubeCacheCount: number;
  isScanning: boolean;

  hydrate: () => Promise<void>;
  refreshLibrary: () => Promise<void>;
  toggleLike: (track: Track) => Promise<boolean>;
  unlikeTracksBulk: (trackIds: string[]) => Promise<void>;
  createPlaylist: (name: string, description?: string) => Promise<Playlist>;
  renamePlaylist: (playlistId: string, name: string, description?: string) => Promise<void>;
  deletePlaylist: (playlistId: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, track: Track) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  removeTracksFromPlaylistBulk: (playlistId: string, trackIds: string[]) => Promise<void>;
  scanLocalMusic: () => Promise<{ importedCount: number; permissionDenied: boolean }>;
  importLocalFiles: () => Promise<number>;
  downloadFreeTrack: (track: Track) => Promise<Track>;
  removeLocalTrack: (trackId: string) => Promise<void>;
  removeLocalTracksBulk: (trackIds: string[]) => Promise<{ deletedFiles: number; removed: number }>;
  saveYouTubeApiKey: (key: string) => Promise<void>;
  clearYouTubeCache: () => Promise<void>;
  refreshYouTubeCacheCount: () => Promise<void>;
  exportBackup: () => Promise<{ uri: string; shared: boolean }>;
  importBackup: () => Promise<{
    canceled: boolean;
    tracksRestored: number;
    playlistsRestored: number;
    likedRestored: number;
  }>;
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  hydrated: false,
  localTracks: [],
  localTrackIds: new Set<string>(),
  likedTracks: [],
  likedIds: new Set<string>(),
  playlists: [],
  downloadingIds: new Set<string>(),
  youtubeApiKey: '',
  youtubeCacheCount: 0,
  isScanning: false,

  hydrate: async () => {
    if (get().hydrated) return;
    await get().refreshLibrary();
    set({ hydrated: true });

    // Silently auto-sync any new MP3/FLAC files in Android Music/Downloads
    // if the user already granted audio permission earlier.
    silentAutoScanDeviceAudioFiles()
      .then((count) => {
        if (count > 0) {
          get().refreshLibrary().catch(() => {});
        }
      })
      .catch(() => {});
  },

  refreshLibrary: async () => {
    const [localTracks, likedTracks, likedIdList, playlists, apiKey, cacheCount] =
      await Promise.all([
        getLocalTracks(),
        getLikedTracks(),
        getLikedTrackIds(),
        getPlaylists(),
        getSetting(YT_API_KEY_SETTING),
        getYouTubeCacheCount(),
      ]);

    set({
      localTracks,
      localTrackIds: new Set(localTracks.map((t) => t.id)),
      likedTracks,
      likedIds: new Set(likedIdList),
      playlists,
      youtubeApiKey: apiKey ?? '',
      youtubeCacheCount: cacheCount,
    });
  },

  toggleLike: async (track) => {
    const isNowLiked = await dbToggleLikeTrack(track);
    const [likedTracks, likedIdList] = await Promise.all([getLikedTracks(), getLikedTrackIds()]);
    set({
      likedTracks,
      likedIds: new Set(likedIdList),
    });
    return isNowLiked;
  },

  unlikeTracksBulk: async (trackIds) => {
    if (trackIds.length === 0) return;
    await dbUnlikeTracksBulk(trackIds);
    const [likedTracks, likedIdList] = await Promise.all([getLikedTracks(), getLikedTrackIds()]);
    set({
      likedTracks,
      likedIds: new Set(likedIdList),
    });
  },

  createPlaylist: async (name, description = '') => {
    const created = await dbCreatePlaylist(name, description);
    const playlists = await getPlaylists();
    set({ playlists });
    return created;
  },

  renamePlaylist: async (playlistId, name, description = '') => {
    await dbRenamePlaylist(playlistId, name, description);
    const playlists = await getPlaylists();
    set({ playlists });
  },

  deletePlaylist: async (playlistId) => {
    await dbDeletePlaylist(playlistId);
    const playlists = await getPlaylists();
    set({ playlists });
  },

  addTrackToPlaylist: async (playlistId, track) => {
    await dbAddTrackToPlaylist(playlistId, track);
    const playlists = await getPlaylists();
    set({ playlists });
  },

  removeTrackFromPlaylist: async (playlistId, trackId) => {
    await dbRemoveTrackFromPlaylist(playlistId, trackId);
    const playlists = await getPlaylists();
    set({ playlists });
  },

  removeTracksFromPlaylistBulk: async (playlistId, trackIds) => {
    if (trackIds.length === 0) return;
    await dbRemoveTracksFromPlaylistBulk(playlistId, trackIds);
    const playlists = await getPlaylists();
    set({ playlists });
  },

  scanLocalMusic: async () => {
    set({ isScanning: true });
    try {
      const result = await scanDeviceAudioFiles();
      const localTracks = await getLocalTracks();
      set({
        localTracks,
        localTrackIds: new Set(localTracks.map((t) => t.id)),
      });
      return result;
    } finally {
      set({ isScanning: false });
    }
  },

  importLocalFiles: async () => {
    set({ isScanning: true });
    try {
      const imported = await importAudioFilesManually();
      const localTracks = await getLocalTracks();
      set({
        localTracks,
        localTrackIds: new Set(localTracks.map((t) => t.id)),
      });
      return imported.length;
    } finally {
      set({ isScanning: false });
    }
  },

  downloadFreeTrack: async (track) => {
    const current = new Set(get().downloadingIds);
    current.add(track.id);
    set({ downloadingIds: current });

    try {
      const saved = await downloadFreeTrackOffline(track);
      const localTracks = await getLocalTracks();
      set({
        localTracks,
        localTrackIds: new Set(localTracks.map((t) => t.id)),
      });
      return saved;
    } finally {
      const next = new Set(get().downloadingIds);
      next.delete(track.id);
      set({ downloadingIds: next });
    }
  },

  removeLocalTrack: async (trackId) => {
    const existing = get().localTracks.find((t) => t.id === trackId);
    if (existing?.localUri) {
      deleteDownloadedFileIfOwned(existing.localUri);
    }
    await dbDeleteLocalTrack(trackId);
    await get().refreshLibrary();
  },

  removeLocalTracksBulk: async (trackIds) => {
    if (trackIds.length === 0) return { deletedFiles: 0, removed: 0 };
    const idSet = new Set(trackIds);
    let deletedFiles = 0;

    for (const track of get().localTracks) {
      if (idSet.has(track.id) && track.localUri) {
        const before = track.id.startsWith('local_dl_');
        deleteDownloadedFileIfOwned(track.localUri);
        if (before) deletedFiles += 1;
      }
    }

    await dbDeleteLocalTracksBulk(trackIds);
    await get().refreshLibrary();
    return { deletedFiles, removed: trackIds.length };
  },

  saveYouTubeApiKey: async (key) => {
    const cleaned = key.trim();
    await setSetting(YT_API_KEY_SETTING, cleaned);
    set({ youtubeApiKey: cleaned });
  },

  clearYouTubeCache: async () => {
    await dbClearYouTubeCache();
    set({ youtubeCacheCount: 0 });
  },

  refreshYouTubeCacheCount: async () => {
    const count = await getYouTubeCacheCount();
    set({ youtubeCacheCount: count });
  },

  exportBackup: async () => {
    return exportLibraryBackup();
  },

  importBackup: async () => {
    const result = await importLibraryBackup();
    if (!result.canceled) {
      await get().refreshLibrary();
    }
    return result;
  },
}));
