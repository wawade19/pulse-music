import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TrackActionSheet } from '@/components/TrackActionSheet';
import { TrackArtwork } from '@/components/TrackArtwork';
import { TrackRow } from '@/components/TrackRow';
import { usePipBottomPadding } from '@/hooks/usePipBottomPadding';
import { useLibraryStore } from '@/store/libraryStore';
import { usePlayerStore } from '@/store/playerStore';
import { getGlowPalette, THEME } from '@/theme/colors';
import type { Track } from '@/types/music';

type LibraryFilter = 'all' | 'playlists' | 'local';

export default function LibraryScreen() {
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [actionTrack, setActionTrack] = useState<Track | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [refreshing, setRefreshing] = useState(false);

  const playlists = useLibraryStore((s) => s.playlists);
  const likedTracks = useLibraryStore((s) => s.likedTracks);
  const localTracks = useLibraryStore((s) => s.localTracks);
  const isScanning = useLibraryStore((s) => s.isScanning);
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);
  const scanLocalMusic = useLibraryStore((s) => s.scanLocalMusic);
  const importLocalFiles = useLibraryStore((s) => s.importLocalFiles);
  const removeLocalTracksBulk = useLibraryStore((s) => s.removeLocalTracksBulk);
  const refreshLibrary = useLibraryStore((s) => s.refreshLibrary);

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playQueue = usePlayerStore((s) => s.playQueue);
  const bottomPadding = usePipBottomPadding(30);

  const headerGlow = getGlowPalette(
    currentTrack ? currentTrack.artworkUrl || `${currentTrack.artist}-${currentTrack.title}` : 'library'
  );

  const handleCreatePlaylist = async () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    await createPlaylist(trimmed, newDesc.trim());
    setNewName('');
    setNewDesc('');
    setCreateModalOpen(false);
  };

  const handleScanPhone = async () => {
    try {
      const result = await scanLocalMusic();
      if (result.permissionDenied) {
        Alert.alert(
          'Audio Permission Needed',
          'Grant audio media permission so Pulse Music can find MP3/FLAC files on your phone, or use "Import Files" instead.'
        );
      } else {
        Alert.alert(
          'Scan Complete',
          result.importedCount > 0
            ? `Indexed ${result.importedCount} audio files from your phone.`
            : 'No audio files found in your phone media library yet.'
        );
      }
    } catch (err) {
      Alert.alert(
        'Scan Failed',
        err instanceof Error ? err.message : 'Unable to scan local files.'
      );
    }
  };

  const handleImportFiles = async () => {
    try {
      const count = await importLocalFiles();
      if (count > 0) {
        Alert.alert('Imported', `Added ${count} offline audio ${count === 1 ? 'file' : 'files'}.`);
      }
    } catch (err) {
      Alert.alert('Import Failed', err instanceof Error ? err.message : 'Could not import files.');
    }
  };

  const handlePullRefresh = async () => {
    setRefreshing(true);
    try {
      await scanLocalMusic();
      await refreshLibrary();
    } catch {
      // Ignore refresh errors
    } finally {
      setRefreshing(false);
    }
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedIds(new Set());
  };

  const toggleSelectId = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allLocalSelected =
    localTracks.length > 0 && localTracks.every((t) => selectedIds.has(t.id));

  const handleToggleSelectAll = () => {
    if (allLocalSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(localTracks.map((t) => t.id)));
    }
  };

  const handleBulkDelete = () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    const downloadCount = ids.filter((id) => id.startsWith('local_dl_')).length;
    const phoneCount = ids.length - downloadCount;
    const detailParts: string[] = [];
    if (downloadCount > 0) {
      detailParts.push(`delete ${downloadCount} downloaded MP3 file(s) from app storage`);
    }
    if (phoneCount > 0) {
      detailParts.push(
        `remove ${phoneCount} scanned phone track(s) from Pulse Music (original files on disk stay safe)`
      );
    }

    Alert.alert(
      `Remove ${ids.length} ${ids.length === 1 ? 'Song' : 'Songs'}?`,
      `This will ${detailParts.join(' and ')}.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await removeLocalTracksBulk(ids);
            exitSelectMode();
          },
        },
      ]
    );
  };

  return (
    <View style={styles.screen}>
      <LinearGradient
        colors={[headerGlow.glowMid, THEME.bg]}
        locations={[0, 0.35]}
        style={StyleSheet.absoluteFill}
      />

      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={styles.headerRow}>
          <Text style={styles.screenTitle}>Your Library</Text>
          <Pressable
            onPress={() => setCreateModalOpen(true)}
            style={[styles.newPlBtn, { backgroundColor: headerGlow.accent }]}
          >
            <Ionicons name="add" size={18} color="#09090D" />
            <Text style={styles.newPlBtnText}>Playlist</Text>
          </Pressable>
        </View>

        <View style={styles.filterRow}>
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'playlists', label: `Playlists (${playlists.length + 1})` },
              { id: 'local', label: `Local Files (${localTracks.length})` },
            ] as const
          ).map((chip) => {
            const active = filter === chip.id;
            return (
              <Pressable
                key={chip.id}
                onPress={() => setFilter(chip.id)}
                style={[
                  styles.chip,
                  active && {
                    backgroundColor: headerGlow.accent,
                    borderColor: headerGlow.accent,
                  },
                ]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {chip.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: selectMode ? bottomPadding + 68 : bottomPadding },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handlePullRefresh}
            tintColor={headerGlow.accent}
            colors={[headerGlow.accent]}
          />
        }
      >
        {/* Liked Songs + Custom Playlists */}
        {(filter === 'all' || filter === 'playlists') && (
          <View style={styles.section}>
            <Pressable
              onPress={() => router.push('/playlist/liked')}
              style={styles.likedCardWrap}
            >
              <LinearGradient
                colors={['#5B21B6', '#1E1B4B', '#141422']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.likedCard}
              >
                <View style={styles.likedIconBox}>
                  <Ionicons name="heart" size={26} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.likedTitle}>Liked Songs</Text>
                  <Text style={styles.likedSub}>
                    {likedTracks.length} {likedTracks.length === 1 ? 'song' : 'songs'} · Online &
                    Offline
                  </Text>
                </View>
                {likedTracks.length > 0 && (
                  <Pressable
                    onPress={(e) => {
                      e.stopPropagation();
                      playQueue(likedTracks, 0, false);
                    }}
                    style={[styles.playSmallCircle, { backgroundColor: headerGlow.accent }]}
                  >
                    <Ionicons name="play" size={18} color="#09090D" style={{ marginLeft: 2 }} />
                  </Pressable>
                )}
              </LinearGradient>
            </Pressable>

            {playlists.length === 0 ? (
              <Pressable onPress={() => setCreateModalOpen(true)} style={styles.emptyCard}>
                <Ionicons name="albums-outline" size={24} color={headerGlow.accent} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.emptyCardTitle}>Create your first playlist</Text>
                  <Text style={styles.emptyCardSub}>
                    Mix online YouTube tracks and offline local MP3s in one list.
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={THEME.textSecondary} />
              </Pressable>
            ) : (
              playlists.map((pl) => (
                <Pressable
                  key={pl.id}
                  onPress={() =>
                    router.push({
                      pathname: '/playlist/[id]',
                      params: { id: pl.id },
                    })
                  }
                  style={({ pressed }) => [
                    styles.playlistRow,
                    pressed && styles.rowPressed,
                  ]}
                >
                  <TrackArtwork
                    uri={pl.artworkUrl}
                    seed={pl.name}
                    size={56}
                    borderRadius={12}
                    iconName="musical-notes"
                  />
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text numberOfLines={1} style={styles.playlistName}>
                      {pl.name}
                    </Text>
                    <Text numberOfLines={1} style={styles.playlistMeta}>
                      Playlist · {pl.trackCount} {pl.trackCount === 1 ? 'song' : 'songs'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={THEME.textMuted} />
                </Pressable>
              ))
            )}
          </View>
        )}

        {/* Local Offline Music */}
        {(filter === 'all' || filter === 'local') && (
          <View style={styles.section}>
            <View style={styles.localHeaderRow}>
              <View>
                <Text style={styles.sectionTitle}>Local Offline Music</Text>
                <Text style={styles.sectionSub}>
                  {localTracks.length} {localTracks.length === 1 ? 'file' : 'files'} ready offline
                </Text>
              </View>
              {localTracks.length > 0 && (
                <View style={styles.localHeaderBtns}>
                  <Pressable
                    onPress={() => (selectMode ? exitSelectMode() : setSelectMode(true))}
                    style={[
                      styles.shufflePill,
                      selectMode && {
                        borderColor: headerGlow.accent,
                        backgroundColor: 'rgba(255, 255, 255, 0.14)',
                      },
                    ]}
                  >
                    <Ionicons
                      name={selectMode ? 'close' : 'checkbox-outline'}
                      size={15}
                      color="#FFFFFF"
                    />
                    <Text style={styles.shufflePillText}>
                      {selectMode ? 'Done' : 'Select'}
                    </Text>
                  </Pressable>
                  {!selectMode && (
                    <Pressable
                      onPress={() => playQueue(localTracks, 0, true)}
                      style={styles.shufflePill}
                    >
                      <Ionicons name="shuffle" size={15} color="#FFFFFF" />
                      <Text style={styles.shufflePillText}>Shuffle</Text>
                    </Pressable>
                  )}
                </View>
              )}
            </View>

            <View style={styles.localActionsRow}>
              <Pressable
                onPress={handleScanPhone}
                disabled={isScanning}
                style={[styles.localActionBtn, { borderColor: headerGlow.accent }]}
              >
                {isScanning ? (
                  <ActivityIndicator size="small" color={headerGlow.accent} />
                ) : (
                  <Ionicons name="phone-portrait-outline" size={18} color={headerGlow.accent} />
                )}
                <Text style={styles.localActionText}>Scan Phone</Text>
              </Pressable>

              <Pressable
                onPress={handleImportFiles}
                disabled={isScanning}
                style={styles.localActionBtn}
              >
                <Ionicons name="folder-open-outline" size={18} color={THEME.textPrimary} />
                <Text style={styles.localActionText}>Import Files</Text>
              </Pressable>
            </View>

            {localTracks.length === 0 ? (
              <View style={styles.emptyLocalBox}>
                <Ionicons name="cloud-offline-outline" size={32} color={THEME.textMuted} />
                <Text style={styles.emptyLocalText}>
                  Tap "Scan Phone" to find MP3/FLAC/M4A files on Android, or "Import Files" to pick
                  tracks manually.
                </Text>
              </View>
            ) : (
              <View style={{ marginHorizontal: -14 }}>
                {localTracks.map((track) => (
                  <TrackRow
                    key={track.id}
                    track={track}
                    onPress={() => playTrack(track, localTracks)}
                    onLongPress={() => {
                      if (!selectMode) {
                        setSelectMode(true);
                        setSelectedIds(new Set([track.id]));
                      }
                    }}
                    onMorePress={() => setActionTrack(track)}
                    showLikeButton
                    selectable={selectMode}
                    selected={selectedIds.has(track.id)}
                    onToggleSelect={() => toggleSelectId(track.id)}
                  />
                ))}
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {selectMode && (
        <View style={styles.bulkBar}>
          <Pressable onPress={handleToggleSelectAll} style={styles.bulkSelectAllBtn}>
            <Ionicons
              name={allLocalSelected ? 'checkbox' : 'square-outline'}
              size={19}
              color="#FFFFFF"
            />
            <Text style={styles.bulkSelectAllText}>
              {allLocalSelected ? 'Deselect All' : 'Select All'}
            </Text>
          </Pressable>

          <Text style={styles.bulkCountText}>{selectedIds.size} selected</Text>

          <Pressable
            onPress={handleBulkDelete}
            disabled={selectedIds.size === 0}
            style={[
              styles.bulkDeleteBtn,
              selectedIds.size === 0 && { opacity: 0.4 },
            ]}
          >
            <Ionicons name="trash" size={16} color="#FFFFFF" />
            <Text style={styles.bulkDeleteText}>Delete</Text>
          </Pressable>
        </View>
      )}

      {/* Create Playlist Modal */}
      <Modal
        visible={createModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCreateModalOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setCreateModalOpen(false)}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>New Playlist</Text>
            <TextInput
              value={newName}
              onChangeText={setNewName}
              placeholder="Playlist name (e.g., Late Night Drive)"
              placeholderTextColor={THEME.textMuted}
              style={styles.modalInput}
              autoFocus
            />
            <TextInput
              value={newDesc}
              onChangeText={setNewDesc}
              placeholder="Description (optional)"
              placeholderTextColor={THEME.textMuted}
              style={styles.modalInput}
            />
            <View style={styles.modalBtns}>
              <Pressable
                onPress={() => setCreateModalOpen(false)}
                style={styles.modalCancelBtn}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={handleCreatePlaylist}
                style={[styles.modalCreateBtn, { backgroundColor: headerGlow.accent }]}
              >
                <Text style={styles.modalCreateText}>Create</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <TrackActionSheet track={actionTrack} onClose={() => setActionTrack(null)} />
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
    paddingBottom: 12,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  screenTitle: {
    color: THEME.textPrimary,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  newPlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 20,
  },
  newPlBtnText: {
    color: '#09090D',
    fontSize: 13,
    fontWeight: '800',
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: THEME.bgCard,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  chipText: {
    color: THEME.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  chipTextActive: {
    color: '#09090D',
    fontWeight: '700',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 30,
    gap: 24,
  },
  section: {
    gap: 10,
  },
  likedCardWrap: {
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: THEME.borderStrong,
  },
  likedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 14,
  },
  likedIconBox: {
    width: 54,
    height: 54,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  likedTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
  },
  likedSub: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontSize: 13,
    marginTop: 2,
  },
  playSmallCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: THEME.bgCard,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  emptyCardTitle: {
    color: THEME.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  emptyCardSub: {
    color: THEME.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  playlistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderRadius: 14,
  },
  rowPressed: {
    backgroundColor: THEME.bgCardPressed,
  },
  playlistName: {
    color: THEME.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  playlistMeta: {
    color: THEME.textSecondary,
    fontSize: 13,
  },
  localHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  localHeaderBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bulkBar: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: THEME.bgElevated,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: THEME.borderStrong,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 10,
  },
  bulkSelectAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  bulkSelectAllText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  bulkCountText: {
    color: THEME.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  bulkDeleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: THEME.danger,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
  },
  bulkDeleteText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  sectionTitle: {
    color: THEME.textPrimary,
    fontSize: 19,
    fontWeight: '800',
  },
  sectionSub: {
    color: THEME.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  shufflePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: THEME.bgCard,
    borderWidth: 1,
    borderColor: THEME.borderStrong,
  },
  shufflePillText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  localActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  localActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: THEME.bgCard,
    borderWidth: 1,
    borderColor: THEME.borderStrong,
  },
  localActionText: {
    color: THEME.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  emptyLocalBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 28,
    paddingHorizontal: 18,
    borderRadius: 16,
    backgroundColor: THEME.bgElevated,
    borderWidth: 1,
    borderColor: THEME.border,
    gap: 8,
  },
  emptyLocalText: {
    color: THEME.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  modalCard: {
    backgroundColor: THEME.bgElevated,
    borderRadius: 20,
    padding: 20,
    gap: 12,
    borderWidth: 1,
    borderColor: THEME.borderStrong,
  },
  modalTitle: {
    color: THEME.textPrimary,
    fontSize: 19,
    fontWeight: '800',
  },
  modalInput: {
    backgroundColor: THEME.bgCard,
    color: THEME.textPrimary,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: THEME.border,
    fontSize: 14,
  },
  modalBtns: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 6,
  },
  modalCancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  modalCancelText: {
    color: THEME.textSecondary,
    fontWeight: '600',
  },
  modalCreateBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },
  modalCreateText: {
    color: '#09090D',
    fontWeight: '800',
  },
});
