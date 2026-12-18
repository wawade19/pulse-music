import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePipBottomPadding } from '@/hooks/usePipBottomPadding';
import { useLibraryStore } from '@/store/libraryStore';
import { usePlayerStore } from '@/store/playerStore';
import { getGlowPalette, THEME } from '@/theme/colors';

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const youtubeApiKey = useLibraryStore((s) => s.youtubeApiKey);
  const youtubeCacheCount = useLibraryStore((s) => s.youtubeCacheCount);
  const localTracksCount = useLibraryStore((s) => s.localTracks.length);
  const playlistsCount = useLibraryStore((s) => s.playlists.length);
  const likedCount = useLibraryStore((s) => s.likedTracks.length);
  const isScanning = useLibraryStore((s) => s.isScanning);

  const saveYouTubeApiKey = useLibraryStore((s) => s.saveYouTubeApiKey);
  const clearYouTubeCache = useLibraryStore((s) => s.clearYouTubeCache);
  const scanLocalMusic = useLibraryStore((s) => s.scanLocalMusic);
  const importLocalFiles = useLibraryStore((s) => s.importLocalFiles);
  const exportBackup = useLibraryStore((s) => s.exportBackup);
  const importBackup = useLibraryStore((s) => s.importBackup);

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const bottomPadding = usePipBottomPadding(32);
  const glow = getGlowPalette(
    currentTrack ? currentTrack.artworkUrl || `${currentTrack.artist}-${currentTrack.title}` : 'settings'
  );

  const [keyDraft, setKeyDraft] = useState(youtubeApiKey);
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    setKeyDraft(youtubeApiKey);
  }, [youtubeApiKey]);

  const handleSaveKey = async () => {
    await saveYouTubeApiKey(keyDraft);
    Alert.alert(
      'Saved',
      keyDraft.trim()
        ? 'YouTube Data API v3 key saved locally on your device.'
        : 'YouTube API key cleared. Online songs will play 30s previews unless cached.'
    );
  };

  const handleClearCache = () => {
    Alert.alert(
      'Clear YouTube Cache',
      `Clear ${youtubeCacheCount} cached track-to-YouTube mappings? Songs will re-resolve on next play.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: async () => {
            await clearYouTubeCache();
            Alert.alert('Cleared', 'YouTube video ID cache cleared.');
          },
        },
      ]
    );
  };

  const handleExport = async () => {
    try {
      const res = await exportBackup();
      if (!res.shared) {
        Alert.alert('Backup Created', `Saved to ${res.uri}`);
      }
    } catch (err) {
      Alert.alert('Export Failed', err instanceof Error ? err.message : 'Could not export backup.');
    }
  };

  const handleImport = async () => {
    try {
      const res = await importBackup();
      if (!res.canceled) {
        Alert.alert(
          'Backup Restored',
          `Restored ${res.playlistsRestored} playlists, ${res.likedRestored} liked songs, and ${res.tracksRestored} tracks.`
        );
      }
    } catch (err) {
      Alert.alert(
        'Import Failed',
        err instanceof Error ? err.message : 'Could not read that JSON backup file.'
      );
    }
  };

  const handleScan = async () => {
    const res = await scanLocalMusic();
    if (res.permissionDenied) {
      Alert.alert('Permission Denied', 'Enable audio access in Android settings or use Import Files.');
    } else {
      Alert.alert('Scan Complete', `Indexed ${res.importedCount} local audio files.`);
    }
  };

  return (
    <View style={styles.screen}>
      <LinearGradient
        colors={[glow.glowMid, THEME.bg]}
        locations={[0, 0.35]}
        style={StyleSheet.absoluteFill}
      />

      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Text style={styles.screenTitle}>Settings</Text>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, { paddingBottom: bottomPadding }]}>
        {/* YouTube Data API v3 Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="logo-youtube" size={22} color="#FF4E45" />
            <Text style={styles.cardTitle}>YouTube Data API v3 (Free)</Text>
            <View
              style={[
                styles.statusPill,
                {
                  backgroundColor: youtubeApiKey.trim()
                    ? 'rgba(52, 211, 153, 0.18)'
                    : 'rgba(255, 180, 84, 0.18)',
                },
              ]}
            >
              <Text
                style={[
                  styles.statusPillText,
                  { color: youtubeApiKey.trim() ? '#34D399' : THEME.warning },
                ]}
              >
                {youtubeApiKey.trim() ? 'Connected' : 'Preview Mode'}
              </Text>
            </View>
          </View>

          <Text style={styles.cardDesc}>
            Add a free Google Cloud YouTube Data API v3 key to play full mainstream tracks inside
            Pulse Music. Resolved video IDs are cached forever in SQLite so replays spend 0 quota.
          </Text>

          <View style={styles.inputRow}>
            <TextInput
              value={keyDraft}
              onChangeText={setKeyDraft}
              placeholder="AIzaSy..."
              placeholderTextColor={THEME.textMuted}
              secureTextEntry={!showKey}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.input}
            />
            <Pressable onPress={() => setShowKey((v) => !v)} style={styles.eyeBtn}>
              <Ionicons
                name={showKey ? 'eye-off-outline' : 'eye-outline'}
                size={20}
                color={THEME.textSecondary}
              />
            </Pressable>
          </View>

          <View style={styles.btnRow}>
            <Pressable
              onPress={handleSaveKey}
              style={[styles.primaryBtn, { backgroundColor: glow.accent }]}
            >
              <Text style={styles.primaryBtnText}>Save Key</Text>
            </Pressable>
            <Pressable onPress={handleClearCache} style={styles.secondaryBtn}>
              <Text style={styles.secondaryBtnText}>
                Clear Cache ({youtubeCacheCount})
              </Text>
            </Pressable>
          </View>

          <View style={styles.guideBox}>
            <Text style={styles.guideTitle}>How to get your free key ($0, no credit card):</Text>
            <Text style={styles.guideStep}>1. Open console.cloud.google.com and create a project.</Text>
            <Text style={styles.guideStep}>2. Go to APIs & Services → Library → enable "YouTube Data API v3".</Text>
            <Text style={styles.guideStep}>3. Go to Credentials → Create Credentials → API Key and paste it above.</Text>
          </View>
        </View>

        {/* Local Music Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="musical-notes" size={20} color={glow.accent} />
            <Text style={styles.cardTitle}>Offline Phone Library</Text>
          </View>
          <Text style={styles.cardDesc}>
            Currently indexed: {localTracksCount} local audio{' '}
            {localTracksCount === 1 ? 'file' : 'files'}. Plays 100% offline with zero internet.
          </Text>
          <View style={styles.btnRow}>
            <Pressable onPress={handleScan} disabled={isScanning} style={styles.secondaryBtn}>
              <Ionicons name="refresh" size={16} color={THEME.textPrimary} />
              <Text style={styles.secondaryBtnText}>
                {isScanning ? 'Scanning...' : 'Rescan Phone'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => importLocalFiles().catch(() => {})}
              disabled={isScanning}
              style={styles.secondaryBtn}
            >
              <Ionicons name="folder-open-outline" size={16} color={THEME.textPrimary} />
              <Text style={styles.secondaryBtnText}>Import Files</Text>
            </Pressable>
          </View>
        </View>

        {/* Backup & Restore Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="archive-outline" size={20} color={glow.accent} />
            <Text style={styles.cardTitle}>Backup & Restore (JSON)</Text>
          </View>
          <Text style={styles.cardDesc}>
            All data lives privately in on-device SQLite ({playlistsCount} playlists, {likedCount}{' '}
            liked songs, {youtubeCacheCount} cached tracks). Export a JSON backup anytime.
          </Text>
          <View style={styles.btnRow}>
            <Pressable onPress={handleExport} style={styles.secondaryBtn}>
              <Ionicons name="share-outline" size={16} color={THEME.textPrimary} />
              <Text style={styles.secondaryBtnText}>Export JSON</Text>
            </Pressable>
            <Pressable onPress={handleImport} style={styles.secondaryBtn}>
              <Ionicons name="download-outline" size={16} color={THEME.textPrimary} />
              <Text style={styles.secondaryBtnText}>Import JSON</Text>
            </Pressable>
          </View>
        </View>

        {/* About Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Ionicons name="sparkles-outline" size={20} color={glow.accent} />
            <Text style={styles.cardTitle}>Pulse Music · v1.0</Text>
          </View>
          <Text style={styles.cardDesc}>
            Built with React Native + Expo SDK 58 ($0 forever — local SQLite, zero backend fees,
            free hybrid discovery + official YouTube embed + offline phone audio).
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: THEME.bg,
  },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  screenTitle: {
    color: THEME.textPrimary,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 32,
    gap: 14,
  },
  card: {
    backgroundColor: THEME.bgElevated,
    borderRadius: 18,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    color: THEME.textPrimary,
    fontSize: 16,
    fontWeight: '700',
    flex: 1,
  },
  statusPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  cardDesc: {
    color: THEME.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.bgCard,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.borderStrong,
    paddingHorizontal: 12,
  },
  input: {
    flex: 1,
    color: THEME.textPrimary,
    height: 44,
    fontSize: 14,
  },
  eyeBtn: {
    padding: 6,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  primaryBtn: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#09090D',
    fontSize: 14,
    fontWeight: '800',
  },
  secondaryBtn: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    backgroundColor: THEME.bgCard,
    borderWidth: 1,
    borderColor: THEME.borderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryBtnText: {
    color: THEME.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  guideBox: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  guideTitle: {
    color: THEME.textPrimary,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 2,
  },
  guideStep: {
    color: THEME.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
});
