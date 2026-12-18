import * as SQLite from 'expo-sqlite';
import type { BackupPayload, Playlist, Track } from '@/types/music';

const DB_NAME = 'pulse_music_v1.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

interface TrackRow {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration_sec: number;
  artwork_url: string | null;
  source: 'online' | 'local';
  local_uri: string | null;
  youtube_video_id: string | null;
  preview_url: string | null;
  accent_color: string | null;
  created_at: number;
}

interface PlaylistRow {
  id: string;
  name: string;
  description: string;
  artwork_url: string | null;
  accent_color: string | null;
  created_at: number;
  track_count: number;
}

function rowToTrack(row: TrackRow): Track {
  return {
    id: row.id,
    title: row.title,
    artist: row.artist,
    album: row.album,
    durationSec: row.duration_sec,
    artworkUrl: row.artwork_url,
    source: row.source,
    localUri: row.local_uri,
    youtubeVideoId: row.youtube_video_id,
    previewUrl: row.preview_url,
    accentColor: row.accent_color,
    createdAt: row.created_at,
  };
}

function rowToPlaylist(row: PlaylistRow): Playlist {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    artworkUrl: row.artwork_url,
    accentColor: row.accent_color,
    createdAt: row.created_at,
    trackCount: row.track_count ?? 0,
  };
}

