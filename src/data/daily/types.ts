import type { DataSourceType } from '../../ui/components/SourceIcon';
import type { HcExerciseSessionItem } from '../healthconnect/healthConnectTypes';

export type SorenessValue = 'Ja' | 'Nein';

export type GlucoseUnit = 'mmol/L' | 'mg/dL';

/**
 * Alle Felder in daily_logs, für die eine Datenquelle (SPEC 3.9) gemerkt wird.
 */
export type DailyTrackedFieldKey =
  | 'bodyweight_kg'
  | 'weigh_in_time'
  | 'calories_kcal'
  | 'protein_g'
  | 'carbs_g'
  | 'fat_g'
  | 'hunger_score'
  | 'cravings_text'
  | 'off_plan_meals_text'
  | 'digestion_issues_text'
  | 'steps'
  | 'cardio_minutes'
  | 'sleep_duration_minutes'
  | 'sleep_quality_score'
  | 'bedtime'
  | 'waketime'
  | 'energy_score'
  | 'mood_score'
  | 'stress_score'
  | 'recovery_score'
  | 'soreness'
  | 'resting_hr_bpm'
  | 'hrv_ms'
  | 'bp_systolic'
  | 'bp_diastolic'
  | 'blood_glucose';

/**
 * Felder, die grundsätzlich automatisch (Health Connect / Xiaomi-CSV) befüllt werden können
 * und deshalb „Zurück auf automatisch“ unterstützen (SPEC 3.7 & 3.9).
 */
export const AUTO_CAPABLE_DAILY_FIELDS: ReadonlySet<DailyTrackedFieldKey> =
  new Set<DailyTrackedFieldKey>([
    'bodyweight_kg',
    'weigh_in_time',
    'calories_kcal',
    'protein_g',
    'carbs_g',
    'fat_g',
    'steps',
    'cardio_minutes',
    'sleep_duration_minutes',
    'bedtime',
    'waketime',
    'resting_hr_bpm',
    'hrv_ms',
  ]);

export type AutoCapableDailyFieldKey =
  | 'bodyweight_kg'
  | 'weigh_in_time'
  | 'calories_kcal'
  | 'protein_g'
  | 'carbs_g'
  | 'fat_g'
  | 'steps'
  | 'cardio_minutes'
  | 'sleep_duration_minutes'
  | 'bedtime'
  | 'waketime'
  | 'resting_hr_bpm'
  | 'hrv_ms';

export interface AutoFieldCacheEntry {
  source: Exclude<DataSourceType, 'manual'>;
  value: number | string;
  updatedAt: string;
}

export type FieldSourcesMap = Partial<Record<DailyTrackedFieldKey, DataSourceType>>;

export type AutoFieldCacheMap = Partial<
  Record<AutoCapableDailyFieldKey, AutoFieldCacheEntry>
>;

/**
 * Verknüpfte Workouts eines Tages (einzige Brücke A <-> B über workouts.daily_log_id).
 */
export interface LinkedDayWorkoutSummary {
  id: number;
  title: string;
  strengthPerformanceRating: number | null;
  workoutNotes: string | null;
  finishedAt: string | null;
}

export interface DailyLogRecord {
  id: number | null;
  logDate: string; // YYYY-MM-DD
  bodyweightKg: number | null;
  weighInTime: string | null; // HH:MM
  /** Gegessene Kalorien am Tag (kcal) – explizit NUR tatsächlich gegessen, nie Bedarf */
  caloriesKcal: number | null;
  /** Gegessenes Eiweiß am Tag (g) */
  proteinG: number | null;
  /** Gegessene Kohlenhydrate am Tag (g) */
  carbsG: number | null;
  /** Gegessenes Fett am Tag (g) */
  fatG: number | null;
  hungerScore: number | null;
  cravingsText: string | null;
  offPlanMealsText: string | null;
  digestionIssuesText: string | null;
  steps: number | null;
  cardioMinutes: number | null;
  sleepDurationMinutes: number | null;
  sleepQualityScore: number | null;
  bedtime: string | null; // HH:MM
  waketime: string | null; // HH:MM
  energyScore: number | null;
  moodScore: number | null;
  stressScore: number | null;
  recoveryScore: number | null;
  soreness: SorenessValue | null;
  restingHrBpm: number | null;
  hrvMs: number | null;
  bpSystolic: number | null;
  bpDiastolic: number | null;
  bloodGlucose: number | null;
  fieldSources: FieldSourcesMap;
  autoCache: AutoFieldCacheMap;
  hcExerciseSessions: HcExerciseSessionItem[];
  hcLastSyncedAt: string | null;
  workouts: LinkedDayWorkoutSummary[];
}

export interface ParsedFieldSourcesPayload {
  sources: FieldSourcesMap;
  autoCache: AutoFieldCacheMap;
  hcExerciseSessions: HcExerciseSessionItem[];
}

const VALID_SOURCES = new Set<string>([
  'manual',
  'health_connect',
  'xiaomi_csv',
  'garmin_export',
]);

