import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React, { type ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MiniPlayer } from '@/components/MiniPlayer';
import { usePlayerStore } from '@/store/playerStore';
import { getGlowPalette, THEME } from '@/theme/colors';

type CustomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const TAB_CONFIG: Record<
  string,
  {
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    activeIcon: keyof typeof Ionicons.glyphMap;
  }
> = {
  search: {
    label: 'Search',
    icon: 'search-outline',
    activeIcon: 'search',
  },
  index: {
    label: 'Library',
    icon: 'library-outline',
    activeIcon: 'library',
  },
  settings: {
    label: 'Settings',
    icon: 'settings-outline',
    activeIcon: 'settings',
  },
};

function CustomTabBar({ state, emitter, navigateToTab, insets }: CustomTabBarProps) {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const palette = getGlowPalette(
    currentTrack ? currentTrack.artworkUrl || `${currentTrack.artist}-${currentTrack.title}` : null
  );

  return (
    <View style={[styles.barContainer, { paddingBottom: Math.max(8, insets.bottom) }]}>
      <MiniPlayer />
      <View style={styles.tabRow}>
        {state.routes.map((route, idx) => {
          const cfg = TAB_CONFIG[route.name] ?? {
            label: route.name,
            icon: 'ellipse-outline' as const,
            activeIcon: 'ellipse' as const,
          };
          const focused = state.index === idx;
          const color = focused ? palette.accent : THEME.textSecondary;

          return (
            <Pressable
              key={route.key}
              onPress={() => {
                const event = emitter.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) {
                  navigateToTab(route.key);
                }
              }}
              style={styles.tabItem}
            >
              <Ionicons name={focused ? cfg.activeIcon : cfg.icon} size={23} color={color} />
              <Text style={[styles.tabLabel, { color }]}>{cfg.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <CustomTabBar {...props} />}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tabs.Screen name="search" options={{ title: 'Search' }} />
      <Tabs.Screen name="index" options={{ title: 'Library' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  barContainer: {
    backgroundColor: 'rgba(11, 11, 16, 0.96)',
    borderTopWidth: 1,
    borderTopColor: THEME.border,
    paddingTop: 4,
  },
  tabRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    height: 54,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
});