export function normalizeTrackCacheKey(artist: string, title: string): string {
  return `${artist} ${title}`
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS tracks (
          id TEXT PRIMARY KEY NOT NULL,
          title TEXT NOT NULL,
          artist TEXT NOT NULL,
          album TEXT NOT NULL DEFAULT '',
          duration_sec REAL NOT NULL DEFAULT 0,
          artwork_url TEXT,
          source TEXT NOT NULL CHECK(source IN ('online', 'local')),
          local_uri TEXT,
          youtube_video_id TEXT,
          preview_url TEXT,
          accent_color TEXT,
          created_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS liked_tracks (
          track_id TEXT PRIMARY KEY NOT NULL,
          liked_at INTEGER NOT NULL,
          FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS playlists (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          artwork_url TEXT,
          accent_color TEXT,
          created_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS playlist_tracks (
          playlist_id TEXT NOT NULL,
          track_id TEXT NOT NULL,
          position INTEGER NOT NULL DEFAULT 0,
          added_at INTEGER NOT NULL,
          PRIMARY KEY (playlist_id, track_id),
          FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
          FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
        );

        CREATE TABLE IF NOT EXISTS youtube_cache (
          cache_key TEXT PRIMARY KEY NOT NULL,
          video_id TEXT NOT NULL,
          resolved_at INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS settings (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_tracks_source ON tracks(source);
        CREATE INDEX IF NOT EXISTS idx_playlist_tracks_order ON playlist_tracks(playlist_id, position);
      `);
      return db;
    })();
  }
  return dbPromise;
}

export async function upsertTrack(track: Track): Promise<void> {
  const db = await getDb();
  const now = track.createdAt ?? Date.now();
  await db.runAsync(
    `INSERT INTO tracks (
      id, title, artist, album, duration_sec, artwork_url,
      source, local_uri, youtube_video_id, preview_url, accent_color, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      artist = excluded.artist,
      album = excluded.album,
      duration_sec = CASE WHEN excluded.duration_sec > 0 THEN excluded.duration_sec ELSE tracks.duration_sec END,
      artwork_url = COALESCE(excluded.artwork_url, tracks.artwork_url),
      local_uri = COALESCE(excluded.local_uri, tracks.local_uri),
      youtube_video_id = COALESCE(excluded.youtube_video_id, tracks.youtube_video_id),
      preview_url = COALESCE(excluded.preview_url, tracks.preview_url),
      accent_color = COALESCE(excluded.accent_color, tracks.accent_color)`,
    [
      track.id,
      track.title,
      track.artist,
      track.album ?? '',
      track.durationSec ?? 0,
      track.artworkUrl ?? null,
      track.source,
      track.localUri ?? null,
      track.youtubeVideoId ?? null,
      track.previewUrl ?? null,
      track.accentColor ?? null,
      now,
    ]
  );
}

export async function upsertTracks(tracks: Track[]): Promise<void> {
  if (tracks.length === 0) return;
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const track of tracks) {
      await upsertTrack(track);
    }
  });
}

export async function getLocalTracks(): Promise<Track[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<TrackRow>(
    `SELECT * FROM tracks WHERE source = 'local' ORDER BY title COLLATE NOCASE ASC`
  );
  return rows.map(rowToTrack);
}

export async function searchLocalTracks(query: string): Promise<Track[]> {
  const db = await getDb();
  const pattern = `%${query.trim()}%`;
  const rows = await db.getAllAsync<TrackRow>(
    `SELECT * FROM tracks
     WHERE source = 'local'
       AND (title LIKE ? COLLATE NOCASE OR artist LIKE ? COLLATE NOCASE OR album LIKE ? COLLATE NOCASE)
     ORDER BY title COLLATE NOCASE ASC
     LIMIT 50`,
    [pattern, pattern, pattern]
  );
  return rows.map(rowToTrack);
}

export async function deleteLocalTrack(trackId: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(`DELETE FROM tracks WHERE id = ? AND source = 'local'`, [trackId]);
}

export async function deleteLocalTracksBulk(trackIds: string[]): Promise<void> {
  if (trackIds.length === 0) return;
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const id of trackIds) {
      await db.runAsync(`DELETE FROM tracks WHERE id = ? AND source = 'local'`, [id]);
    }
  });
}

export async function unlikeTracksBulk(trackIds: string[]): Promise<void> {
  if (trackIds.length === 0) return;
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const id of trackIds) {
      await db.runAsync(`DELETE FROM liked_tracks WHERE track_id = ?`, [id]);
    }
  });
}

export async function getLikedTracks(): Promise<Track[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<TrackRow>(
    `SELECT t.* FROM tracks t
     INNER JOIN liked_tracks l ON l.track_id = t.id
     ORDER BY l.liked_at DESC`
  );
  return rows.map(rowToTrack);
}

export async function getLikedTrackIds(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ track_id: string }>(`SELECT track_id FROM liked_tracks`);
  return rows.map((r) => r.track_id);
}

export async function toggleLikeTrack(track: Track): Promise<boolean> {
  const db = await getDb();
  await upsertTrack(track);
  const existing = await db.getFirstAsync<{ track_id: string }>(
    `SELECT track_id FROM liked_tracks WHERE track_id = ?`,
    [track.id]
  );
  if (existing) {
    await db.runAsync(`DELETE FROM liked_tracks WHERE track_id = ?`, [track.id]);
    return false;
  }
  await db.runAsync(`INSERT INTO liked_tracks (track_id, liked_at) VALUES (?, ?)`, [
    track.id,
    Date.now(),
  ]);
  return true;
}

export async function getPlaylists(): Promise<Playlist[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<PlaylistRow>(
    `SELECT
      p.id, p.name, p.description, p.accent_color, p.created_at,
      COALESCE(
        p.artwork_url,
        (
          SELECT t.artwork_url
          FROM playlist_tracks pt
          INNER JOIN tracks t ON t.id = pt.track_id
          WHERE pt.playlist_id = p.id AND t.artwork_url IS NOT NULL
          ORDER BY pt.position ASC
          LIMIT 1
        )
      ) AS artwork_url,
      (SELECT COUNT(*) FROM playlist_tracks pt WHERE pt.playlist_id = p.id) AS track_count
     FROM playlists p
     ORDER BY p.created_at DESC`
  );
  return rows.map(rowToPlaylist);
}

export async function getPlaylistById(playlistId: string): Promise<Playlist | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<PlaylistRow>(
    `SELECT
      p.id, p.name, p.description, p.accent_color, p.created_at,
      COALESCE(
        p.artwork_url,
        (
          SELECT t.artwork_url
          FROM playlist_tracks pt
          INNER JOIN tracks t ON t.id = pt.track_id
          WHERE pt.playlist_id = p.id AND t.artwork_url IS NOT NULL
          ORDER BY pt.position ASC
          LIMIT 1
        )
      ) AS artwork_url,
      (SELECT COUNT(*) FROM playlist_tracks pt WHERE pt.playlist_id = p.id) AS track_count
     FROM playlists p
     WHERE p.id = ?`,
    [playlistId]
  );
  return row ? rowToPlaylist(row) : null;
}

export async function createPlaylist(name: string, description = ''): Promise<Playlist> {
  const db = await getDb();
  const id = `pl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const createdAt = Date.now();
  await db.runAsync(
    `INSERT INTO playlists (id, name, description, artwork_url, accent_color, created_at)
     VALUES (?, ?, ?, NULL, NULL, ?)`,
    [id, name.trim(), description.trim(), createdAt]
  );
  return {
    id,
    name: name.trim(),
    description: description.trim(),
    artworkUrl: null,
    accentColor: null,
    createdAt,
    trackCount: 0,
  };
}

export async function renamePlaylist(
  playlistId: string,
  name: string,
  description = ''
): Promise<void> {
  const db = await getDb();
  await db.runAsync(`UPDATE playlists SET name = ?, description = ? WHERE id = ?`, [
    name.trim(),
    description.trim(),
    playlistId,
  ]);
}

export async function deletePlaylist(playlistId: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(`DELETE FROM playlists WHERE id = ?`, [playlistId]);
}

export async function getPlaylistTracks(playlistId: string): Promise<Track[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<TrackRow>(
    `SELECT t.* FROM tracks t
     INNER JOIN playlist_tracks pt ON pt.track_id = t.id
     WHERE pt.playlist_id = ?
     ORDER BY pt.position ASC, pt.added_at ASC`,
    [playlistId]
  );
  return rows.map(rowToTrack);
}

export async function addTrackToPlaylist(playlistId: string, track: Track): Promise<void> {
  const db = await getDb();
  await upsertTrack(track);
  const maxRow = await db.getFirstAsync<{ max_pos: number | null }>(
    `SELECT MAX(position) AS max_pos FROM playlist_tracks WHERE playlist_id = ?`,
    [playlistId]
  );
  const nextPos = (maxRow?.max_pos ?? -1) + 1;
  await db.runAsync(
    `INSERT OR IGNORE INTO playlist_tracks (playlist_id, track_id, position, added_at)
     VALUES (?, ?, ?, ?)`,
    [playlistId, track.id, nextPos, Date.now()]
  );
}

export async function removeTrackFromPlaylist(playlistId: string, trackId: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `DELETE FROM playlist_tracks WHERE playlist_id = ? AND track_id = ?`,
    [playlistId, trackId]
  );
}

export async function removeTracksFromPlaylistBulk(
  playlistId: string,
  trackIds: string[]
): Promise<void> {
  if (trackIds.length === 0) return;
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const trackId of trackIds) {
      await db.runAsync(
        `DELETE FROM playlist_tracks WHERE playlist_id = ? AND track_id = ?`,
        [playlistId, trackId]
      );
    }
  });
}

export async function getCachedYouTubeId(artist: string, title: string): Promise<string | null> {
  const db = await getDb();
  const key = normalizeTrackCacheKey(artist, title);
  const row = await db.getFirstAsync<{ video_id: string }>(
    `SELECT video_id FROM youtube_cache WHERE cache_key = ?`,
    [key]
  );
  return row?.video_id ?? null;
}

export async function setCachedYouTubeId(
  artist: string,
  title: string,
  videoId: string,
  trackId?: string
): Promise<void> {
  const db = await getDb();
  const key = normalizeTrackCacheKey(artist, title);
  await db.runAsync(
    `INSERT INTO youtube_cache (cache_key, video_id, resolved_at)
     VALUES (?, ?, ?)
     ON CONFLICT(cache_key) DO UPDATE SET video_id = excluded.video_id, resolved_at = excluded.resolved_at`,
    [key, videoId, Date.now()]
  );
  if (trackId) {
    await db.runAsync(`UPDATE tracks SET youtube_video_id = ? WHERE id = ?`, [videoId, trackId]);
  }
}

export async function getYouTubeCacheCount(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) AS count FROM youtube_cache`
  );
  return row?.count ?? 0;
}

export async function clearYouTubeCache(): Promise<void> {
  const db = await getDb();
  await db.runAsync(`DELETE FROM youtube_cache`);
  await db.runAsync(`UPDATE tracks SET youtube_video_id = NULL WHERE source = 'online'`);
}

export async function getSetting(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM settings WHERE key = ?`,
    [key]
  );
  return row?.value ?? null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [key, value]
  );
}

