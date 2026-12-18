import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MiniPlayer } from '@/components/MiniPlayer';
import { TrackActionSheet } from '@/components/TrackActionSheet';
import { TrackArtwork } from '@/components/TrackArtwork';
import { TrackRow } from '@/components/TrackRow';
import { getPlaylistById, getPlaylistTracks } from '@/db/database';
import { usePipBottomPadding } from '@/hooks/usePipBottomPadding';
import { useLibraryStore } from '@/store/libraryStore';
import { usePlayerStore } from '@/store/playerStore';
import { formatDuration, getGlowPalette, THEME } from '@/theme/colors';
import type { Playlist, Track } from '@/types/music';

export default function PlaylistDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const isLikedView = id === 'liked';

  const likedTracks = useLibraryStore((s) => s.likedTracks);
  const renamePlaylist = useLibraryStore((s) => s.renamePlaylist);
  const deletePlaylist = useLibraryStore((s) => s.deletePlaylist);
  const removeTracksFromPlaylistBulk = useLibraryStore((s) => s.removeTracksFromPlaylistBulk);
  const unlikeTracksBulk = useLibraryStore((s) => s.unlikeTracksBulk);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const playQueue = usePlayerStore((s) => s.playQueue);
  const bottomPadding = usePipBottomPadding(24);

  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(!isLikedView);
  const [actionTrack, setActionTrack] = useState<Track | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const loadPlaylist = useCallback(async () => {
    if (!id || isLikedView) return;
    setLoading(true);
    try {
      const [pl, plTracks] = await Promise.all([getPlaylistById(id), getPlaylistTracks(id)]);
      setPlaylist(pl);
      setTracks(plTracks);
      if (pl) {
        setEditName(pl.name);
        setEditDesc(pl.description);
      }
    } finally {
      setLoading(false);
    }
  }, [id, isLikedView]);

  useEffect(() => {
    loadPlaylist();
  }, [loadPlaylist]);

  const activeTracks = isLikedView ? likedTracks : tracks;
  const title = isLikedView ? 'Liked Songs' : playlist?.name ?? 'Playlist';
  const description = isLikedView
    ? 'All your saved online and offline tracks'
    : playlist?.description ?? '';
  const heroArt = isLikedView
    ? likedTracks[0]?.artworkUrl
    : playlist?.artworkUrl ?? activeTracks[0]?.artworkUrl;
  const glow = getGlowPalette(heroArt || title);

  const totalSec = activeTracks.reduce((acc, t) => acc + (t.durationSec || 0), 0);

  const handleSaveRename = async () => {
    if (!id || isLikedView || !editName.trim()) return;
    await renamePlaylist(id, editName.trim(), editDesc.trim());
    setEditOpen(false);
    await loadPlaylist();
  };

  const handleDeletePlaylist = () => {
    if (!id || isLikedView) return;
    Alert.alert('Delete Playlist', `Delete "${title}"? Tracks in your library won't be deleted.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deletePlaylist(id);
          router.back();
        },
      },
    ]);
  };

  const exitSelectMode = () => {
    setSelectMode(false);
    setSelectedIds(new Set());
  };

  const toggleSelectId = (trackId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(trackId)) next.delete(trackId);
      else next.add(trackId);
      return next;
    });
  };

  const allSelected =
    activeTracks.length > 0 && activeTracks.every((t) => selectedIds.has(t.id));

  const handleBulkRemove = () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0 || !id) return;
    Alert.alert(
      isLikedView ? `Unlike ${ids.length} songs?` : `Remove ${ids.length} songs?`,
      isLikedView
        ? `Remove ${ids.length} selected song(s) from Liked Songs?`
        : `Remove ${ids.length} selected song(s) from "${title}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: isLikedView ? 'Unlike' : 'Remove',
          style: 'destructive',
          onPress: async () => {
            if (isLikedView) {
              await unlikeTracksBulk(ids);
            } else {
              await removeTracksFromPlaylistBulk(id, ids);
              await loadPlaylist();
            }
            exitSelectMode();
          },
        },
      ]
    );
  };

  return (
    <View style={styles.screen}>
      <LinearGradient
        colors={[glow.glowTop, glow.glowMid, THEME.bg]}
        locations={[0, 0.34, 0.72]}
        style={StyleSheet.absoluteFill}
      />

      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.topIconBtn}>
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </Pressable>

        <View style={styles.topRight}>
          {activeTracks.length > 0 && (
            <Pressable
              onPress={() => (selectMode ? exitSelectMode() : setSelectMode(true))}
              hitSlop={10}
              style={styles.topIconBtn}
              accessibilityLabel={selectMode ? 'Done selecting' : 'Select multiple songs'}
            >
              <Ionicons
                name={selectMode ? 'close' : 'checkbox-outline'}
                size={21}
                color="#FFFFFF"
              />
            </Pressable>
          )}
          {!isLikedView && playlist && (
            <>
              <Pressable onPress={() => setEditOpen(true)} hitSlop={10} style={styles.topIconBtn}>
                <Ionicons name="pencil-outline" size={20} color="#FFFFFF" />
              </Pressable>
              <Pressable onPress={handleDeletePlaylist} hitSlop={10} style={styles.topIconBtn}>
                <Ionicons name="trash-outline" size={20} color={THEME.danger} />
              </Pressable>
            </>
          )}
        </View>
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={glow.accent} />
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: selectMode ? bottomPadding + 68 : bottomPadding },
          ]}
        >
          <View style={styles.hero}>
            <View style={[styles.artShadow, { shadowColor: glow.accent }]}>
              <TrackArtwork
                uri={isLikedView ? null : heroArt}
                seed={title}
                size={196}
                borderRadius={18}
                iconName={isLikedView ? 'heart' : 'musical-notes'}
              />
            </View>
            <Text style={styles.title}>{title}</Text>
            {Boolean(description) && <Text style={styles.desc}>{description}</Text>}
            <Text style={styles.stats}>
              {activeTracks.length} {activeTracks.length === 1 ? 'song' : 'songs'}
              {totalSec > 0 ? ` · ${formatDuration(totalSec)}` : ''}
            </Text>

            {activeTracks.length > 0 && (
              <View style={styles.ctaRow}>
                <Pressable
                  onPress={() => playQueue(activeTracks, 0, false)}
                  style={[styles.playBtn, { backgroundColor: glow.accent }]}
                >
                  <Ionicons name="play" size={18} color="#09090D" />
                  <Text style={styles.playBtnText}>Play</Text>
                </Pressable>
                <Pressable
                  onPress={() => playQueue(activeTracks, 0, true)}
                  style={styles.shuffleBtn}
                >
                  <Ionicons name="shuffle" size={18} color="#FFFFFF" />
                  <Text style={styles.shuffleBtnText}>Shuffle</Text>
                </Pressable>
              </View>
            )}
          </View>

          {activeTracks.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="musical-note-outline" size={34} color={THEME.textMuted} />
              <Text style={styles.emptyText}>
                {isLikedView
                  ? 'Tap the heart on any song to save it here.'
                  : 'This playlist is empty. Tap ••• on any online or local track to add it here.'}
              </Text>
            </View>
          ) : (
            <View style={styles.trackList}>
              {activeTracks.map((track) => (
                <TrackRow
                  key={track.id}
                  track={track}
                  onPress={() => playTrack(track, activeTracks)}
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
        </ScrollView>
      )}

      {selectMode && (
        <View style={[styles.bulkBar, { bottom: Math.max(12, insets.bottom + 8) }]}>
          <Pressable
            onPress={() =>
              setSelectedIds(
                allSelected ? new Set() : new Set(activeTracks.map((t) => t.id))
              )
            }
            style={styles.bulkSelectAllBtn}
          >
            <Ionicons
              name={allSelected ? 'checkbox' : 'square-outline'}
              size={19}
              color="#FFFFFF"
            />
            <Text style={styles.bulkSelectAllText}>
              {allSelected ? 'Deselect All' : 'Select All'}
            </Text>
          </Pressable>

          <Text style={styles.bulkCountText}>{selectedIds.size} selected</Text>

          <Pressable
            onPress={handleBulkRemove}
            disabled={selectedIds.size === 0}
            style={[
              styles.bulkDeleteBtn,
              selectedIds.size === 0 && { opacity: 0.4 },
            ]}
          >
            <Ionicons name="trash" size={16} color="#FFFFFF" />
            <Text style={styles.bulkDeleteText}>
              {isLikedView ? 'Unlike' : 'Remove'}
            </Text>
          </Pressable>
        </View>
      )}

      {!selectMode && (
        <View style={{ paddingBottom: Math.max(8, insets.bottom) }}>
          <MiniPlayer />
        </View>
      )}

      <Modal
        visible={editOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setEditOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setEditOpen(false)}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Edit Playlist</Text>
            <TextInput
              value={editName}
              onChangeText={setEditName}
              placeholder="Playlist name"
              placeholderTextColor={THEME.textMuted}
              style={styles.modalInput}
            />
            <TextInput
              value={editDesc}
              onChangeText={setEditDesc}
              placeholder="Description"
              placeholderTextColor={THEME.textMuted}
              style={styles.modalInput}
            />
            <View style={styles.modalBtns}>
              <Pressable onPress={() => setEditOpen(false)} style={styles.cancelBtn}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={handleSaveRename}
                style={[styles.saveBtn, { backgroundColor: glow.accent }]}
              >
                <Text style={styles.saveText}>Save</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <TrackActionSheet
        track={actionTrack}
        onClose={() => setActionTrack(null)}
        playlistContextId={id}
        onRemovedFromPlaylist={loadPlaylist}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: THEME.bg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 6,
  },
  topRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  topIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 24,
  },
  hero: {
    alignItems: 'center',
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: 20,
    gap: 8,
  },
  artShadow: {
    borderRadius: 20,
    shadowOpacity: 0.45,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 14,
    marginBottom: 6,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
  },
  desc: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontSize: 13,
    textAlign: 'center',
  },
  stats: {
    color: THEME.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  ctaRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 10,
    width: '100%',
    maxWidth: 320,
  },
  playBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: 22,
  },
  playBtnText: {
    color: '#09090D',
    fontSize: 15,
    fontWeight: '800',
  },
  shuffleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: THEME.borderStrong,
  },
  shuffleBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 44,
    paddingHorizontal: 32,
    gap: 10,
  },
  emptyText: {
    color: THEME.textSecondary,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  trackList: {
    paddingHorizontal: 4,
  },
  bulkBar: {
    position: 'absolute',
    left: 12,
    right: 12,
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
    marginTop: 4,
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  cancelText: {
    color: THEME.textSecondary,
    fontWeight: '600',
  },
  saveBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },
  saveText: {
    color: '#09090D',
    fontWeight: '800',
  },
});
