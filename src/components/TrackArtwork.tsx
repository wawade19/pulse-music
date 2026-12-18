import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { getGlowPalette } from '@/theme/colors';

interface TrackArtworkProps {
  uri?: string | null;
  seed?: string;
  size: number;
  borderRadius?: number;
  iconName?: keyof typeof Ionicons.glyphMap;
}

export function TrackArtwork({
  uri,
  seed,
  size,
  borderRadius = 8,
  iconName = 'musical-notes',
}: TrackArtworkProps) {
  const palette = getGlowPalette(seed);

  if (uri) {
    return (
      <View
        style={[
          styles.wrapper,
          {
            width: size,
            height: size,
            borderRadius,
            backgroundColor: palette.glowMid,
          },
        ]}
      >
        <Image
          source={{ uri }}
          style={{ width: size, height: size, borderRadius }}
          contentFit="cover"
          transition={200}
        />
      </View>
    );
  }

  return (
    <LinearGradient
      colors={[palette.accent, palette.glowTop, palette.glowMid]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[
        styles.fallback,
        {
          width: size,
          height: size,
          borderRadius,
        },
      ]}
    >
      <Ionicons name={iconName} size={Math.max(18, Math.round(size * 0.42))} color="#FFFFFF" />
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    overflow: 'hidden',
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
