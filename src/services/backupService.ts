import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { buildBackupPayload, restoreBackupPayload } from '@/db/database';
import type { BackupPayload } from '@/types/music';

export async function exportLibraryBackup(): Promise<{ uri: string; shared: boolean }> {
  const payload = await buildBackupPayload();
  const stamp = new Date().toISOString().slice(0, 10);
  const file = new File(Paths.cache, `pulse-music-backup-${stamp}.json`);
  await file.write(JSON.stringify(payload, null, 2));

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/json',
      dialogTitle: 'Export Pulse Music Backup',
      UTI: 'public.json',
    });
  }

  return { uri: file.uri, shared: canShare };
}

export async function importLibraryBackup(): Promise<{
  canceled: boolean;
  tracksRestored: number;
  playlistsRestored: number;
  likedRestored: number;
}> {
  const res = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    multiple: false,
    copyToCacheDirectory: true,
  });

  if (res.canceled || !res.assets?.[0]?.uri) {
    return {
      canceled: true,
      tracksRestored: 0,
      playlistsRestored: 0,
      likedRestored: 0,
    };
  }

  const file = new File(res.assets[0].uri);
  const raw = await file.text();
  const parsed = JSON.parse(raw) as BackupPayload;
  const stats = await restoreBackupPayload(parsed);

  return {
    canceled: false,
    ...stats,
  };
}
