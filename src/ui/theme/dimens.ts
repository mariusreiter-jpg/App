/**
 * Zentrale Abstands-, Radius- und Touch-Ziel-Tokens (1:1 Spiegelung von Dimens.kt).
 */
export const APP_DIMEN_TOKENS = [
  { token: 'TouchTargetMin', value: '48 dp', note: 'Mindestmaß aller Bedienelemente' },
  { token: 'TouchTargetPrimary', value: '56 dp', note: 'Primäre Zeilen & Aktionen' },
  { token: 'BottomNavHeight', value: '68 dp', note: 'Daumenzone unten' },
  { token: 'ScreenHorizontalPadding', value: '16 dp', note: 'Außenabstand links/rechts' },
  { token: 'RadiusLg', value: '16 dp', note: 'Karten (AppCard)' },
  { token: 'RadiusSheet', value: '24 dp', note: 'Bottom-Sheet oben' },
] as const;
