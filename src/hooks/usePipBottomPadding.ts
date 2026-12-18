import { usePlayerStore } from '@/store/playerStore';

/**
 * Returns extra bottom scroll padding whenever the compact floating YouTube PiP
 * corner popup is visible so users can always scroll past it to tap songs/menus.
 */
export function usePipBottomPadding(basePadding = 28): number {
  const isPipVisible = usePlayerStore(
    (s) => s.activePlaybackMode === 'youtube' && Boolean(s.activeYoutubeId) && !s.isExpanded
  );
  return isPipVisible ? basePadding + 132 : basePadding;
}
