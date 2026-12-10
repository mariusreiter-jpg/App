import type { DataSourceType } from '../components/SourceIcon';
import type { LoggedSetItem } from '../components/SetRow';

/**
 * Beispieldaten für die freigegebenen Mockup-Screens „Heute“ und „Workout aktiv“
 * (noch keine Datenbank – erst nach kompletter Mockup-Freigabe).
 * Korrigierter Beispielplan laut Nutzer: PULL A, PUSH A, LEGS A, PULL B, PUSH B, LEGS B.
 */
export const SAMPLE_TRAINING_DAYS = [
  'PULL A',
  'PUSH A',
  'LEGS A',
  'PULL B',
  'PUSH B',
  'LEGS B',
] as const;

export interface SampleDailyMetric {
  id: string;
  label: string;
  value: string;
  sublabel: string;
  source: DataSourceType;
}

export const SAMPLE_TODAY_DATA = {
  dateFormatted: '10.12.2026',
  weekdayFormatted: 'Donnerstag',
  programWeek: 'Diät · Woche 30',
  bodyweightKg: 104.4,
  weighInTime: '06:38',
  bodyweightSource: 'manual' as DataSourceType,
  metrics: [
    {
      id: 'steps',
      label: 'Schritte',
      value: '15.964',
      sublabel: 'Tagessumme',
      source: 'health_connect',
    },
    {
      id: 'sleep',
      label: 'Schlaf',
      value: '08:16',
      sublabel: '22:17 – 06:36',
      source: 'health_connect',
    },
    {
      id: 'hrv',
      label: 'HRV',
      value: '54 ms',
      sublabel: 'Nacht-Ø · Med. 52',
      source: 'xiaomi_csv',
    },
    {
      id: 'rhr',
      label: 'Ruhepuls',
      value: '55 bpm',
      sublabel: 'Nachtmessung',
      source: 'xiaomi_csv',
    },
  ] satisfies SampleDailyMetric[],
  initialScores: {
    hunger: 2,
    sleepQuality: 4,
    energy: 4,
    mood: 4,
    stress: 2,
    recovery: 4,
  },
};

export interface PreviousSessionSample {
  dateDe: string;
  setsSummary: string;
}

export const SAMPLE_WORKOUT_EXERCISE = {
  blockLabel: 'Übung 2 von 6',
  exerciseName: 'Schräge Brustpresse',
  setupMeta: 'Maschine · Plate Loaded · Sitz 4 · v2',
  targetSummary: '2 Sätze · 8–10 Wdh. · Pause 2–3 min',
  cue: 'Oberarm zur Körpermitte führen · Kein Hohlkreuz · Brustbein aufrecht halten',
  defaultRestSeconds: 150,
  previousSessions: [
    {
      dateDe: '03.12.2026',
      setsSummary: '90,0 kg × 9 · 90,0 kg × 8 (RIR 1)',
    },
    {
      dateDe: '26.11.2026',
      setsSummary: '87,5 kg × 10 · 87,5 kg × 9 (RIR 1)',
    },
  ] satisfies PreviousSessionSample[],
  initialSets: [
    {
      id: 1,
      setOrder: 1,
      setTypeLabel: 'Arbeitssatz',
      targetReps: '8–10',
      loadKg: 92.5,
      reps: 9,
      rir: 1,
      completed: true,
    },
    {
      id: 2,
      setOrder: 2,
      setTypeLabel: 'Arbeitssatz',
      targetReps: '8–10',
      loadKg: 92.5,
      reps: 8,
      rir: 1,
      completed: false,
    },
  ] satisfies LoggedSetItem[],
};

export const WHEEL_WEIGHT_OPTIONS: number[] = Array.from(
  { length: 49 },
  (_, index) => Number((40 + index * 2.5).toFixed(1))
);

export const WHEEL_REP_OPTIONS: number[] = Array.from(
  { length: 20 },
  (_, index) => index + 1
);

export const WHEEL_RIR_OPTIONS: number[] = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4];
