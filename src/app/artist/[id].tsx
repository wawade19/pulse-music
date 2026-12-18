import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MiniPlayer } from '@/components/MiniPlayer';
import { TrackActionSheet } from '@/components/TrackActionSheet';
import { TrackArtwork } from '@/components/TrackArtwork';
import { TrackRow } from '@/components/TrackRow';
import { usePipBottomPadding } from '@/hooks/usePipBottomPadding';
import { fetchArtistTopTracks } from '@/services/catalogApi';
import { usePlayerStore } from '@/store/playerStore';
import { getGlowPalette, THEME } from '@/theme/colors';
import type { Track } from '@/types/music';

export default function ArtistDetailScreen() {
  const { id, name, artworkUrl } = useLocalSearchParams<{
    id: string;
    name?: string;
    artworkUrl?: string;
  }>();
  const insets = useSafeAreaInsets();
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionTrack, setActionTrack] = useState<Track | null>(null);

  const playTrack = usePlayerStore((s) => s.playTrack);
  const playQueue = usePlayerStore((s) => s.playQueue);
  const bottomPadding = usePipBottomPadding(24);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchArtistTopTracks(id)
      .then((res) => {
        if (!cancelled) setTracks(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load artist tracks.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  const artistName = name || tracks[0]?.artist || 'Artist';
  const heroArt = artworkUrl || tracks[0]?.artworkUrl || null;
  const glow = getGlowPalette(heroArt || artistName);

  return (
    <View style={styles.screen}>
      <LinearGradient
        colors={[glow.glowTop, glow.glowMid, THEME.bg]}
        locations={[0, 0.35, 0.72]}
        style={StyleSheet.absoluteFill}
      />

      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={glow.accent} />
        </View>
      ) : error ? (
        <View style={styles.centered}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : (
        <ScrollView style={styles.scroll} contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomPadding }]}>
          <View style={styles.hero}>
            <View style={[styles.artShadow, { shadowColor: glow.accent }]}>
              <TrackArtwork
                uri={heroArt}
                seed={artistName}
                size={168}
                borderRadius={84}
                iconName="person"
              />
            </View>
            <Text style={styles.title}>{artistName}</Text>
            <Text style={styles.subtitle}>Top Songs · {tracks.length} tracks</Text>

            {tracks.length > 0 && (
              <View style={styles.ctaRow}>
                <Pressable
                  onPress={() => playQueue(tracks, 0, false)}
                  style={[styles.playBtn, { backgroundColor: glow.accent }]}
                >
                  <Ionicons name="play" size={18} color="#09090D" />
                  <Text style={styles.playBtnText}>Play</Text>
                </Pressable>
                <Pressable
                  onPress={() => playQueue(tracks, 0, true)}
                  style={styles.shuffleBtn}
                >
                  <Ionicons name="shuffle" size={18} color="#FFFFFF" />
                  <Text style={styles.shuffleBtnText}>Shuffle</Text>
                </Pressable>
              </View>
            )}
          </View>

          <View style={{ paddingHorizontal: 4 }}>
            {tracks.map((track) => (
              <TrackRow
                key={track.id}
                track={track}
                onPress={() => playTrack(track, tracks)}
                onMorePress={() => setActionTrack(track)}
                showLikeButton
              />
            ))}
          </View>
        </ScrollView>
      )}

      <View style={{ paddingBottom: Math.max(8, insets.bottom) }}>
        <MiniPlayer />
      </View>

      <TrackActionSheet track={actionTrack} onClose={() => setActionTrack(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: THEME.bg,
  },
  topBar: {
    paddingHorizontal: 14,
    paddingBottom: 6,
  },
  backBtn: {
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
    padding: 24,
  },
  errorText: {
    color: THEME.textSecondary,
    textAlign: 'center',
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
    borderRadius: 84,
    shadowOpacity: 0.45,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 14,
    marginBottom: 6,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '800',
    textAlign: 'center',
  },
  subtitle: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontSize: 13,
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
});
