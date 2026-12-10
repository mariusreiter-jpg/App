/**
 * Zentrale Farb-Tokens (1:1 Spiegelung von android/.../ui/theme/Color.kt).
 * Clean Dark OLED Design (neutrale Charcoal-Flächen, weiße Typografie, ruhiger blauer Akzent).
 */
export const APP_COLOR_TOKENS = [
  { name: 'BackgroundOled', hex: '#000000', role: 'OLED-Hintergrund', swatchClass: 'bg-oled' },
  { name: 'SurfacePrimary', hex: '#1C1C1E', role: 'Charcoal-Karten & Floating-Dock', swatchClass: 'bg-surface' },
  { name: 'SurfaceElevated', hex: '#28282C', role: 'Eingaben, Kacheln & Icon-Kreise', swatchClass: 'bg-surface-elevated' },
  { name: 'AccentPrimary', hex: '#2F80ED', role: 'Primärer Akzent (Schalter & CTA)', swatchClass: 'bg-accent' },
  { name: 'AccentSecondary', hex: '#38BDF8', role: 'Health Connect & Sekundärlinie', swatchClass: 'bg-accent-secondary' },
  { name: 'AccentTertiary', hex: '#FB923C', role: 'Xiaomi-CSV & Hinweise', swatchClass: 'bg-accent-tertiary' },
] as const;

export const SCORE_COLOR_TOKENS = [
  { score: 1, hex: '#EF4444', label: '1', bgClass: 'bg-score-1' },
  { score: 2, hex: '#F97316', label: '2', bgClass: 'bg-score-2' },
  { score: 3, hex: '#EAB308', label: '3', bgClass: 'bg-score-3' },
  { score: 4, hex: '#84CC16', label: '4', bgClass: 'bg-score-4' },
  { score: 5, hex: '#22C55E', label: '5', bgClass: 'bg-score-5' },
] as const;
