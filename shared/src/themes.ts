import type { ThemeConfig, ThemeId } from './types.js';

export const THEMES: Record<ThemeId, ThemeConfig> = {
  'ivory-gold': {
    id: 'ivory-gold',
    name: 'Ivory & Gold Editorial',
    tagline: 'Timeless Classic',
    description:
      'Silky crossfades, hairline champagne-gold borders, and a tactile linen invitation card.',
    isDark: false,
    palette: {
      bg: '#FAF7F2',
      surface: '#FFFFFF',
      text: '#2C2420',
      textMuted: '#6E625B',
      accent: '#C5A059',
      accentSoft: 'rgba(197, 160, 89, 0.14)',
      border: 'rgba(197, 160, 89, 0.35)',
      scrim: 'linear-gradient(180deg, rgba(22,18,15,0.12) 0%, rgba(22,18,15,0.62) 100%)',
    },
    fonts: {
      display: "'Cormorant Garamond', Georgia, serif",
      body: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
    },
    defaultTransition: 'crossfade',
    defaultFilmGrain: false,
    defaultLightLeak: false,
    cardStyle: {
      borderStyle: '1px solid rgba(197, 160, 89, 0.45)',
      textureClass: 'theme-linen-texture',
      ornament: 'gold-hairline',
    },
  },
  'midnight-cinema': {
    id: 'midnight-cinema',
    name: 'Midnight Cinema',
    tagline: 'Black-Tie Dramatic',
    description:
      'Obsidian letterbox framing, dip-to-black cuts, subtle 35mm grain, and antique brass typography.',
    isDark: true,
    palette: {
      bg: '#0D0D10',
      surface: '#16161B',
      text: '#F4EFE6',
      textMuted: '#A7A095',
      accent: '#D4AF37',
      accentSoft: 'rgba(212, 175, 55, 0.15)',
      border: 'rgba(212, 175, 55, 0.32)',
      scrim: 'linear-gradient(180deg, rgba(7,7,10,0.25) 0%, rgba(7,7,10,0.78) 100%)',
    },
    fonts: {
      display: "'Playfair Display', Georgia, serif",
      body: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    },
    defaultTransition: 'dip-to-black',
    defaultFilmGrain: true,
    defaultLightLeak: false,
    cardStyle: {
      borderStyle: '1px solid rgba(212, 175, 55, 0.38)',
      textureClass: 'theme-cinema-velvet',
      ornament: 'cinema-frame',
    },
  },
  'botanical-garden': {
    id: 'botanical-garden',
    name: 'Botanical Garden',
    tagline: 'Organic Romantic',
    description:
      'Soft blur-dissolves, sage mist paper, forest olive ink, and delicate terracotta blush accents.',
    isDark: false,
    palette: {
      bg: '#F2F5F0',
      surface: '#FAFCF9',
      text: '#2F3E34',
      textMuted: '#637568',
      accent: '#C88A78',
      accentSoft: 'rgba(200, 138, 120, 0.16)',
      border: 'rgba(47, 62, 52, 0.22)',
      scrim: 'linear-gradient(180deg, rgba(20,28,22,0.14) 0%, rgba(20,28,22,0.62) 100%)',
    },
    fonts: {
      display: "'Fraunces', Georgia, serif",
      body: "'DM Sans', -apple-system, BlinkMacSystemFont, sans-serif",
    },
    defaultTransition: 'blur-dissolve',
    defaultFilmGrain: false,
    defaultLightLeak: false,
    cardStyle: {
      borderStyle: '1px solid rgba(47, 62, 52, 0.24)',
      textureClass: 'theme-botanical-paper',
      ornament: 'botanical-leaf',
    },
  },
  'super8-nostalgia': {
    id: 'super8-nostalgia',
    name: 'Super 8 Nostalgia',
    tagline: 'Warm Vintage Film',
    description:
      'Warm light-leak transitions, sepia ink, sunset amber date stamps, and a gentle analog vignette.',
    isDark: false,
    palette: {
      bg: '#F6EFE4',
      surface: '#FBF7F0',
      text: '#3A2B22',
      textMuted: '#7A6456',
      accent: '#D97B43',
      accentSoft: 'rgba(217, 123, 67, 0.16)',
      border: 'rgba(138, 96, 68, 0.28)',
      scrim: 'linear-gradient(180deg, rgba(35,22,14,0.16) 0%, rgba(35,22,14,0.68) 100%)',
    },
    fonts: {
      display: "'Instrument Serif', Georgia, serif",
      body: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
      mono: "'Space Mono', ui-monospace, monospace",
    },
    defaultTransition: 'crossfade',
    defaultFilmGrain: true,
    defaultLightLeak: true,
    cardStyle: {
      borderStyle: '1px solid rgba(217, 123, 67, 0.36)',
      textureClass: 'theme-super8-paper',
      ornament: 'super8-border',
    },
  },
};

export const THEME_LIST: ThemeConfig[] = Object.values(THEMES);

export function getTheme(id: ThemeId | string | undefined): ThemeConfig {
  if (id && id in THEMES) {
    return THEMES[id as ThemeId];
  }
  return THEMES['ivory-gold'];
}