export async function buildBackupPayload(): Promise<BackupPayload> {
  const db = await getDb();
  const trackRows = await db.getAllAsync<TrackRow>(`SELECT * FROM tracks`);
  const likedRows = await db.getAllAsync<{ track_id: string; liked_at: number }>(
    `SELECT track_id, liked_at FROM liked_tracks`
  );
  const playlistRows = await db.getAllAsync<{
    id: string;
    name: string;
    description: string;
    artwork_url: string | null;
    accent_color: string | null;
    created_at: number;
  }>(`SELECT id, name, description, artwork_url, accent_color, created_at FROM playlists`);
  const ptRows = await db.getAllAsync<{
    playlist_id: string;
    track_id: string;
    position: number;
    added_at: number;
  }>(`SELECT playlist_id, track_id, position, added_at FROM playlist_tracks`);
  const cacheRows = await db.getAllAsync<{
    cache_key: string;
    video_id: string;
    resolved_at: number;
  }>(`SELECT cache_key, video_id, resolved_at FROM youtube_cache`);

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    tracks: trackRows.map(rowToTrack),
    likedTrackIds: likedRows.map((r) => ({ trackId: r.track_id, likedAt: r.liked_at })),
    playlists: playlistRows.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      artworkUrl: r.artwork_url,
      accentColor: r.accent_color,
      createdAt: r.created_at,
    })),
    playlistTracks: ptRows.map((r) => ({
      playlistId: r.playlist_id,
      trackId: r.track_id,
      position: r.position,
      addedAt: r.added_at,
    })),
    youtubeCache: cacheRows.map((r) => ({
      cacheKey: r.cache_key,
      videoId: r.video_id,
      resolvedAt: r.resolved_at,
    })),
  };
}

