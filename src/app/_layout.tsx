import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AudioEngine } from '@/components/AudioEngine';
import { NowPlayingOverlay } from '@/components/NowPlayingOverlay';
import { useLibraryStore } from '@/store/libraryStore';
import { THEME } from '@/theme/colors';

export default function RootLayout() {
  const hydrate = useLibraryStore((s) => s.hydrate);

  useEffect(() => {
    hydrate().catch(() => {});
  }, [hydrate]);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <View style={styles.root}>
          <StatusBar style="light" />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: THEME.bg },
              animation: 'slide_from_right',
            }}
          >
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="playlist/[id]" />
            <Stack.Screen name="album/[id]" />
            <Stack.Screen name="artist/[id]" />
          </Stack>
          <AudioEngine />
          <NowPlayingOverlay />
        </View>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: THEME.bg,
  },
});