export function parseFieldSourcesJson(
  raw: string | null | undefined
): ParsedFieldSourcesPayload {
  if (!raw || !raw.trim()) {
    return { sources: {}, autoCache: {}, hcExerciseSessions: [] };
  }
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      return { sources: {}, autoCache: {}, hcExerciseSessions: [] };
    }
    const sources: FieldSourcesMap = {};
    const autoCache: AutoFieldCacheMap = {};
    const hcExerciseSessions: HcExerciseSessionItem[] = [];

    for (const [key, value] of Object.entries(parsed)) {
      if (key === '_auto' && value && typeof value === 'object') {
        for (const [autoKey, entry] of Object.entries(
          value as Record<string, unknown>
        )) {
          if (
            AUTO_CAPABLE_DAILY_FIELDS.has(autoKey as DailyTrackedFieldKey) &&
            entry &&
            typeof entry === 'object'
          ) {
            const e = entry as Record<string, unknown>;
            if (
              (e.source === 'health_connect' ||
                e.source === 'xiaomi_csv' ||
                e.source === 'garmin_export') &&
              (typeof e.value === 'number' || typeof e.value === 'string')
            ) {
              autoCache[autoKey as AutoCapableDailyFieldKey] = {
                source: e.source,
                value: e.value,
                updatedAt:
                  typeof e.updatedAt === 'string' ? e.updatedAt : '',
              };
            }
          }
        }
      } else if (key === '_hc_sessions' && Array.isArray(value)) {
        for (const item of value) {
          if (!item || typeof item !== 'object') continue;
          const s = item as Record<string, unknown>;
          if (
            typeof s.id === 'string' &&
            typeof s.exerciseType === 'string' &&
            typeof s.startTime === 'string' &&
            typeof s.endTime === 'string' &&
            typeof s.durationMinutes === 'number'
          ) {
            hcExerciseSessions.push({
              id: s.id,
              exerciseType: s.exerciseType,
              label:
                typeof s.label === 'string' ? s.label : String(s.exerciseType),
              title: typeof s.title === 'string' ? s.title : null,
              startTime: s.startTime,
              endTime: s.endTime,
              durationMinutes: s.durationMinutes,
              countedAsCardio: Boolean(s.countedAsCardio),
              sourceApp: typeof s.sourceApp === 'string' ? s.sourceApp : null,
            });
          }
        }
      } else if (typeof value === 'string' && VALID_SOURCES.has(value)) {
        sources[key as DailyTrackedFieldKey] = value as DataSourceType;
      }
    }

    return { sources, autoCache, hcExerciseSessions };
  } catch {
    return { sources: {}, autoCache: {}, hcExerciseSessions: [] };
  }
}

export function serializeFieldSourcesJson(
  sources: FieldSourcesMap,
  autoCache: AutoFieldCacheMap,
  hcExerciseSessions: ReadonlyArray<HcExerciseSessionItem> = []
): string | null {
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(sources)) {
    if (val && VALID_SOURCES.has(val)) {
      out[key] = val;
    }
  }
  const hasAutoCache = Object.keys(autoCache).length > 0;
  if (hasAutoCache) {
    out._auto = autoCache;
  }
  if (hcExerciseSessions.length > 0) {
    out._hc_sessions = hcExerciseSessions;
  }
  if (Object.keys(out).length === 0) {
    return null;
  }
  return JSON.stringify(out);
}

/**
 * Quellen-Vorrang:
 * - Manuelle Werte werden NIE von Sync oder Import überschrieben.
 * - Direkte Datei-Exporte (Xiaomi-CSV & Garmin-Export) haben Vorrang vor Health Connect.
 * - Ein Garmin-Export überschreibt keine vorhandenen Xiaomi-CSV-Werte.
 */
export function canAutomaticSourceOverwrite(
  currentSource: DataSourceType | undefined,
  incomingSource: Exclude<DataSourceType, 'manual'>
): boolean {
  if (currentSource === 'manual') {
    return false;
  }
  if (
    (currentSource === 'xiaomi_csv' || currentSource === 'garmin_export') &&
    incomingSource === 'health_connect'
  ) {
    return false;
  }
  if (currentSource === 'xiaomi_csv' && incomingSource === 'garmin_export') {
    return false;
  }
  return true;
}

export function createEmptyDailyLog(logDate: string): DailyLogRecord {
  return {
    id: null,
    logDate,
    bodyweightKg: null,
    weighInTime: null,
    caloriesKcal: null,
    proteinG: null,
    carbsG: null,
    fatG: null,
    hungerScore: null,
    cravingsText: null,
    offPlanMealsText: null,
    digestionIssuesText: null,
    steps: null,
    cardioMinutes: null,
    sleepDurationMinutes: null,
    sleepQualityScore: null,
    bedtime: null,
    waketime: null,
    energyScore: null,
    moodScore: null,
    stressScore: null,
    recoveryScore: null,
    soreness: null,
    restingHrBpm: null,
    hrvMs: null,
    bpSystolic: null,
    bpDiastolic: null,
    bloodGlucose: null,
    fieldSources: {},
    autoCache: {},
    hcExerciseSessions: [],
    hcLastSyncedAt: null,
    workouts: [],
  };
}

/**
 * Aggregiert mehrere Workouts desselben Tages gemäß SPEC 3.10:
 * Titel mit „ + “ verbinden, Bewertung als Durchschnitt, Notizen mit „ | “.
 */
export function aggregateDayWorkouts(
  workouts: ReadonlyArray<LinkedDayWorkoutSummary>
): {
  titlesJoined: string | null;
  avgRating: number | null;
  notesJoined: string | null;
  hasWorkout: boolean;
} {
  if (workouts.length === 0) {
    return {
      titlesJoined: null,
      avgRating: null,
      notesJoined: null,
      hasWorkout: false,
    };
  }
  const titles = workouts.map((w) => w.title.trim()).filter(Boolean);
  const ratings = workouts
    .map((w) => w.strengthPerformanceRating)
    .filter((r): r is number => r !== null && Number.isFinite(r));
  const notes = workouts
    .map((w) => w.workoutNotes?.trim() ?? '')
    .filter(Boolean);

  return {
    titlesJoined: titles.length > 0 ? titles.join(' + ') : null,
    avgRating:
      ratings.length > 0
        ? ratings.reduce((sum, r) => sum + r, 0) / ratings.length
        : null,
    notesJoined: notes.length > 0 ? notes.join(' | ') : null,
    hasWorkout: true,
  };
}
