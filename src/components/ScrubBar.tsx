import React, { useMemo, useRef, useState } from 'react';
import { LayoutChangeEvent, PanResponder, StyleSheet, Text, View } from 'react-native';
import { formatDuration, THEME } from '@/theme/colors';

interface ScrubBarProps {
  positionSec: number;
  durationSec: number;
  accentColor: string;
  onSeek: (seconds: number) => void;
}

export function ScrubBar({ positionSec, durationSec, accentColor, onSeek }: ScrubBarProps) {
  const [barWidth, setBarWidth] = useState(1);
  const [draggingRatio, setDraggingRatio] = useState<number | null>(null);
  const barWidthRef = useRef(1);
  const durationRef = useRef(durationSec);
  const onSeekRef = useRef(onSeek);
  durationRef.current = durationSec;
  onSeekRef.current = onSeek;

  const clampRatio = (x: number) => {
    const width = Math.max(1, barWidthRef.current);
    return Math.max(0, Math.min(1, x / width));
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => durationRef.current > 0,
        onMoveShouldSetPanResponder: () => durationRef.current > 0,
        onPanResponderGrant: (evt) => {
          const ratio = clampRatio(evt.nativeEvent.locationX);
          setDraggingRatio(ratio);
        },
        onPanResponderMove: (evt) => {
          const ratio = clampRatio(evt.nativeEvent.locationX);
          setDraggingRatio(ratio);
        },
        onPanResponderRelease: (evt) => {
          const ratio = clampRatio(evt.nativeEvent.locationX);
          setDraggingRatio(null);
          if (durationRef.current > 0) {
            onSeekRef.current(ratio * durationRef.current);
          }
        },
        onPanResponderTerminate: () => {
          setDraggingRatio(null);
        },
      }),
    []
  );

  const handleLayout = (event: LayoutChangeEvent) => {
    const w = event.nativeEvent.layout.width;
    if (w > 0) {
      barWidthRef.current = w;
      setBarWidth(w);
    }
  };

  const effectiveRatio =
    draggingRatio !== null
      ? draggingRatio
      : durationSec > 0
      ? Math.max(0, Math.min(1, positionSec / durationSec))
      : 0;

  const displayPos = draggingRatio !== null ? draggingRatio * durationSec : positionSec;
  const thumbLeft = Math.max(0, Math.min(barWidth - 14, effectiveRatio * barWidth - 7));

  return (
    <View style={styles.container}>
      <View style={styles.touchArea} onLayout={handleLayout} {...panResponder.panHandlers}>
        <View style={[styles.track, draggingRatio !== null && styles.trackActive]}>
          <View
            style={[
              styles.fill,
              {
                width: `${effectiveRatio * 100}%`,
                backgroundColor: accentColor,
              },
            ]}
          />
        </View>
        <View
          pointerEvents="none"
          style={[
            styles.thumb,
            {
              left: thumbLeft,
              backgroundColor: '#FFFFFF',
              transform: [{ scale: draggingRatio !== null ? 1.25 : 1 }],
            },
          ]}
        />
      </View>
      <View style={styles.timeRow}>
        <Text style={styles.timeText}>{formatDuration(displayPos)}</Text>
        <Text style={styles.timeText}>{formatDuration(durationSec)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  touchArea: {
    height: 30,
    justifyContent: 'center',
  },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    overflow: 'hidden',
  },
  trackActive: {
    height: 6,
    borderRadius: 3,
  },
  fill: {
    height: '100%',
    borderRadius: 3,
  },
  thumb: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  timeText: {
    color: THEME.textSecondary,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
});
