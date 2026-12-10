/**
 * Finale zentrale Typografie-Tokens (1:1 Spiegelung von android/.../ui/theme/Type.kt).
 * Outfit (Display) + DM Sans (UI) + IBM Plex Mono (Zahlen/Messwerte mit tnum).
 */
export const APP_TYPE_SCALE = [
  {
    token: 'displayLarge',
    spec: '32 sp · IBM Plex Mono Bold · tnum',
    sample: '104,4 kg',
    className: 'font-mono text-3xl font-bold tracking-tight tabular-nums text-ink',
  },
  {
    token: 'headlineMedium',
    spec: '26 sp · Outfit Bold',
    sample: 'PUSH A · Heute',
    className: 'font-display text-2xl font-bold tracking-wide text-headline',
  },
  {
    token: 'titleMedium',
    spec: '16 sp · DM Sans SemiBold',
    sample: 'Donnerstag, 10.12.2026',
    className: 'font-sans text-base font-semibold text-ink',
  },
  {
    token: 'bodyMedium',
    spec: '14 sp · DM Sans Regular',
    sample: 'Kompakte Tageskarte & Scroll-Rad beim Training',
    className: 'font-sans text-sm text-ink-secondary',
  },
  {
    token: 'labelSmall',
    spec: '11 sp · DM Sans Medium',
    sample: 'Heute · Training · Übungen · Verlauf',
    className: 'font-sans text-[11px] font-medium text-ink-muted',
  },
] as const;
