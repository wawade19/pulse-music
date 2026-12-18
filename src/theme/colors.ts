export const THEME = {
  bg: '#09090D',
  bgElevated: '#12121A',
  bgCard: '#1A1A25',
  bgCardPressed: '#242434',
  border: 'rgba(255, 255, 255, 0.08)',
  borderStrong: 'rgba(255, 255, 255, 0.16)',
  textPrimary: '#F7F7FA',
  textSecondary: '#A8A8BC',
  textMuted: '#6D6D82',
  accentDefault: '#1ED760',
  danger: '#FF5370',
  warning: '#FFB454',
} as const;

export interface GlowPalette {
  /** Vibrant accent used for pills, active sliders, and icons */
  accent: string;
  /** Rich top glow color for LinearGradient */
  glowTop: string;
  /** Mid-transition deep color for LinearGradient */
  glowMid: string;
  /** Base dark surface */
  glowBottom: string;
  /** Soft translucent tint for mini-player & glass cards */
  surfaceTint: string;
}

const GLOW_PALETTES: GlowPalette[] = [
  {
    accent: '#22D3EE',
    glowTop: '#164E63',
    glowMid: '#0D2533',
    glowBottom: '#09090D',
    surfaceTint: 'rgba(22, 78, 99, 0.48)',
  },
  {
    accent: '#A855F7',
    glowTop: '#4C1D95',
    glowMid: '#211042',
    glowBottom: '#09090D',
    surfaceTint: 'rgba(76, 29, 149, 0.48)',
  },
  {
    accent: '#FB7185',
    glowTop: '#881337',
    glowMid: '#3B0D1D',
    glowBottom: '#09090D',
    surfaceTint: 'rgba(136, 19, 55, 0.48)',
  },
  {
    accent: '#34D399',
    glowTop: '#065F46',
    glowMid: '#092B22',
    glowBottom: '#09090D',
    surfaceTint: 'rgba(6, 95, 70, 0.48)',
  },
  {
    accent: '#F59E0B',
    glowTop: '#78350F',
    glowMid: '#33190B',
    glowBottom: '#09090D',
    surfaceTint: 'rgba(120, 53, 15, 0.48)',
  },
  {
    accent: '#60A5FA',
    glowTop: '#1E3A8A',
    glowMid: '#101D42',
    glowBottom: '#09090D',
    surfaceTint: 'rgba(30, 58, 138, 0.48)',
  },
  {
    accent: '#F472B6',
    glowTop: '#831843',
    glowMid: '#380E22',
    glowBottom: '#09090D',
    surfaceTint: 'rgba(131, 24, 67, 0.48)',
  },
  {
    accent: '#FB923C',
    glowTop: '#7C2D12',
    glowMid: '#36150B',
    glowBottom: '#09090D',
    surfaceTint: 'rgba(124, 45, 18, 0.48)',
  },
  {
    accent: '#818CF8',
    glowTop: '#312E81',
    glowMid: '#17163E',
    glowBottom: '#09090D',
    surfaceTint: 'rgba(49, 46, 129, 0.48)',
  },
  {
    accent: '#2DD4BF',
    glowTop: '#115E59',
    glowMid: '#0A2C2A',
    glowBottom: '#09090D',
    surfaceTint: 'rgba(17, 94, 89, 0.48)',
  },
  {
    accent: '#F87171',
    glowTop: '#7F1D1D',
    glowMid: '#360F10',
    glowBottom: '#09090D',
    surfaceTint: 'rgba(127, 29, 29, 0.48)',
  },
  {
    accent: '#C084FC',
    glowTop: '#581C87',
    glowMid: '#260F3D',
    glowBottom: '#09090D',
    surfaceTint: 'rgba(88, 28, 135, 0.48)',
  },
];

export const DEFAULT_GLOW: GlowPalette = {
  accent: '#1ED760',
  glowTop: '#134E2E',
  glowMid: '#0C2418',
  glowBottom: '#09090D',
  surfaceTint: 'rgba(19, 78, 46, 0.48)',
};

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

/**
 * Deterministically picks a rich Dynamic Album-Art Glow palette for any track,
 * album, or playlist so artwork headers, mini-player, and Now Playing shift smoothly.
 */
export function getGlowPalette(seed?: string | null): GlowPalette {
  if (!seed || !seed.trim()) {
    return DEFAULT_GLOW;
  }
  const index = hashString(seed.trim().toLowerCase()) % GLOW_PALETTES.length;
  return GLOW_PALETTES[index];
}

export function formatDuration(seconds: number | undefined | null): string {
  if (!seconds || !Number.isFinite(seconds) || seconds < 0) {
    return '0:00';
  }
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}
