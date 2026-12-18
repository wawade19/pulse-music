import { Directory, File, Paths } from 'expo-file-system';
import { upsertTrack } from '@/db/database';
import type { Track } from '@/types/music';

const AUDIUS_APP_NAME = 'PulseMusic';
let cachedAudiusHost: string | null = null;

interface AudiusTrack {
  id?: string;
  title?: string;
  duration?: number;
  artwork?: {
    '150x150'?: string;
    '480x480'?: string;
    '1000x1000'?: string;
  };
  user?: {
    name?: string;
    handle?: string;
  };
  genre?: string;
}

interface ArchiveDoc {
  identifier?: string;
  title?: string;
  creator?: string | string[];
}

interface ArchiveFile {
  name?: string;
  format?: string;
  length?: string;
}

async function getAudiusHost(): Promise<string> {
  if (cachedAudiusHost) return cachedAudiusHost;
  const res = await fetch('https://api.audius.co');
  if (!res.ok) {
    throw new Error('Could not reach Audius discovery server.');
  }
  const json = (await res.json()) as { data?: string[] };
  const host = json.data?.[0];
  if (!host) {
    throw new Error('No Audius discovery host available.');
  }
  cachedAudiusHost = host.replace(/\/+$/, '');
  return cachedAudiusHost;
}

async function searchAudiusTracks(query: string): Promise<Track[]> {
  try {
    const host = await getAudiusHost();
    const url = `${host}/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=${AUDIUS_APP_NAME}&limit=16`;
    const res = await fetch(url);
    if (!res.ok) {
      cachedAudiusHost = null;
      return [];
    }
    const json = (await res.json()) as { data?: AudiusTrack[] };
    const tracks: Track[] = [];

    for (const item of json.data ?? []) {
      if (!item.id || !item.title) continue;
      const artist = item.user?.name || item.user?.handle || 'Audius Artist';
      const streamUrl = `${host}/v1/tracks/${encodeURIComponent(item.id)}/stream?app_name=${AUDIUS_APP_NAME}`;
      const artwork =
        item.artwork?.['480x480'] ??
        item.artwork?.['1000x1000'] ??
        item.artwork?.['150x150'] ??
        null;

      tracks.push({
        id: `audius_${item.id}`,
        title: item.title,
        artist,
        album: item.genre ? `Audius · ${item.genre}` : 'Audius Free',
        durationSec: Math.round(item.duration ?? 0),
        artworkUrl: artwork,
        source: 'online',
        downloadUrl: streamUrl,
        previewUrl: streamUrl,
      });
    }

    return tracks;
  } catch {
    return [];
  }
}

async function searchInternetArchiveTracks(query: string): Promise<Track[]> {
  try {
    const q = `(${query}) AND mediatype:audio AND format:"VBR MP3"`;
    const params = new URLSearchParams({
      q,
      output: 'json',
      rows: '6',
    });
    params.append('fl[]', 'identifier');
    params.append('fl[]', 'title');
    params.append('fl[]', 'creator');

    const res = await fetch(`https://archive.org/advancedsearch.php?${params.toString()}`);
    if (!res.ok) return [];
    const json = (await res.json()) as { response?: { docs?: ArchiveDoc[] } };
    const docs = json.response?.docs ?? [];

    const results = await Promise.all(
      docs.map(async (doc): Promise<Track | null> => {
        if (!doc.identifier || !doc.title) return null;
        try {
          const metaRes = await fetch(
            `https://archive.org/metadata/${encodeURIComponent(doc.identifier)}/files`
          );
          if (!metaRes.ok) return null;
          const metaJson = (await metaRes.json()) as { result?: ArchiveFile[] };
          const mp3 = (metaJson.result ?? []).find(
            (f) =>
              f.name &&
              f.name.toLowerCase().endsWith('.mp3') &&
              !f.name.toLowerCase().includes('_64kb')
          );
          if (!mp3?.name) return null;

          const artist = Array.isArray(doc.creator)
            ? doc.creator[0] || 'Internet Archive'
            : doc.creator || 'Internet Archive';
          const downloadUrl = `https://archive.org/download/${encodeURIComponent(
            doc.identifier
          )}/${encodeURIComponent(mp3.name)}`;
          const duration = mp3.length ? Math.round(Number(mp3.length) || 0) : 0;

          return {
            id: `ia_${doc.identifier}`,
            title: doc.title,
            artist,
            album: 'Internet Archive',
            durationSec: duration,
            artworkUrl: `https://archive.org/services/img/${encodeURIComponent(doc.identifier)}`,
            source: 'online',
            downloadUrl,
            previewUrl: downloadUrl,
          };
        } catch {
          return null;
        }
      })
    );

    return results.filter((t): t is Track => t !== null);
  } catch {
    return [];
  }
}

/**
 * Searches free, open-licensed catalogs (Audius + Internet Archive) for tracks
 * that can be legally streamed and 1-tap downloaded for offline playback.
 */
export async function searchFreeDownloadableTracks(query: string): Promise<Track[]> {
  const clean = query.trim();
  if (!clean) return [];

  const [audius, archive] = await Promise.all([
    searchAudiusTracks(clean),
    searchInternetArchiveTracks(clean),
  ]);

  return [...audius, ...archive];
}

export function getDownloadedTrackId(sourceTrackId: string): string {
  const safe = sourceTrackId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `local_dl_${safe}`;
}

export function getDownloadsDirectory(): Directory {
  const dir = new Directory(Paths.document, 'downloads');
  if (!dir.exists) {
    dir.create({ idempotent: true, intermediates: true });
  }
  return dir;
}

/**
 * Downloads a free-catalog track into Pulse Music's private persistent storage
 * (`Paths.document/downloads/`) and saves it as an offline local track in SQLite.
 */
export async function downloadFreeTrackOffline(track: Track): Promise<Track> {
  const url = track.downloadUrl || track.previewUrl;
  if (!url) {
    throw new Error('This track does not have a direct download URL.');
  }

  const dir = getDownloadsDirectory();
  const safeFileBase = track.id.replace(/[^a-zA-Z0-9_-]/g, '_');
  const destFile = new File(dir, `${safeFileBase}.mp3`);

  const downloaded = await File.downloadFileAsync(url, destFile, { idempotent: true });

  const offlineTrack: Track = {
    id: getDownloadedTrackId(track.id),
    title: track.title,
    artist: track.artist,
    album: 'Downloaded Offline',
    durationSec: track.durationSec,
    artworkUrl: track.artworkUrl ?? null,
    source: 'local',
    localUri: downloaded.uri,
    createdAt: Date.now(),
  };

  await upsertTrack(offlineTrack);
  return offlineTrack;
}

/**
 * Safely deletes an audio file from disk ONLY if it was downloaded inside
 * Pulse Music's own `downloads/` folder (never touches user-owned Music/Downloads files).
 */
export function isOwnedDownloadUri(uri?: string | null): boolean {
  if (!uri) return false;
  try {
    const dirUri = new Directory(Paths.document, 'downloads').uri;
    return uri.startsWith(dirUri);
  } catch {
    return false;
  }
}

export function deleteDownloadedFileIfOwned(uri?: string | null): void {
  if (!uri || !isOwnedDownloadUri(uri)) return;
  try {
    const file = new File(uri);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Ignore file-already-deleted errors
  }
}