export async function restoreBackupPayload(payload: BackupPayload): Promise<{
  tracksRestored: number;
  playlistsRestored: number;
  likedRestored: number;
}> {
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.tracks)) {
    throw new Error('Invalid backup file format.');
  }

  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const track of payload.tracks) {
      await upsertTrack(track);
    }

    for (const pl of payload.playlists ?? []) {
      await db.runAsync(
        `INSERT OR REPLACE INTO playlists (id, name, description, artwork_url, accent_color, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          pl.id,
          pl.name,
          pl.description ?? '',
          pl.artworkUrl ?? null,
          pl.accentColor ?? null,
          pl.createdAt ?? Date.now(),
        ]
      );
    }

    for (const liked of payload.likedTrackIds ?? []) {
      await db.runAsync(
        `INSERT OR IGNORE INTO liked_tracks (track_id, liked_at) VALUES (?, ?)`,
        [liked.trackId, liked.likedAt ?? Date.now()]
      );
    }

    for (const pt of payload.playlistTracks ?? []) {
      await db.runAsync(
        `INSERT OR IGNORE INTO playlist_tracks (playlist_id, track_id, position, added_at)
         VALUES (?, ?, ?, ?)`,
        [pt.playlistId, pt.trackId, pt.position ?? 0, pt.addedAt ?? Date.now()]
      );
    }

    for (const entry of payload.youtubeCache ?? []) {
      await db.runAsync(
        `INSERT OR REPLACE INTO youtube_cache (cache_key, video_id, resolved_at)
         VALUES (?, ?, ?)`,
        [entry.cacheKey, entry.videoId, entry.resolvedAt ?? Date.now()]
      );
    }
  });

  return {
    tracksRestored: payload.tracks.length,
    playlistsRestored: payload.playlists?.length ?? 0,
    likedRestored: payload.likedTrackIds?.length ?? 0,
  };
}
