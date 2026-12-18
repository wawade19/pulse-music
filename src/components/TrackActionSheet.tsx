import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { TrackArtwork } from '@/components/TrackArtwork';
import { useLibraryStore } from '@/store/libraryStore';
import { usePlayerStore } from '@/store/playerStore';
import { getGlowPalette, THEME } from '@/theme/colors';
import type { Track } from '@/types/music';

interface TrackActionSheetProps {
  track: Track | null;
  onClose: () => void;
  playlistContextId?: string;
  onRemovedFromPlaylist?: () => void;
}

export function TrackActionSheet({
  track,
  onClose,
  playlistContextId,
  onRemovedFromPlaylist,
}: TrackActionSheetProps) {
  const [pickingPlaylist, setPickingPlaylist] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');

  const playlists = useLibraryStore((s) => s.playlists);
  const isLiked = useLibraryStore((s) => (track ? s.likedIds.has(track.id) : false));
  const toggleLike = useLibraryStore((s) => s.toggleLike);
  const createPlaylist = useLibraryStore((s) => s.createPlaylist);
  const addTrackToPlaylist = useLibraryStore((s) => s.addTrackToPlaylist);
  const removeTrackFromPlaylist = useLibraryStore((s) => s.removeTrackFromPlaylist);
  const removeLocalTrack = useLibraryStore((s) => s.removeLocalTrack);

  const playNext = usePlayerStore((s) => s.playNext);
  const addToQueue = usePlayerStore((s) => s.addToQueue);

  if (!track) return null;

  const palette = getGlowPalette(track.artworkUrl || `${track.artist}-${track.title}`);

  const resetAndClose = () => {
    setPickingPlaylist(false);
    setNewPlaylistName('');
    onClose();
  };

  const handlePlayNext = () => {
    Haptics.selectionAsync().catch(() => {});
    playNext(track);
    resetAndClose();
  };

  const handleAddToQueue = () => {
    Haptics.selectionAsync().catch(() => {});
    addToQueue(track);
    resetAndClose();
  };

  const handleToggleLike = async () => {
    Haptics.selectionAsync().catch(() => {});
    await toggleLike(track);
    resetAndClose();
  };

  const handlePickPlaylist = async (playlistId: string) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    await addTrackToPlaylist(playlistId, track);
    resetAndClose();
  };

  const handleCreateAndAdd = async () => {
    const name = newPlaylistName.trim();
    if (!name) return;
    const pl = await createPlaylist(name);
    await addTrackToPlaylist(pl.id, track);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    resetAndClose();
  };

  const handleRemoveFromPlaylist = async () => {
    if (!playlistContextId) return;
    await removeTrackFromPlaylist(playlistContextId, track.id);
    onRemovedFromPlaylist?.();
    resetAndClose();
  };

  const isAppDownload = track.id.startsWith('local_dl_');

  const handleDeleteLocal = () => {
    Alert.alert(
      isAppDownload ? 'Delete Downloaded Song' : 'Remove from Library',
      isAppDownload
        ? `Delete "${track.title}" and free up its downloaded MP3 file?`
        : `Remove "${track.title}" from Pulse Music? Your audio file on disk will NOT be deleted.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: isAppDownload ? 'Delete' : 'Remove',
          style: 'destructive',
          onPress: async () => {
            await removeLocalTrack(track.id);
            resetAndClose();
          },
        },
      ]
    );
  };

  return (
    <Modal
      visible={Boolean(track)}
      transparent
      animationType="slide"
      onRequestClose={resetAndClose}
    >
      <Pressable style={styles.backdrop} onPress={resetAndClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.handle} />

          <View style={styles.header}>
            <TrackArtwork
              uri={track.artworkUrl}
              seed={`${track.artist}-${track.title}`}
              size={52}
              borderRadius={10}
            />
            <View style={styles.headerMeta}>
              <Text numberOfLines={1} style={styles.trackTitle}>
                {track.title}
              </Text>
              <Text numberOfLines={1} style={styles.trackArtist}>
                {track.artist} · {track.source === 'local' ? 'Local Offline' : 'Online'}
              </Text>
            </View>
          </View>

          {pickingPlaylist ? (
            <View style={styles.playlistPicker}>
              <View style={styles.pickerHeader}>
                <Pressable onPress={() => setPickingPlaylist(false)} style={styles.backBtn}>
                  <Ionicons name="arrow-back" size={20} color={THEME.textPrimary} />
                  <Text style={styles.pickerTitle}>Add to Playlist</Text>
                </Pressable>
              </View>

              <View style={styles.newPlaylistRow}>
                <TextInput
                  value={newPlaylistName}
                  onChangeText={setNewPlaylistName}
                  placeholder="New playlist name..."
                  placeholderTextColor={THEME.textMuted}
                  style={styles.input}
                  returnKeyType="done"
                  onSubmitEditing={handleCreateAndAdd}
                />
                <Pressable
                  onPress={handleCreateAndAdd}
                  style={[styles.createBtn, { backgroundColor: palette.accent }]}
                >
                  <Text style={styles.createBtnText}>Create</Text>
                </Pressable>
              </View>

              <ScrollView style={styles.playlistList}>
                {playlists.length === 0 ? (
                  <Text style={styles.emptyText}>
                    No playlists yet. Create one above to add this track!
                  </Text>
                ) : (
                  playlists.map((pl) => (
                    <Pressable
                      key={pl.id}
                      onPress={() => handlePickPlaylist(pl.id)}
                      style={({ pressed }) => [
                        styles.actionItem,
                        pressed && styles.actionPressed,
                      ]}
                    >
                      <TrackArtwork uri={pl.artworkUrl} seed={pl.name} size={40} borderRadius={8} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.actionText}>{pl.name}</Text>
                        <Text style={styles.subActionText}>
                          {pl.trackCount} {pl.trackCount === 1 ? 'song' : 'songs'}
                        </Text>
                      </View>
                      <Ionicons name="add-circle-outline" size={22} color={palette.accent} />
                    </Pressable>
                  ))
                )}
              </ScrollView>
            </View>
          ) : (
            <View style={styles.actions}>
              <Pressable
                onPress={handlePlayNext}
                style={({ pressed }) => [styles.actionItem, pressed && styles.actionPressed]}
              >
                <Ionicons name="play-skip-forward-outline" size={22} color={THEME.textPrimary} />
                <Text style={styles.actionText}>Play Next</Text>
              </Pressable>

              <Pressable
                onPress={handleAddToQueue}
                style={({ pressed }) => [styles.actionItem, pressed && styles.actionPressed]}
              >
                <Ionicons name="list-outline" size={22} color={THEME.textPrimary} />
                <Text style={styles.actionText}>Add to Queue</Text>
              </Pressable>

              <Pressable
                onPress={handleToggleLike}
                style={({ pressed }) => [styles.actionItem, pressed && styles.actionPressed]}
              >
                <Ionicons
                  name={isLiked ? 'heart' : 'heart-outline'}
                  size={22}
                  color={isLiked ? palette.accent : THEME.textPrimary}
                />
                <Text style={styles.actionText}>
                  {isLiked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setPickingPlaylist(true)}
                style={({ pressed }) => [styles.actionItem, pressed && styles.actionPressed]}
              >
                <Ionicons name="add-circle-outline" size={22} color={THEME.textPrimary} />
                <Text style={styles.actionText}>Add to Playlist</Text>
              </Pressable>

              {playlistContextId && playlistContextId !== 'liked' && (
                <Pressable
                  onPress={handleRemoveFromPlaylist}
                  style={({ pressed }) => [styles.actionItem, pressed && styles.actionPressed]}
                >
                  <Ionicons name="remove-circle-outline" size={22} color={THEME.danger} />
                  <Text style={[styles.actionText, { color: THEME.danger }]}>
                    Remove from This Playlist
                  </Text>
                </Pressable>
              )}

              {track.source === 'local' && !playlistContextId && (
                <Pressable
                  onPress={handleDeleteLocal}
                  style={({ pressed }) => [styles.actionItem, pressed && styles.actionPressed]}
                >
                  <Ionicons name="trash-outline" size={22} color={THEME.danger} />
                  <Text style={[styles.actionText, { color: THEME.danger }]}>
                    {isAppDownload ? 'Delete Download' : 'Remove Local Track from Library'}
                  </Text>
                </Pressable>
              )}
            </View>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: THEME.bgElevated,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 28,
    borderTopWidth: 1,
    borderColor: THEME.borderStrong,
    maxHeight: '78%',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignSelf: 'center',
    marginBottom: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
  },
  headerMeta: {
    flex: 1,
    gap: 3,
  },
  trackTitle: {
    color: THEME.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  trackArtist: {
    color: THEME.textSecondary,
    fontSize: 13,
  },
  actions: {
    marginTop: 8,
    gap: 2,
  },
  actionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 13,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  actionPressed: {
    backgroundColor: THEME.bgCardPressed,
  },
  actionText: {
    color: THEME.textPrimary,
    fontSize: 15,
    fontWeight: '500',
  },
  subActionText: {
    color: THEME.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  playlistPicker: {
    marginTop: 12,
    gap: 12,
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pickerTitle: {
    color: THEME.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  newPlaylistRow: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
    backgroundColor: THEME.bgCard,
    color: THEME.textPrimary,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: THEME.border,
    fontSize: 14,
  },
  createBtn: {
    paddingHorizontal: 16,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  createBtnText: {
    color: '#09090D',
    fontWeight: '700',
    fontSize: 14,
  },
  playlistList: {
    maxHeight: 260,
  },
  emptyText: {
    color: THEME.textSecondary,
    textAlign: 'center',
    paddingVertical: 20,
    fontSize: 13,
  },
});
