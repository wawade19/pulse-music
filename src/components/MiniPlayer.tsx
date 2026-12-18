import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { TrackArtwork } from '@/components/TrackArtwork';
import { useLibraryStore } from '@/store/libraryStore';
import { usePlayerStore } from '@/store/playerStore';
import { getGlowPalette, THEME } from '@/theme/colors';

export function MiniPlayer() {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isResolving = usePlayerStore((s) => s.isResolving);
  const positionSec = usePlayerStore((s) => s.positionSec);
  const durationSec = usePlayerStore((s) => s.durationSec);
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);
  const nextTrack = usePlayerStore((s) => s.nextTrack);
  const setExpanded = usePlayerStore((s) => s.setExpanded);
  const stopAndClose = usePlayerStore((s) => s.stopAndClose);

  const isLiked = useLibraryStore((s) =>
    currentTrack ? s.likedIds.has(currentTrack.id) : false
  );
  const toggleLike = useLibraryStore((s) => s.toggleLike);

  if (!currentTrack) return null;

  const palette = getGlowPalette(
    currentTrack.artworkUrl || `${currentTrack.artist}-${currentTrack.title}`
  );
  const progress =
    durationSec > 0 ? Math.max(0, Math.min(1, positionSec / durationSec)) : 0;

  return (
    <View style={styles.outer}>
      <Pressable onPress={() => setExpanded(true)} style={styles.pressable}>
        <LinearGradient
          colors={[palette.glowTop, palette.glowMid]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.card}
        >
          <View style={styles.content}>
            <TrackArtwork
              uri={currentTrack.artworkUrl}
              seed={`${currentTrack.artist}-${currentTrack.title}`}
              size={44}
              borderRadius={8}
            />

            <View style={styles.meta}>
              <Text numberOfLines={1} style={styles.title}>
                {currentTrack.title}
              </Text>
              <Text numberOfLines={1} style={styles.artist}>
                {isResolving ? 'Loading stream...' : currentTrack.artist}
              </Text>
            </View>

            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                Haptics.selectionAsync().catch(() => {});
                toggleLike(currentTrack).catch(() => {});
              }}
              hitSlop={10}
              style={styles.iconBtn}
            >
              <Ionicons
                name={isLiked ? 'heart' : 'heart-outline'}
                size={21}
                color={isLiked ? palette.accent : '#FFFFFF'}
              />
            </Pressable>

            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                togglePlayPause();
              }}
              hitSlop={10}
              style={styles.iconBtn}
            >
              {isResolving ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons
                  name={isPlaying ? 'pause' : 'play'}
                  size={25}
                  color="#FFFFFF"
                />
              )}
            </Pressable>

            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                Haptics.selectionAsync().catch(() => {});
                nextTrack(false).catch(() => {});
              }}
              hitSlop={10}
              style={styles.iconBtn}
            >
              <Ionicons name="play-skip-forward" size={20} color="#FFFFFF" />
            </Pressable>

            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                stopAndClose();
              }}
              hitSlop={10}
              accessibilityLabel="Stop and close player"
              style={styles.iconBtn}
            >
              <Ionicons name="close" size={22} color="rgba(255, 255, 255, 0.85)" />
            </Pressable>
          </View>

          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${progress * 100}%`,
                  backgroundColor: palette.accent,
                },
              ]}
            />
          </View>
        </LinearGradient>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    paddingHorizontal: 10,
    paddingBottom: 6,
    backgroundColor: 'transparent',
  },
  pressable: {
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: THEME.borderStrong,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  card: {
    width: '100%',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
  },
  meta: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  artist: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontSize: 12,
  },
  iconBtn: {
    padding: 4,
  },
  progressTrack: {
    height: 2.5,
    width: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  progressFill: {
    height: '100%',
  },
});
