import * as DocumentPicker from 'expo-document-picker';
import {
  AssetField,
  getPermissionsAsync,
  MediaType,
  Query,
  requestPermissionsAsync,
} from 'expo-media-library';
import { Platform } from 'react-native';
import { upsertTracks } from '@/db/database';
import type { Track } from '@/types/music';

function stripExtension(filename: string): string {
  return filename.replace(/\.[^/.]+$/, '').trim();
}

function parseFilenameMetadata(filename: string): { title: string; artist: string } {
  const clean = stripExtension(filename).replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  const dashSplit = clean.split(' - ');
  if (dashSplit.length >= 2) {
    const artist = dashSplit[0].trim();
    const title = dashSplit.slice(1).join(' - ').trim();
    if (artist && title) {
      return { artist, title };
    }
  }
  return {
    title: clean || 'Unknown Track',
    artist: 'Local Audio',
  };
}

/**
 * Scans the Android device's audio library via Expo SDK 58 `expo-media-library`
 * Query API and saves discovered MP3/FLAC/M4A/WAV/OGG files into local SQLite.
 */
export async function scanDeviceAudioFiles(): Promise<{
  importedCount: number;
  permissionDenied: boolean;
}> {
  if (Platform.OS === 'web') {
    return { importedCount: 0, permissionDenied: false };
  }

  const perm = await requestPermissionsAsync(false, ['audio']);
  if (!perm.granted) {
    return { importedCount: 0, permissionDenied: true };
  }

  const assets = await new Query()
    .eq(AssetField.MEDIA_TYPE, MediaType.AUDIO)
    .limit(500)
    .exe();

  const tracks: Track[] = [];
  const batchSize = 25;

  for (let i = 0; i < assets.length; i += batchSize) {
    const batch = assets.slice(i, i + batchSize);
    const infos = await Promise.all(
      batch.map((asset) => asset.getInfo().catch(() => null))
    );

    for (const info of infos) {
      if (!info || !info.uri) continue;
      // Skip tiny notification/ringtone clips under 5 seconds
      if (info.duration !== null && info.duration > 0 && info.duration < 5) continue;

      const { title, artist } = parseFilenameMetadata(info.filename || 'Audio Track');
      tracks.push({
        id: `local_ml_${info.id}`,
        title,
        artist,
        album: 'On This Device',
        durationSec: Math.round(info.duration ?? 0),
        artworkUrl: null,
        source: 'local',
        localUri: info.uri,
        createdAt: info.creationTime ? Math.round(info.creationTime * 1000) : Date.now(),
      });
    }
  }

  await upsertTracks(tracks);
  return { importedCount: tracks.length, permissionDenied: false };
}

/**
 * Silently scans Android audio files ONLY if permission was already granted.
 * Used on app startup so new MP3/FLAC files in Music/Downloads appear automatically
 * without popping up a permission dialog every time.
 */
export async function silentAutoScanDeviceAudioFiles(): Promise<number> {
  if (Platform.OS === 'web') return 0;
  try {
    const perm = await getPermissionsAsync(false, ['audio']);
    if (!perm.granted) return 0;
    const res = await scanDeviceAudioFiles();
    return res.importedCount;
  } catch {
    return 0;
  }
}

/**
 * Lets the user manually pick one or more local audio files (works on Android,
 * iOS, and inside Expo Go without requiring broad media permissions).
 */
export async function importAudioFilesManually(): Promise<Track[]> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'audio/*',
    multiple: true,
    copyToCacheDirectory: false,
  });

  if (result.canceled || !result.assets?.length) {
    return [];
  }

  const tracks: Track[] = result.assets.map((asset, idx) => {
    const { title, artist } = parseFilenameMetadata(asset.name || `Audio ${idx + 1}`);
    const safeId = `local_doc_${encodeURIComponent(asset.uri).slice(-48)}`;
    return {
      id: safeId,
      title,
      artist,
      album: 'Imported Files',
      durationSec: 0,
      artworkUrl: null,
      source: 'local',
      localUri: asset.uri,
      createdAt: Date.now(),
    };
  });

  await upsertTracks(tracks);
  return tracks;
}
