import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import YoutubePlayer, { type YoutubeIframeRef } from 'react-native-youtube-iframe';
import { ScrubBar } from '@/components/ScrubBar';
import { TrackActionSheet } from '@/components/TrackActionSheet';
import { TrackArtwork } from '@/components/TrackArtwork';
import { useLibraryStore } from '@/store/libraryStore';
import { usePlayerStore } from '@/store/playerStore';
import { getGlowPalette, THEME } from '@/theme/colors';
import type { Track } from '@/types/music';

/**
 * Full-screen Dynamic Album-Art Glow Now Playing sheet + persistent YouTube player.
 * Keeping YoutubePlayer in a single stable slot prevents WebView unmounting when
 * minimizing Now Playing so audio never interrupts while browsing tabs.
 */
export function NowPlayingOverlay() {
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const ytRef = useRef<YoutubeIframeRef>(null);
  const [actionTrack, setActionTrack] = useState<Track | null>(null);

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const queue = usePlayerStore((s) => s.queue);
  const currentIndex = usePlayerStore((s) => s.currentIndex);
  const activePlaybackMode = usePlayerStore((s) => s.activePlaybackMode);
  const activeYoutubeId = usePlayerStore((s) => s.activeYoutubeId);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const isResolving = usePlayerStore((s) => s.isResolving);
  const playbackError = usePlayerStore((s) => s.playbackError);
  const positionSec = usePlayerStore((s) => s.positionSec);
  const durationSec = usePlayerStore((s) => s.durationSec);
  const isShuffled = usePlayerStore((s) => s.isShuffled);
  const repeatMode = usePlayerStore((s) => s.repeatMode);
  const isExpanded = usePlayerStore((s) => s.isExpanded);
  const isQueueVisible = usePlayerStore((s) => s.isQueueVisible);
  const pendingSeekSec = usePlayerStore((s) => s.pendingSeekSec);

  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause);
  const nextTrack = usePlayerStore((s) => s.nextTrack);
  const previousTrack = usePlayerStore((s) => s.previousTrack);
  const seekTo = usePlayerStore((s) => s.seekTo);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const cycleRepeatMode = usePlayerStore((s) => s.cycleRepeatMode);
  const setExpanded = usePlayerStore((s) => s.setExpanded);
  const setQueueVisible = usePlayerStore((s) => s.setQueueVisible);
  const jumpToQueueIndex = usePlayerStore((s) => s.jumpToQueueIndex);
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue);
  const moveQueueItem = usePlayerStore((s) => s.moveQueueItem);
  const clearUpcomingQueue = usePlayerStore((s) => s.clearUpcomingQueue);
  const stopAndClose = usePlayerStore((s) => s.stopAndClose);

  const isLiked = useLibraryStore((s) =>
    currentTrack ? s.likedIds.has(currentTrack.id) : false
  );
  const toggleLike = useLibraryStore((s) => s.toggleLike);

  const isYoutubeActive = activePlaybackMode === 'youtube' && Boolean(activeYoutubeId);

  // Poll YouTube player current time & duration while active
  useEffect(() => {
    if (!isYoutubeActive) return;
    const timer = setInterval(async () => {
      try {
        const [pos, dur] = await Promise.all([
          ytRef.current?.getCurrentTime() ?? Promise.resolve(0),
          ytRef.current?.getDuration() ?? Promise.resolve(0),
        ]);
        if (typeof pos === 'number' && Number.isFinite(pos)) {
          usePlayerStore.getState().syncProgress(pos, dur || 0);
        }
      } catch {
        // Ignore polling errors while WebView initializes
      }
    }, 500);
    return () => clearInterval(timer);
  }, [isYoutubeActive, activeYoutubeId]);

  // Execute seek requests on YouTube player
  useEffect(() => {
    if (!isYoutubeActive || pendingSeekSec === null) return;
    const target = pendingSeekSec;
    usePlayerStore.getState().clearPendingSeek();
    try {
      ytRef.current?.seekTo(target, true);
    } catch {
      // Ignore seek errors before player ready
    }
  }, [isYoutubeActive, pendingSeekSec]);

  const handleYoutubeStateChange = useCallback((state: string) => {
    const store = usePlayerStore.getState();
    if (state === 'ended') {
      store.handleTrackEnded().catch(() => {});
    } else if (state === 'playing') {
      if (!store.isPlaying) store.setEnginePlaying(true);
    } else if (state === 'paused') {
      if (store.isPlaying) store.setEnginePlaying(false);
    }
  }, []);

  const handleYoutubeError = useCallback((err: string) => {
    usePlayerStore
      .getState()
      .setPlaybackError(`YouTube playback issue (${err}). Skipping or try another result.`);
  }, []);

  if (!currentTrack) return null;

  const palette = getGlowPalette(
    currentTrack.artworkUrl || `${currentTrack.artist}-${currentTrack.title}`
  );

  const stageWidth = Math.min(screenWidth - 48, 380);
  const ytExpandedHeight = Math.round((stageWidth * 9) / 16);
  const pipWidth = 200;
  const pipHeight = 113;

  const upcomingIndices = queue
    .map((_, idx) => idx)
    .filter((idx) => idx > currentIndex);

  const sourceLabel =
    activePlaybackMode === 'local'
      ? 'LOCAL OFFLINE'
      : activePlaybackMode === 'youtube'
      ? 'YOUTUBE STREAM'
      : activePlaybackMode === 'preview'
      ? '30S PREVIEW'
      : 'READY';

  return (
    <>
      {isExpanded && (
        <View style={[styles.fullscreenOverlay, { paddingTop: insets.top }]}>
          <LinearGradient
            colors={[palette.glowTop, palette.glowMid, THEME.bg]}
            locations={[0, 0.45, 0.92]}
            style={StyleSheet.absoluteFill}
          />

          {/* Top Navigation Bar */}
          <View style={styles.topBar}>
            <Pressable
              onPress={() => {
                setQueueVisible(false);
                setExpanded(false);
              }}
              hitSlop={12}
              style={styles.topIconBtn}
            >
              <Ionicons name="chevron-down" size={26} color="#FFFFFF" />
            </Pressable>

            <View style={styles.topCenter}>
              <Text style={styles.playingFromLabel}>{sourceLabel}</Text>
              <Text numberOfLines={1} style={styles.playingFromAlbum}>
                {currentTrack.album || 'Now Playing'}
              </Text>
            </View>

            <View style={styles.topRightActions}>
              <Pressable
                onPress={() => setActionTrack(currentTrack)}
                hitSlop={10}
                style={styles.topIconBtn}
              >
                <Ionicons name="ellipsis-horizontal" size={22} color="#FFFFFF" />
              </Pressable>
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                  stopAndClose();
                }}
                hitSlop={10}
                accessibilityLabel="Stop and close player"
                style={styles.topIconBtn}
              >
                <Ionicons name="close" size={24} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>

          {isQueueVisible ? (
            <View style={styles.queueContainer}>
              <View style={styles.queueHeader}>
                <View>
                  <Text style={styles.queueTitle}>Up Next</Text>
                  <Text style={styles.queueSubtitle}>
                    {upcomingIndices.length}{' '}
                    {upcomingIndices.length === 1 ? 'track' : 'tracks'} queued
                  </Text>
                </View>
                <View style={styles.queueHeaderActions}>
                  {upcomingIndices.length > 0 && (
                    <Pressable onPress={clearUpcomingQueue} style={styles.clearBtn}>
                      <Text style={styles.clearBtnText}>Clear</Text>
                    </Pressable>
                  )}
                  <Pressable
                    onPress={() => setQueueVisible(false)}
                    style={[styles.doneQueueBtn, { backgroundColor: palette.accent }]}
                  >
                    <Text style={styles.doneQueueText}>Player</Text>
                  </Pressable>
                </View>
              </View>

              <ScrollView
                style={styles.queueList}
                contentContainerStyle={{ paddingBottom: Math.max(24, insets.bottom + 16) }}
              >
                <Text style={styles.queueSectionLabel}>NOW PLAYING</Text>
                <View style={styles.nowPlayingQueueCard}>
                  <TrackArtwork
                    uri={currentTrack.artworkUrl}
                    seed={`${currentTrack.artist}-${currentTrack.title}`}
                    size={46}
                    borderRadius={8}
                  />
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={[styles.qTrackTitle, { color: palette.accent }]}>
                      {currentTrack.title}
                    </Text>
                    <Text numberOfLines={1} style={styles.qTrackArtist}>
                      {currentTrack.artist}
                    </Text>
                  </View>
                  <Ionicons name="volume-high" size={18} color={palette.accent} />
                </View>

                <Text style={[styles.queueSectionLabel, { marginTop: 18 }]}>NEXT IN QUEUE</Text>
                {upcomingIndices.length === 0 ? (
                  <View style={styles.emptyQueueBox}>
                    <Ionicons name="list-outline" size={32} color={THEME.textMuted} />
                    <Text style={styles.emptyQueueText}>
                      Nothing queued next. Tap ••• on any song to add it to your queue.
                    </Text>
                  </View>
                ) : (
                  upcomingIndices.map((qIdx, pos) => {
                    const item = queue[qIdx];
                    return (
                      <Pressable
                        key={`${item.id}_${qIdx}`}
                        onPress={() => jumpToQueueIndex(qIdx)}
                        style={styles.queueRow}
                      >
                        <TrackArtwork
                          uri={item.artworkUrl}
                          seed={`${item.artist}-${item.title}`}
                          size={44}
                          borderRadius={8}
                        />
                        <View style={{ flex: 1 }}>
                          <Text numberOfLines={1} style={styles.qTrackTitle}>
                            {item.title}
                          </Text>
                          <Text numberOfLines={1} style={styles.qTrackArtist}>
                            {item.artist}
                          </Text>
                        </View>

                        <View style={styles.queueMoveBtns}>
                          <Pressable
                            onPress={() => pos > 0 && moveQueueItem(qIdx, qIdx - 1)}
                            disabled={pos === 0}
                            hitSlop={6}
                            style={{ opacity: pos === 0 ? 0.25 : 1, padding: 4 }}
                          >
                            <Ionicons name="chevron-up" size={18} color="#FFFFFF" />
                          </Pressable>
                          <Pressable
                            onPress={() =>
                              pos < upcomingIndices.length - 1 && moveQueueItem(qIdx, qIdx + 1)
                            }
                            disabled={pos === upcomingIndices.length - 1}
                            hitSlop={6}
                            style={{
                              opacity: pos === upcomingIndices.length - 1 ? 0.25 : 1,
                              padding: 4,
                            }}
                          >
                            <Ionicons name="chevron-down" size={18} color="#FFFFFF" />
                          </Pressable>
                          <Pressable
                            onPress={() => removeFromQueue(qIdx)}
                            hitSlop={6}
                            style={{ padding: 4 }}
                          >
                            <Ionicons name="close" size={18} color={THEME.textSecondary} />
                          </Pressable>
                        </View>
                      </Pressable>
                    );
                  })
                )}
              </ScrollView>
            </View>
          ) : (
            <View style={[styles.playerBody, { paddingBottom: Math.max(24, insets.bottom + 12) }]}>
              {/* Center Stage: Artwork (or space reserved for persistent YouTube player) */}
              <View style={styles.artworkStage}>
                {isYoutubeActive ? (
                  <View style={{ width: stageWidth, height: ytExpandedHeight }} />
                ) : (
                  <View
                    style={[
                      styles.artworkHalo,
                      {
                        shadowColor: palette.accent,
                      },
                    ]}
                  >
                    <TrackArtwork
                      uri={currentTrack.artworkUrl}
                      seed={`${currentTrack.artist}-${currentTrack.title}`}
                      size={Math.min(stageWidth - 16, 300)}
                      borderRadius={20}
                    />
                  </View>
                )}
              </View>

              {/* Error or Preview Banner */}
              {playbackError && (
                <View style={styles.noticePill}>
                  <Ionicons name="information-circle-outline" size={16} color={THEME.warning} />
                  <Text style={styles.noticeText} numberOfLines={2}>
                    {playbackError}
                  </Text>
                </View>
              )}

              {/* Title + Artist + Like */}
              <View style={styles.metaRow}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text numberOfLines={1} style={styles.nowTitle}>
                    {currentTrack.title}
                  </Text>
                  <Text numberOfLines={1} style={styles.nowArtist}>
                    {currentTrack.artist}
                  </Text>
                </View>

                <Pressable
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                    toggleLike(currentTrack).catch(() => {});
                  }}
                  hitSlop={12}
                  style={styles.likeBtn}
                >
                  <Ionicons
                    name={isLiked ? 'heart' : 'heart-outline'}
                    size={28}
                    color={isLiked ? palette.accent : '#FFFFFF'}
                  />
                </Pressable>
              </View>

              {/* Progress Scrub Bar */}
              <ScrubBar
                positionSec={positionSec}
                durationSec={durationSec || currentTrack.durationSec}
                accentColor={palette.accent}
                onSeek={seekTo}
              />

              {/* Primary Transport Controls */}
              <View style={styles.controlsRow}>
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    toggleShuffle();
                  }}
                  hitSlop={10}
                  style={styles.sideControlBtn}
                >
                  <Ionicons
                    name="shuffle"
                    size={24}
                    color={isShuffled ? palette.accent : THEME.textSecondary}
                  />
                  {isShuffled && (
                    <View style={[styles.activeDot, { backgroundColor: palette.accent }]} />
                  )}
                </Pressable>

                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    previousTrack().catch(() => {});
                  }}
                  hitSlop={10}
                  style={styles.skipBtn}
                >
                  <Ionicons name="play-skip-back" size={32} color="#FFFFFF" />
                </Pressable>

                <Pressable
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                    togglePlayPause();
                  }}
                  style={[
                    styles.playCircle,
                    {
                      backgroundColor: '#FFFFFF',
                      shadowColor: palette.accent,
                    },
                  ]}
                >
                  {isResolving ? (
                    <ActivityIndicator size="small" color="#09090D" />
                  ) : (
                    <Ionicons
                      name={isPlaying ? 'pause' : 'play'}
                      size={32}
                      color="#09090D"
                      style={!isPlaying ? { marginLeft: 3 } : undefined}
                    />
                  )}
                </Pressable>

                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    nextTrack(false).catch(() => {});
                  }}
                  hitSlop={10}
                  style={styles.skipBtn}
                >
                  <Ionicons name="play-skip-forward" size={32} color="#FFFFFF" />
                </Pressable>

                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    cycleRepeatMode();
                  }}
                  hitSlop={10}
                  style={styles.sideControlBtn}
                >
                  <Ionicons
                    name="repeat"
                    size={24}
                    color={repeatMode !== 'off' ? palette.accent : THEME.textSecondary}
                  />
                  {repeatMode === 'one' ? (
                    <View style={[styles.repeatOneBadge, { backgroundColor: palette.accent }]}>
                      <Text style={styles.repeatOneText}>1</Text>
                    </View>
                  ) : repeatMode === 'all' ? (
                    <View style={[styles.activeDot, { backgroundColor: palette.accent }]} />
                  ) : null}
                </Pressable>
              </View>

              {/* Bottom Utility Row */}
              <View style={styles.footerRow}>
                <Pressable
                  onPress={() => setActionTrack(currentTrack)}
                  style={styles.footerPill}
                >
                  <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.footerPillText}>Add to Playlist</Text>
                </Pressable>

                <Pressable
                  onPress={() => setQueueVisible(true)}
                  style={styles.footerPill}
                >
                  <Ionicons name="list" size={18} color="#FFFFFF" />
                  <Text style={styles.footerPillText}>
                    Queue ({Math.max(0, queue.length - currentIndex - 1)})
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>
      )}

      {/*
        Single persistent YouTube Player host so the WebView never unmounts
        when expanding/minimizing Now Playing or switching tabs.
      */}
      {isYoutubeActive && activeYoutubeId && Platform.OS !== 'web' && (
        <View
          pointerEvents={isExpanded && isQueueVisible ? 'none' : 'box-none'}
          style={[
            styles.ytHostBase,
            isExpanded
              ? isQueueVisible
                ? styles.ytHiddenDuringQueue
                : {
                    top: insets.top + 82,
                    left: (screenWidth - stageWidth) / 2,
                    width: stageWidth,
                    height: ytExpandedHeight,
                    borderRadius: 18,
                    borderColor: palette.accent,
                  }
              : {
                  bottom: insets.bottom + 132,
                  right: 12,
                  width: pipWidth,
                  height: pipHeight,
                  borderRadius: 12,
                  borderColor: THEME.borderStrong,
                },
          ]}
        >
          <YoutubePlayer
            ref={ytRef}
            width={isExpanded && !isQueueVisible ? stageWidth : pipWidth}
            height={isExpanded && !isQueueVisible ? ytExpandedHeight : pipHeight}
            play={isPlaying}
            videoId={activeYoutubeId}
            onChangeState={handleYoutubeStateChange}
            onError={handleYoutubeError}
            initialPlayerParams={{
              controls: true,
              rel: false,
              preventFullScreen: true,
            }}
            webViewProps={{
              allowsInlineMediaPlayback: true,
              mediaPlaybackRequiresUserAction: false,
            }}
          />

          {!isExpanded && (
            <View style={styles.pipActions}>
              <Pressable
                onPress={() => setExpanded(true)}
                hitSlop={8}
                accessibilityLabel="Expand player"
                style={styles.pipChip}
              >
                <Ionicons name="expand" size={14} color="#FFFFFF" />
              </Pressable>
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                  stopAndClose();
                }}
                hitSlop={8}
                accessibilityLabel="Stop and close video"
                style={styles.pipChip}
              >
                <Ionicons name="close" size={15} color="#FFFFFF" />
              </Pressable>
            </View>
          )}
        </View>
      )}

      <TrackActionSheet track={actionTrack} onClose={() => setActionTrack(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  fullscreenOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 40,
    backgroundColor: THEME.bg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    height: 56,
  },
  topIconBtn: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  topCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  playingFromLabel: {
    color: 'rgba(255, 255, 255, 0.65)',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  playingFromAlbum: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  playerBody: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'space-between',
  },
  artworkStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
  },
  artworkHalo: {
    borderRadius: 22,
    shadowOpacity: 0.45,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 10 },
    elevation: 16,
  },
  noticePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    borderWidth: 1,
    borderColor: 'rgba(255, 180, 84, 0.35)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 10,
  },
  noticeText: {
    color: '#FDE68A',
    fontSize: 12,
    flex: 1,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  nowTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
  },
  nowArtist: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontSize: 15,
    fontWeight: '500',
  },
  likeBtn: {
    padding: 4,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: 16,
  },
  sideControlBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    marginTop: 3,
  },
  repeatOneBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 15,
    height: 15,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  repeatOneText: {
    color: '#09090D',
    fontSize: 9,
    fontWeight: '900',
  },
  skipBtn: {
    width: 50,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.5,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 4,
  },
  footerPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: THEME.border,
  },
  footerPillText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  queueContainer: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 8,
  },
  queueHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  queueTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
  },
  queueSubtitle: {
    color: THEME.textSecondary,
    fontSize: 13,
    marginTop: 2,
  },
  queueHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  clearBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  clearBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  doneQueueBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 10,
  },
  doneQueueText: {
    color: '#09090D',
    fontSize: 13,
    fontWeight: '700',
  },
  queueList: {
    flex: 1,
  },
  queueSectionLabel: {
    color: 'rgba(255, 255, 255, 0.55)',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 8,
  },
  nowPlayingQueueCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: THEME.borderStrong,
  },
  queueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 12,
  },
  qTrackTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  qTrackArtist: {
    color: THEME.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  queueMoveBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  emptyQueueBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    gap: 10,
  },
  emptyQueueText: {
    color: THEME.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    maxWidth: 260,
  },
  ytHostBase: {
    position: 'absolute',
    zIndex: 55,
    overflow: 'hidden',
    backgroundColor: '#000000',
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.55,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 16,
  },
  ytHiddenDuringQueue: {
    bottom: -200,
    right: 12,
    width: 200,
    height: 113,
    opacity: 0.01,
  },
  pipActions: {
    position: 'absolute',
    top: 6,
    right: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pipChip: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
