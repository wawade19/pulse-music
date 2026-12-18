import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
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
import { searchLocalTracks } from '@/db/database';
import { usePipBottomPadding } from '@/hooks/usePipBottomPadding';
import { searchCatalog, searchYouTubeDirect } from '@/services/catalogApi';
import { getDownloadedTrackId, searchFreeDownloadableTracks } from '@/services/freeMusicApi';
import { useLibraryStore } from '@/store/libraryStore';
import { usePlayerStore } from '@/store/playerStore';
import { getGlowPalette, THEME } from '@/theme/colors';
import type { CatalogAlbum, CatalogArtist, Track } from '@/types/music';

type SearchMode = 'all' | 'free' | 'youtube' | 'local';

const DISCOVERY_VIBES = [
  { label: 'Pop Hits', query: 'top pop hits', seed: 'pop-hits' },
  { label: 'Lo-Fi Chill', query: 'lofi chill beats', seed: 'lofi-chill' },
  { label: 'Hip-Hop', query: 'hip hop rap', seed: 'hip-hop' },
  { label: 'R&B Soul', query: 'rnb soul', seed: 'rnb-soul' },
  { label: 'Indie Rock', query: 'indie rock', seed: 'indie-rock' },
  { label: 'Electronic', query: 'electronic house', seed: 'electronic' },
  { label: 'Acoustic', query: 'acoustic guitar', seed: 'acoustic' },
  { label: 'K-Pop', query: 'kpop', seed: 'kpop' },
];

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<SearchMode>('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [localResults, setLocalResults] = useState<Track[]>([]);
  const [onlineTracks, setOnlineTracks] = useState<Track[]>([]);
  const [albums, setAlbums] = useState<CatalogAlbum[]>([]);
  const [artists, setArtists] = useState<CatalogArtist[]>([]);
  const [actionTrack, setActionTrack] = useState<Track | null>(null);

  const youtubeApiKey = useLibraryStore((s) => s.youtubeApiKey);
  const localTrackIds = useLibraryStore((s) => s.localTrackIds);
  const downloadingIds = useLibraryStore((s) => s.downloadingIds);
  const downloadFreeTrack = useLibraryStore((s) => s.downloadFreeTrack);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const bottomPadding = usePipBottomPadding(28);

  const handleDownload = async (track: Track) => {
    try {
      await downloadFreeTrack(track);
    } catch (err) {
      Alert.alert(
        'Download Failed',
        err instanceof Error ? err.message : 'Could not download this track.'
      );
    }
  };

  const headerGlow = getGlowPalette(
    currentTrack ? currentTrack.artworkUrl || `${currentTrack.artist}-${currentTrack.title}` : 'search'
  );

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setLocalResults([]);
      setOnlineTracks([]);
      setAlbums([]);
      setArtists([]);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);

      try {
        if (mode === 'local') {
          const locals = await searchLocalTracks(trimmed);
          if (!cancelled) {
            setLocalResults(locals);
            setOnlineTracks([]);
            setAlbums([]);
            setArtists([]);
          }
          return;
        }

        if (mode === 'free') {
          const freeTracks = await searchFreeDownloadableTracks(trimmed);
          if (!cancelled) {
            setOnlineTracks(freeTracks);
            setAlbums([]);
            setArtists([]);
            setLocalResults([]);
          }
          return;
        }

        if (mode === 'youtube') {
          if (!youtubeApiKey.trim()) {
            if (!cancelled) {
              setOnlineTracks([]);
              setAlbums([]);
              setArtists([]);
              setLocalResults([]);
              setError('Add your free YouTube Data API v3 key in Settings to use direct YouTube search.');
            }
            return;
          }
          const ytTracks = await searchYouTubeDirect(trimmed, youtubeApiKey);
          if (!cancelled) {
            setOnlineTracks(ytTracks);
            setAlbums([]);
            setArtists([]);
            setLocalResults([]);
          }
          return;
        }

        // Hybrid mode: instant local SQLite matches + free zero-quota catalog search
        const [locals, catalog] = await Promise.all([
          searchLocalTracks(trimmed),
          searchCatalog(trimmed),
        ]);

        if (!cancelled) {
          setLocalResults(locals);
          setOnlineTracks(catalog.tracks);
          setAlbums(catalog.albums);
          setArtists(catalog.artists);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Search failed. Check your connection.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }, 360);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, mode, youtubeApiKey]);

  const hasQuery = query.trim().length > 0;
  const hasAnyResults =
    localResults.length > 0 || onlineTracks.length > 0 || albums.length > 0 || artists.length > 0;

  return (
    <View style={styles.screen}>
      <LinearGradient
        colors={[headerGlow.glowMid, THEME.bg]}
        locations={[0, 0.35]}
        style={StyleSheet.absoluteFill}
      />

      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <Text style={styles.screenTitle}>Search</Text>

        <View style={styles.searchBar}>
          <Ionicons name="search" size={20} color={THEME.textSecondary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Songs, artists, albums, or local files..."
            placeholderTextColor={THEME.textMuted}
            style={styles.searchInput}
            returnKeyType="search"
            autoCorrect={false}
          />
          {hasQuery && (
            <Pressable onPress={() => setQuery('')} hitSlop={10}>
              <Ionicons name="close-circle" size={20} color={THEME.textSecondary} />
            </Pressable>
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.modeRow}
        >
          {(
            [
              { id: 'all', label: 'All (Hybrid)' },
              { id: 'free', label: 'Free Downloads' },
              { id: 'youtube', label: 'YouTube Direct' },
              { id: 'local', label: 'Local Offline' },
            ] as const
          ).map((item) => {
            const active = mode === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => setMode(item.id)}
                style={[
                  styles.modeChip,
                  active && {
                    backgroundColor: headerGlow.accent,
                    borderColor: headerGlow.accent,
                  },
                ]}
              >
                <Text style={[styles.modeChipText, active && styles.modeChipTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomPadding }]}
        keyboardShouldPersistTaps="handled"
      >
        {!hasQuery ? (
          <View style={styles.browseSection}>
            <Text style={styles.sectionTitle}>
              {mode === 'free' ? 'Explore Free Offline Music' : 'Quick Explore'}
            </Text>
            <Text style={styles.sectionHint}>
              {mode === 'free'
                ? 'Search Audius & Internet Archive (indie, lo-fi, remixes & public domain) and tap the download icon to save offline inside Pulse Music.'
                : 'Browsing artists, albums & tracks uses 0 YouTube quota.'}
            </Text>
            <View style={styles.vibeGrid}>
              {DISCOVERY_VIBES.map((vibe) => {
                const pal = getGlowPalette(vibe.seed);
                return (
                  <Pressable
                    key={vibe.label}
                    onPress={() => {
                      if (mode !== 'free') setMode('all');
                      setQuery(vibe.query);
                    }}
                    style={styles.vibeCardWrap}
                  >
                    <LinearGradient
                      colors={[pal.glowTop, pal.glowMid]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.vibeCard}
                    >
                      <Text style={styles.vibeLabel}>{vibe.label}</Text>
                      <View style={[styles.vibeDot, { backgroundColor: pal.accent }]} />
                    </LinearGradient>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : loading ? (
          <View style={styles.centeredBox}>
            <ActivityIndicator size="large" color={headerGlow.accent} />
            <Text style={styles.statusText}>Searching...</Text>
          </View>
        ) : error ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={26} color={THEME.warning} />
            <Text style={styles.errorText}>{error}</Text>
            {mode === 'youtube' && !youtubeApiKey.trim() && (
              <Pressable
                onPress={() => router.push('/(tabs)/settings')}
                style={[styles.ctaBtn, { backgroundColor: headerGlow.accent }]}
              >
                <Text style={styles.ctaBtnText}>Open Settings</Text>
              </Pressable>
            )}
          </View>
        ) : !hasAnyResults ? (
          <View style={styles.centeredBox}>
            <Ionicons name="musical-notes-outline" size={38} color={THEME.textMuted} />
            <Text style={styles.statusText}>No matches found for "{query.trim()}"</Text>
          </View>
        ) : (
          <View style={styles.resultsWrap}>
            {localResults.length > 0 && (
              <View style={styles.block}>
                <Text style={styles.sectionTitle}>On Your Phone ({localResults.length})</Text>
                {localResults.map((track) => (
                  <TrackRow
                    key={track.id}
                    track={track}
                    onPress={() => playTrack(track, localResults)}
                    onMorePress={() => setActionTrack(track)}
                    showLikeButton
                  />
                ))}
              </View>
            )}

            {artists.length > 0 && (
              <View style={styles.block}>
                <Text style={[styles.sectionTitle, { paddingHorizontal: 14 }]}>Artists</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.hScroll}
                >
                  {artists.map((artist) => (
                    <Pressable
                      key={artist.id}
                      onPress={() =>
                        router.push({
                          pathname: '/artist/[id]',
                          params: {
                            id: artist.id,
                            name: artist.name,
                            artworkUrl: artist.artworkUrl ?? '',
                          },
                        })
                      }
                      style={styles.artistCard}
                    >
                      <TrackArtwork
                        uri={artist.artworkUrl}
                        seed={artist.name}
                        size={96}
                        borderRadius={48}
                        iconName="person"
                      />
                      <Text numberOfLines={1} style={styles.cardTitle}>
                        {artist.name}
                      </Text>
                      <Text numberOfLines={1} style={styles.cardSub}>
                        {artist.genre || 'Artist'}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            )}

            {albums.length > 0 && (
              <View style={styles.block}>
                <Text style={[styles.sectionTitle, { paddingHorizontal: 14 }]}>Albums</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.hScroll}
                >
                  {albums.map((album) => (
                    <Pressable
                      key={album.id}
                      onPress={() =>
                        router.push({
                          pathname: '/album/[id]',
                          params: { id: album.id },
                        })
                      }
                      style={styles.albumCard}
                    >
                      <TrackArtwork
                        uri={album.artworkUrl}
                        seed={`${album.artist}-${album.title}`}
                        size={128}
                        borderRadius={12}
                        iconName="disc"
                      />
                      <Text numberOfLines={1} style={styles.cardTitle}>
                        {album.title}
                      </Text>
                      <Text numberOfLines={1} style={styles.cardSub}>
                        {album.artist}
                        {album.releaseYear ? ` · ${album.releaseYear}` : ''}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            )}

            {onlineTracks.length > 0 && (
              <View style={styles.block}>
                <Text style={[styles.sectionTitle, { paddingHorizontal: 14 }]}>
                  {mode === 'youtube'
                    ? 'YouTube Results'
                    : mode === 'free'
                    ? 'Free Downloadable Tracks'
                    : 'Songs'}
                </Text>
                {onlineTracks.map((track) => {
                  const canDownload = mode === 'free' && Boolean(track.downloadUrl);
                  const isDownloaded = canDownload && localTrackIds.has(getDownloadedTrackId(track.id));
                  const isDownloading = canDownload && downloadingIds.has(track.id);
                  return (
                    <TrackRow
                      key={track.id}
                      track={track}
                      onPress={() => playTrack(track, onlineTracks)}
                      onMorePress={() => setActionTrack(track)}
                      showLikeButton={!canDownload}
                      onDownloadPress={canDownload ? () => handleDownload(track) : undefined}
                      isDownloaded={isDownloaded}
                      isDownloading={isDownloading}
                    />
                  );
                })}
              </View>
            )}
          </View>
        )}
      </ScrollView>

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
  screenTitle: {
    color: THEME.textPrimary,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.bgCard,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
    gap: 10,
    borderWidth: 1,
    borderColor: THEME.borderStrong,
  },
  searchInput: {
    flex: 1,
    color: THEME.textPrimary,
    fontSize: 15,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 8,
    paddingRight: 16,
  },
  modeChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: THEME.bgCard,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  modeChipText: {
    color: THEME.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  modeChipTextActive: {
    color: '#09090D',
    fontWeight: '700',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 28,
  },
  browseSection: {
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 8,
  },
  sectionTitle: {
    color: THEME.textPrimary,
    fontSize: 18,
    fontWeight: '700',
  },
  sectionHint: {
    color: THEME.textSecondary,
    fontSize: 13,
    marginBottom: 8,
  },
  vibeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  vibeCardWrap: {
    width: '48%',
    flexGrow: 1,
  },
  vibeCard: {
    height: 82,
    borderRadius: 16,
    padding: 14,
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: THEME.border,
  },
  vibeLabel: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  vibeDot: {
    width: 24,
    height: 4,
    borderRadius: 2,
  },
  centeredBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 70,
    paddingHorizontal: 24,
    gap: 12,
  },
  statusText: {
    color: THEME.textSecondary,
    fontSize: 14,
    textAlign: 'center',
  },
  errorBox: {
    margin: 16,
    padding: 18,
    borderRadius: 16,
    backgroundColor: THEME.bgCard,
    borderWidth: 1,
    borderColor: 'rgba(255, 180, 84, 0.35)',
    alignItems: 'center',
    gap: 10,
  },
  errorText: {
    color: THEME.textPrimary,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  ctaBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 12,
    marginTop: 4,
  },
  ctaBtnText: {
    color: '#09090D',
    fontWeight: '700',
    fontSize: 13,
  },
  resultsWrap: {
    gap: 20,
    paddingTop: 4,
  },
  block: {
    gap: 8,
  },
  hScroll: {
    paddingHorizontal: 14,
    gap: 12,
  },
  artistCard: {
    width: 104,
    alignItems: 'center',
    gap: 6,
  },
  albumCard: {
    width: 132,
    gap: 6,
  },
  cardTitle: {
    color: THEME.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  cardSub: {
    color: THEME.textSecondary,
    fontSize: 12,
  },
});
