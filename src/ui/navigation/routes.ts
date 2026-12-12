/**
 * Zentrale Routen-Definitionen für Schritt 0 (gespiegelt aus AppDestination.kt).
 */
export type AppRouteId =
  | 'heute'
  | 'training'
  | 'uebungen'
  | 'verlauf'
  | 'import_sync'
  | 'einstellungen';

export interface AppRouteDefinition {
  id: AppRouteId;
  label: string;
  shortLabel: string;
  areaLabel: string;
  isPrimaryBottomTab: boolean;
  plannedSummary: string;
  plannedDetails: string[];
}

export const APP_ROUTES: AppRouteDefinition[] = [
  {
    id: 'heute',
    label: 'Heute',
    shortLabel: 'Heute',
    areaLabel: 'Bereich B · Täglicher Tracker',
    isPrimaryBottomTab: true,
    plannedSummary:
      'Tageskarte für Körpergewicht, Ernährung, Aktivität, Schlaf, Biofeedback, Biometrie und den gewählten Trainingstag.',
    plannedDetails: [
      'Körpergewicht & Wiegezeit (manuell)',
      'Gruppen: Ernährung, Aktivität, Schlaf, Biofeedback, Biometrie',
      'Quellen-Icons & Schutz manueller Eingaben',
    ],
  },
  {
    id: 'training',
    label: 'Training',
    shortLabel: 'Training',
    areaLabel: 'Bereich A · Aktives Workout & Plan',
    isPrimaryBottomTab: true,
    plannedSummary:
      'Freie Auswahl & Umbenennen der Trainingseinheit (PULL A, PUSH A, LEGS A, PULL B, PUSH B, LEGS B) und aktives Satz-Logging mit Scroll-Rad, ausklappbarer Vorwoche und Pausentimer.',
    plannedDetails: [
      'Freie Wahl des Trainingstags (keine erzwungene Rotation)',
      'Satz-Logging mit Vorwoche, Top-Set/Backoff & RIR/RPE',
      'Progressions-Hinweis bei Erreichen des Wdh.-Ziels',
    ],
  },
  {
    id: 'uebungen',
    label: 'Übungen',
    shortLabel: 'Übungen',
    areaLabel: 'Bereich A · Katalog, Maschinen & Setups',
    isPrimaryBottomTab: true,
    plannedSummary:
      'Strukturierter Übungskatalog nach Muskelgruppe, Bewegung, Equipment und Variante sowie versionierte Maschinen-Setups.',
    plannedDetails: [
      'Filter in max. 3 Taps (Muskelgruppe → Bewegung → Equipment)',
      'Expliziter „nicht vorhanden“-Zustand bei Geräte-Optionen',
      'Setup-Versionierung ohne Änderung historischer Workouts',
    ],
  },
  {
    id: 'verlauf',
    label: 'Verlauf',
    shortLabel: 'Verlauf',
    areaLabel: 'Bereich A & B · Fortschritt & Kurven',
    isPrimaryBottomTab: true,
    plannedSummary:
      'Übungs-Fortschritt nach Setup sowie Kalenderwochen (Mo–So) und Verläufe für Körpergewicht, HRV und Schlaf.',
    plannedDetails: [
      'Wochenblöcke analog „Täglicher Tracker“ ab Programmstart',
      'Schlafenszeit-Mittelung über Mitternacht',
      'Trainingshistorie je Übung und Setup-Version',
    ],
  },
  {
    id: 'import_sync',
    label: 'Import & Sync',
    shortLabel: 'Sync',
    areaLabel: 'Bereich C · Health Connect & Xiaomi-CSV',
    isPrimaryBottomTab: false,
    plannedSummary:
      'Vordergrund-Abgleich mit Health Connect sowie lokaler Import der Xiaomi-CSV (Schlaf, HRV, Ruhepuls) mit Vorschau vor dem Speichern.',
    plannedDetails: [
      'Health Connect Status & manueller Vordergrund-Sync',
      'Xiaomi-CSV Streaming-Import mit Vorschau & Duplikatschutz',
      'Schreibt über Service-Schicht mit Quellen-Vorrang in Bereich B',
    ],
  },
  {
    id: 'einstellungen',
    label: 'Einstellungen',
    shortLabel: 'Setup',
    areaLabel: 'Konfiguration · Felder, Export & Backup',
    isPrimaryBottomTab: false,
    plannedSummary:
      'Globale Feld-Schalter, RIR/RPE-Standard, Cardio-Typen, konfigurierbare Export-Spalten (CSV/XLSX) und lokales SQLite-Backup.',
    plannedDetails: [
      'Sichtbare Geräte-/Satz-Felder & RIR/RPE global steuern',
      'Export-Spaltenreihenfolge per Drag & Drop konfigurierbar',
      'Lokales SQLite-Backup exportieren & einspielen',
    ],
  },
];

export const PRIMARY_ROUTES = APP_ROUTES.filter((r) => r.isPrimaryBottomTab);
export const SECONDARY_ROUTES = APP_ROUTES.filter((r) => !r.isPrimaryBottomTab);

export function getRouteById(id: AppRouteId): AppRouteDefinition {
  return APP_ROUTES.find((r) => r.id === id) ?? APP_ROUTES[0];
}
