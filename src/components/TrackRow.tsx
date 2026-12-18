import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { TrackArtwork } from '@/components/TrackArtwork';
import { useLibraryStore } from '@/store/libraryStore';
import { usePlayerStore } from '@/store/playerStore';
import { formatDuration, getGlowPalette, THEME } from '@/theme/colors';
import type { Track } from '@/types/music';

interface TrackRowProps {
  track: Track;
  onPress: () => void;
  onLongPress?: () => void;
  onMorePress?: () => void;
  showLikeButton?: boolean;
  indexNumber?: number;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
  onDownloadPress?: () => void;
  isDownloading?: boolean;
  isDownloaded?: boolean;
}

export function TrackRow({
  track,
  onPress,
  onLongPress,
  onMorePress,
  showLikeButton = false,
  indexNumber,
  selectable = false,
  selected = false,
  onToggleSelect,
  onDownloadPress,
  isDownloading = false,
  isDownloaded = false,
}: TrackRowProps) {
  const currentTrackId = usePlayerStore((s) => s.currentTrack?.id);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isLiked = useLibraryStore((s) => s.likedIds.has(track.id));
  const toggleLike = useLibraryStore((s) => s.toggleLike);

  const isActive = currentTrackId === track.id;
  const palette = getGlowPalette(track.artworkUrl || `${track.artist}-${track.title}`);

  const handlePress = () => {
    if (selectable && onToggleSelect) {
      Haptics.selectionAsync().catch(() => {});
      onToggleSelect();
      return;
    }
    onPress();
  };

  const handleToggleLike = () => {
    Haptics.selectionAsync().catch(() => {});
    toggleLike(track).catch(() => {});
  };

  const badgeLabel =
    track.source === 'local'
      ? track.id.startsWith('local_dl_')
        ? 'SAVED'
        : 'OFFLINE'
      : track.downloadUrl
      ? 'FREE'
      : track.youtubeVideoId
      ? 'YT'
      : 'ONLINE';

  const isLocalBadge = track.source === 'local' || Boolean(track.downloadUrl);

  return (
    <Pressable
      onPress={handlePress}
      onLongPress={onLongPress}
      style={({ pressed }) => [
        styles.row,
        pressed && styles.rowPressed,
        selected && {
          backgroundColor: 'rgba(255, 83, 112, 0.14)',
        },
        !selected && isActive && { backgroundColor: 'rgba(255, 255, 255, 0.06)' },
      ]}
    >
      {selectable && (
        <View style={styles.checkCol}>
          <Ionicons
            name={selected ? 'checkbox' : 'square-outline'}
            size={23}
            color={selected ? THEME.danger : THEME.textSecondary}
          />
        </View>
      )}

      {typeof indexNumber === 'number' ? (
        <View style={styles.indexCol}>
          {isActive ? (
            <Ionicons
              name={isPlaying ? 'volume-high' : 'pause'}
              size={16}
              color={palette.accent}
            />
          ) : (
            <Text style={styles.indexText}>{indexNumber}</Text>
          )}
        </View>
      ) : (
        <TrackArtwork
          uri={track.artworkUrl}
          seed={`${track.artist}-${track.title}`}
          size={48}
          borderRadius={8}
        />
      )}

      <View style={styles.meta}>
        <Text
          numberOfLines={1}
          style={[styles.title, isActive && { color: palette.accent }]}
        >
          {track.title}
        </Text>
        <View style={styles.subtitleRow}>
          <View
            style={[
              styles.badge,
              isLocalBadge ? styles.badgeLocal : styles.badgeOnline,
            ]}
          >
            <Text
              style={[
                styles.badgeText,
                isLocalBadge ? styles.badgeTextLocal : styles.badgeTextOnline,
              ]}
            >
              {badgeLabel}
            </Text>
          </View>
          <Text numberOfLines={1} style={styles.artist}>
            {track.artist}
            {track.durationSec > 0 ? ` · ${formatDuration(track.durationSec)}` : ''}
          </Text>
        </View>
      </View>

      {!selectable && onDownloadPress && (
        <Pressable
          onPress={(e) => {
            e.stopPropagation();
            if (!isDownloading && !isDownloaded) {
              Haptics.selectionAsync().catch(() => {});
              onDownloadPress();
            }
          }}
          hitSlop={10}
          style={styles.iconBtn}
          accessibilityLabel={isDownloaded ? 'Downloaded offline' : 'Download for offline'}
        >
          {isDownloading ? (
            <ActivityIndicator size="small" color={palette.accent} />
          ) : (
            <Ionicons
              name={isDownloaded ? 'checkmark-circle' : 'download-outline'}
              size={22}
              color={isDownloaded ? '#34D399' : palette.accent}
            />
          )}
        </Pressable>
      )}

      {!selectable && showLikeButton && (
        <Pressable
          onPress={handleToggleLike}
          hitSlop={10}
          style={styles.iconBtn}
        >
          <Ionicons
            name={isLiked ? 'heart' : 'heart-outline'}
            size={20}
            color={isLiked ? palette.accent : THEME.textSecondary}
          />
        </Pressable>
      )}

      {!selectable && onMorePress && (
        <Pressable onPress={onMorePress} hitSlop={10} style={styles.iconBtn}>
          <Ionicons name="ellipsis-vertical" size={19} color={THEME.textSecondary} />
        </Pressable>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 12,
    gap: 11,
  },
  rowPressed: {
    backgroundColor: THEME.bgCardPressed,
  },
  checkCol: {
    width: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  indexCol: {
    width: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  indexText: {
    color: THEME.textMuted,
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  meta: {
    flex: 1,
    gap: 3,
  },
  title: {
    color: THEME.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  subtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  artist: {
    color: THEME.textSecondary,
    fontSize: 13,
    flexShrink: 1,
  },
  badge: {
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  badgeLocal: {
    backgroundColor: 'rgba(30, 215, 96, 0.16)',
  },
  badgeOnline: {
    backgroundColor: 'rgba(168, 168, 188, 0.14)',
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  badgeTextLocal: {
    color: '#34D399',
  },
  badgeTextOnline: {
    color: THEME.textSecondary,
  },
  iconBtn: {
    padding: 5,
  },
});
