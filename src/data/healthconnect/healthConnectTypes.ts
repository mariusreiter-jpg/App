/**
 * Bereich C · Health Connect Typen, Berechtigungen & reine Aggregationslogik (SPEC 3.7).
 * Gespiegelt mit android/.../data/healthconnect/HealthConnectManager.kt.
 */

export type HealthConnectPermissionKey =
  | 'READ_STEPS'
  | 'READ_SLEEP'
  | 'READ_EXERCISE'
  | 'READ_NUTRITION'
  | 'READ_RESTING_HEART_RATE'
  | 'READ_HEART_RATE_VARIABILITY';

export interface HealthConnectPermissionMeta {
  key: HealthConnectPermissionKey;
  androidPermission: string;
  label: string;
  description: string;
  optional: boolean;
}

export const HEALTH_CONNECT_PERMISSIONS: ReadonlyArray<HealthConnectPermissionMeta> =
  [
    {
      key: 'READ_STEPS',
      androidPermission: 'android.permission.health.READ_STEPS',
      label: 'Schritte',
      description: 'Tagessumme (StepsRecord · Mi Fitness, Garmin, Samsung Health u. a.)',
      optional: false,
    },
    {
      key: 'READ_SLEEP',
      androidPermission: 'android.permission.health.READ_SLEEP',
      label: 'Schlaf',
      description: 'Hauptschlaf, Bett- & Aufwachzeit (SleepSessionRecord)',
      optional: false,
    },
    {
      key: 'READ_EXERCISE',
      androidPermission: 'android.permission.health.READ_EXERCISE',
      label: 'Trainings (Cardio)',
      description: 'Einzelne Tracker-Trainings & Cardio-Summe (ExerciseSessionRecord)',
      optional: false,
    },
    {
      key: 'READ_NUTRITION',
      androidPermission: 'android.permission.health.READ_NUTRITION',
      label: 'Ernährung (gegessen)',
      description: 'Gegessene kcal, Protein, Carbs & Fett aus YAZIO, FDDB, Cronometer u. a.',
      optional: true,
    },
    {
      key: 'READ_RESTING_HEART_RATE',
      androidPermission: 'android.permission.health.READ_RESTING_HEART_RATE',
      label: 'Ruhepuls',
      description: 'Optional, falls Fitness-Tracker liefert (RestingHeartRateRecord)',
      optional: true,
    },
    {
      key: 'READ_HEART_RATE_VARIABILITY',
      androidPermission: 'android.permission.health.READ_HEART_RATE_VARIABILITY',
      label: 'HRV (RMSSD)',
      description: 'Optional über Tracker – sonst Xiaomi-CSV (HRV RMSSD)',
      optional: true,
    },
  ];

export type HealthConnectAvailability =
  | 'available'
  | 'unavailable'
  | 'update_required'
  | 'browser_no_play_services';

export type HealthConnectSyncStatusCode =
  | 'hc_missing'
  | 'hc_update_required'
  | 'permissions_missing'
  | 'ready';

export type HealthConnectExerciseTypeCode =
  | 'BIKING'
  | 'BIKING_STATIONARY'
  | 'ELLIPTICAL'
  | 'RUNNING'
  | 'RUNNING_TREADMILL'
  | 'WALKING'
  | 'ROWING_MACHINE'
  | 'STAIR_CLIMBING'
  | 'STAIR_CLIMBING_MACHINE'
  | 'HIKING'
  | 'SWIMMING_POOL'
  | 'HIIT'
  | 'STRENGTH_TRAINING'
  | 'WEIGHTLIFTING'
  | 'OTHER_WORKOUT';

export interface CardioExerciseTypeOption {
  code: HealthConnectExerciseTypeCode;
  label: string;
  defaultSelected: boolean;
  note?: string;
}

/**
 * Konfigurierbare Health-Connect-Trainingstypen für Cardio (SPEC 3.7).
 * Krafttraining-Sessions sind standardmäßig abgewählt und zählen nicht als Cardio.
 */
export const CARDIO_EXERCISE_TYPE_CATALOG: ReadonlyArray<CardioExerciseTypeOption> =
  [
    { code: 'BIKING', label: 'Radfahren (Outdoor)', defaultSelected: true },
    {
      code: 'BIKING_STATIONARY',
      label: 'Ergometer / Heimtrainer',
      defaultSelected: true,
    },
    { code: 'ELLIPTICAL', label: 'Crosstrainer', defaultSelected: true },
    { code: 'RUNNING', label: 'Laufen (Outdoor)', defaultSelected: true },
    {
      code: 'RUNNING_TREADMILL',
      label: 'Laufband',
      defaultSelected: true,
    },
    {
      code: 'WALKING',
      label: 'Gehen / Power-Walk',
      defaultSelected: true,
    },
    { code: 'ROWING_MACHINE', label: 'Rudergerät', defaultSelected: true },
    {
      code: 'STAIR_CLIMBING',
      label: 'Treppensteigen',
      defaultSelected: true,
    },
    {
      code: 'STAIR_CLIMBING_MACHINE',
      label: 'Stairmaster / Stepper',
      defaultSelected: true,
    },
    { code: 'HIKING', label: 'Wandern', defaultSelected: false },
    { code: 'SWIMMING_POOL', label: 'Schwimmen', defaultSelected: false },
    { code: 'HIIT', label: 'HIIT / Intervall', defaultSelected: false },
    {
      code: 'STRENGTH_TRAINING',
      label: 'Krafttraining (Band)',
      defaultSelected: false,
      note: 'Zählt standardmäßig nicht als Cardio',
    },
    {
      code: 'WEIGHTLIFTING',
      label: 'Gewichtheben (Band)',
      defaultSelected: false,
      note: 'Zählt standardmäßig nicht als Cardio',
    },
  ];

export const DEFAULT_CARDIO_EXERCISE_TYPES: ReadonlyArray<HealthConnectExerciseTypeCode> =
  [
    'BIKING',
    'BIKING_STATIONARY',
    'ELLIPTICAL',
    'RUNNING',
    'RUNNING_TREADMILL',
    'WALKING',
    'ROWING_MACHINE',
    'STAIR_CLIMBING',
    'STAIR_CLIMBING_MACHINE',
  ];

const EXERCISE_LABEL_MAP = new Map<string, string>(
  CARDIO_EXERCISE_TYPE_CATALOG.map((item) => [item.code, item.label])
);

export function getExerciseTypeLabelDe(code: string): string {
  return EXERCISE_LABEL_MAP.get(code) ?? code;
}

/**
 * Einzelne aus Health Connect gelesene Trainings-Session (SPEC 3.7),
 * die zusätzlich zur Cardio-Summe in der Tagesansicht angezeigt wird.
 */
export interface HcExerciseSessionItem {
  id: string;
  exerciseType: HealthConnectExerciseTypeCode | string;
  label: string;
  title?: string | null;
  startTime: string; // HH:MM lokal
  endTime: string; // HH:MM lokal
  durationMinutes: number;
  countedAsCardio: boolean;
  sourceApp?: string | null;
}

/** Roh-Datensätze wie sie von androidx.health.connect:connect-client gelesen werden. */
export interface RawHcStepsRecord {
  startTimeIso: string; // ISO-8601 mit Offset oder Z
  endTimeIso: string;
  count: number;
}

export interface RawHcSleepStage {
  startTimeIso: string;
  endTimeIso: string;
  stage: 'awake' | 'sleeping' | 'light' | 'deep' | 'rem' | 'out_of_bed' | 'unknown';
}

export interface RawHcSleepSession {
  id?: string;
  startTimeIso: string;
  endTimeIso: string;
  stages?: RawHcSleepStage[];
}

export interface RawHcExerciseSession {
  id: string;
  exerciseType: HealthConnectExerciseTypeCode | string;
  title?: string | null;
  startTimeIso: string;
  endTimeIso: string;
  sourceApp?: string | null;
}

export interface RawHcRestingHrRecord {
  timeIso: string;
  beatsPerMinute: number;
}

export interface RawHcHrvRecord {
  timeIso: string;
  heartRateVariabilityMillis: number;
}

export interface RawHcNutritionRecord {
  startTimeIso: string;
  endTimeIso: string;
  energyKcal?: number | null;
  proteinG?: number | null;
  carbsG?: number | null;
  fatG?: number | null;
}

export interface RawHealthConnectPayload {
  syncedAtIso?: string;
  timeZone?: string; // Default: Europe/Berlin
  steps: RawHcStepsRecord[];
  sleepSessions: RawHcSleepSession[];
  exerciseSessions: RawHcExerciseSession[];
  nutritionRecords?: RawHcNutritionRecord[];
  restingHeartRates?: RawHcRestingHrRecord[];
  hrvRecords?: RawHcHrvRecord[];
}

export interface AggregatedHcDay {
  logDate: string; // YYYY-MM-DD lokal
  steps: number | null;
  cardioMinutes: number | null;
  exerciseSessions: HcExerciseSessionItem[];
  sleepDurationMinutes: number | null;
  bedtime: string | null; // HH:MM
  waketime: string | null; // HH:MM
  caloriesKcal: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  restingHrBpm: number | null;
  hrvMs: number | null;
}

export interface AggregatedHcResult {
  days: AggregatedHcDay[];
  recordsTotal: number;
  recordsRejected: number;
  sleepNapsIgnored: number;
}

const DEFAULT_TIMEZONE = 'Europe/Berlin';
const HRV_MIN_PLAUSIBLE_MS = 5;
const HRV_MAX_PLAUSIBLE_MS = 250;

function formatDateAndTimeInZone(
  isoString: string,
  timeZone: string
): { dateIso: string; hhMm: string; ms: number } | null {
  const date = new Date(isoString);
  const ms = date.getTime();
  if (!Number.isFinite(ms)) return null;

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? '00';
  const year = get('year');
  const month = get('month');
  const day = get('day');
  const hour = get('hour') === '24' ? '00' : get('hour');
  const minute = get('minute');

  return {
    dateIso: `${year}-${month}-${day}`,
    hhMm: `${hour}:${minute}`,
    ms,
  };
}

function computeSleepDurationMinutes(session: RawHcSleepSession): number {
  const startMs = new Date(session.startTimeIso).getTime();
  const endMs = new Date(session.endTimeIso).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return 0;
  }

  // Wenn detaillierte Schlafphasen vorhanden sind, nur echte Schlafphasen summieren
  if (session.stages && session.stages.length > 0) {
    let sleepMs = 0;
    for (const stage of session.stages) {
      if (
        stage.stage === 'sleeping' ||
        stage.stage === 'light' ||
        stage.stage === 'deep' ||
        stage.stage === 'rem'
      ) {
        const s = new Date(stage.startTimeIso).getTime();
        const e = new Date(stage.endTimeIso).getTime();
        if (Number.isFinite(s) && Number.isFinite(e) && e > s) {
          sleepMs += e - s;
        }
      }
    }
    if (sleepMs > 0) {
      return Math.round(sleepMs / 60_000);
    }
  }

  return Math.round((endMs - startMs) / 60_000);
}

/**
 * Reine, deterministische Aggregationslogik für Health Connect nach SPEC 3.7:
 * - Schritte: Tagessumme im lokalen Datum (Europe/Berlin).
 * - Schlaf: Hauptschlaf = längste Session pro Aufwach-Datum (endTime lokal).
 * - Cardio: Summe der Dauer aller Sessions mit angehaktem Cardio-Typ;
 *   alle einzelnen Sessions werden pro Tag zur Anzeige mitgeführt.
 * - Ruhepuls (optional): Tagesdurchschnitt (ganzzahlig gerundet).
 * - HRV RMSSD (optional): Tagesdurchschnitt, Plausibilitätsfilter 5..250 ms.
 */
export function aggregateHealthConnectRecords(
  payload: RawHealthConnectPayload,
  enabledCardioTypes: ReadonlySet<string>
): AggregatedHcResult {
  const tz = payload.timeZone || DEFAULT_TIMEZONE;

  const stepsByDate = new Map<string, number>();
  const mainSleepByDate = new Map<
    string,
    { durationMinutes: number; bedtime: string; waketime: string }
  >();
  const sessionsByDate = new Map<string, HcExerciseSessionItem[]>();
  const nutritionByDate = new Map<
    string,
    {
      kcal: number;
      hasKcal: boolean;
      protein: number;
      hasProtein: boolean;
      carbs: number;
      hasCarbs: boolean;
      fat: number;
      hasFat: boolean;
    }
  >();
  const rhrSamplesByDate = new Map<string, number[]>();
  const hrvSamplesByDate = new Map<string, number[]>();

  let recordsTotal = 0;
  let recordsRejected = 0;
  let sleepNapsIgnored = 0;

  // 1. Schritte: Tagessumme (lokales Datum von startTime)
  for (const rec of payload.steps) {
    recordsTotal += 1;
    const start = formatDateAndTimeInZone(rec.startTimeIso, tz);
    if (!start || !Number.isFinite(rec.count) || rec.count < 0) {
      recordsRejected += 1;
      continue;
    }
    const prev = stepsByDate.get(start.dateIso) ?? 0;
    stepsByDate.set(start.dateIso, prev + Math.round(rec.count));
  }

  // 2. Schlaf: Hauptschlaf = längste Session pro Aufwach-Datum (endTime)
  for (const session of payload.sleepSessions) {
    recordsTotal += 1;
    const start = formatDateAndTimeInZone(session.startTimeIso, tz);
    const end = formatDateAndTimeInZone(session.endTimeIso, tz);
    const durationMinutes = computeSleepDurationMinutes(session);
    if (!start || !end || durationMinutes <= 0) {
      recordsRejected += 1;
      continue;
    }
    const wakeDate = end.dateIso;
    const existing = mainSleepByDate.get(wakeDate);
    if (!existing) {
      mainSleepByDate.set(wakeDate, {
        durationMinutes,
        bedtime: start.hhMm,
        waketime: end.hhMm,
      });
    } else if (durationMinutes > existing.durationMinutes) {
      sleepNapsIgnored += 1;
      mainSleepByDate.set(wakeDate, {
        durationMinutes,
        bedtime: start.hhMm,
        waketime: end.hhMm,
      });
    } else {
      sleepNapsIgnored += 1;
    }
  }

  // 3. Trainings (ExerciseSessionRecord): alle Sessions sichtbar + Cardio-Summe nach Einstellung
  for (const ex of payload.exerciseSessions) {
    recordsTotal += 1;
    const start = formatDateAndTimeInZone(ex.startTimeIso, tz);
    const end = formatDateAndTimeInZone(ex.endTimeIso, tz);
    if (!start || !end || end.ms <= start.ms) {
      recordsRejected += 1;
      continue;
    }
    const durationMinutes = Math.max(1, Math.round((end.ms - start.ms) / 60_000));
    const countedAsCardio = enabledCardioTypes.has(ex.exerciseType);
    const item: HcExerciseSessionItem = {
      id: ex.id,
      exerciseType: ex.exerciseType,
      label: getExerciseTypeLabelDe(ex.exerciseType),
      title: ex.title ?? null,
      startTime: start.hhMm,
      endTime: end.hhMm,
      durationMinutes,
      countedAsCardio,
      sourceApp: ex.sourceApp ?? null,
    };
    const list = sessionsByDate.get(start.dateIso) ?? [];
    list.push(item);
    sessionsByDate.set(start.dateIso, list);
  }

  // 4. Optional: Ruhepuls
  for (const rhr of payload.restingHeartRates ?? []) {
    recordsTotal += 1;
    const dt = formatDateAndTimeInZone(rhr.timeIso, tz);
    if (
      !dt ||
      !Number.isFinite(rhr.beatsPerMinute) ||
      rhr.beatsPerMinute < 25 ||
      rhr.beatsPerMinute > 220
    ) {
      recordsRejected += 1;
      continue;
    }
    const list = rhrSamplesByDate.get(dt.dateIso) ?? [];
    list.push(rhr.beatsPerMinute);
    rhrSamplesByDate.set(dt.dateIso, list);
  }

  // 5. Optional: HRV RMSSD (Plausibilitätsfilter 5..250 ms)
  for (const hrv of payload.hrvRecords ?? []) {
    recordsTotal += 1;
    const dt = formatDateAndTimeInZone(hrv.timeIso, tz);
    if (
      !dt ||
      !Number.isFinite(hrv.heartRateVariabilityMillis) ||
      hrv.heartRateVariabilityMillis < HRV_MIN_PLAUSIBLE_MS ||
      hrv.heartRateVariabilityMillis > HRV_MAX_PLAUSIBLE_MS
    ) {
      recordsRejected += 1;
      continue;
    }
    const list = hrvSamplesByDate.get(dt.dateIso) ?? [];
    list.push(hrv.heartRateVariabilityMillis);
    hrvSamplesByDate.set(dt.dateIso, list);
  }

  // 6. Optional: Ernährung (gegessene Kalorien & Makros summiert pro lokalem Tag)
  for (const nut of payload.nutritionRecords ?? []) {
    recordsTotal += 1;
    const start = formatDateAndTimeInZone(nut.startTimeIso, tz);
    if (!start) {
      recordsRejected += 1;
      continue;
    }
    const kcal =
      nut.energyKcal !== undefined &&
      nut.energyKcal !== null &&
      Number.isFinite(nut.energyKcal) &&
      nut.energyKcal >= 0
        ? nut.energyKcal
        : null;
    const protein =
      nut.proteinG !== undefined &&
      nut.proteinG !== null &&
      Number.isFinite(nut.proteinG) &&
      nut.proteinG >= 0
        ? nut.proteinG
        : null;
    const carbs =
      nut.carbsG !== undefined &&
      nut.carbsG !== null &&
      Number.isFinite(nut.carbsG) &&
      nut.carbsG >= 0
        ? nut.carbsG
        : null;
    const fat =
      nut.fatG !== undefined &&
      nut.fatG !== null &&
      Number.isFinite(nut.fatG) &&
      nut.fatG >= 0
        ? nut.fatG
        : null;

    if (kcal === null && protein === null && carbs === null && fat === null) {
      recordsRejected += 1;
      continue;
    }

    const acc = nutritionByDate.get(start.dateIso) ?? {
      kcal: 0,
      hasKcal: false,
      protein: 0,
      hasProtein: false,
      carbs: 0,
      hasCarbs: false,
      fat: 0,
      hasFat: false,
    };
    if (kcal !== null) {
      acc.kcal += kcal;
      acc.hasKcal = true;
    }
    if (protein !== null) {
      acc.protein += protein;
      acc.hasProtein = true;
    }
    if (carbs !== null) {
      acc.carbs += carbs;
      acc.hasCarbs = true;
    }
    if (fat !== null) {
      acc.fat += fat;
      acc.hasFat = true;
    }
    nutritionByDate.set(start.dateIso, acc);
  }

  // Alle gefundenen Tage zusammenführen
  const allDates = new Set<string>([
    ...stepsByDate.keys(),
    ...mainSleepByDate.keys(),
    ...sessionsByDate.keys(),
    ...nutritionByDate.keys(),
    ...rhrSamplesByDate.keys(),
    ...hrvSamplesByDate.keys(),
  ]);

  const sortedDates = Array.from(allDates).sort();
  const days: AggregatedHcDay[] = sortedDates.map((logDate) => {
    const sleep = mainSleepByDate.get(logDate);
    const sessions = (sessionsByDate.get(logDate) ?? []).sort((a, b) =>
      a.startTime.localeCompare(b.startTime)
    );
    const cardioSessions = sessions.filter((s) => s.countedAsCardio);
    const cardioMinutes =
      cardioSessions.length > 0
        ? cardioSessions.reduce((sum, s) => sum + s.durationMinutes, 0)
        : null;

    const nut = nutritionByDate.get(logDate);

    const rhrList = rhrSamplesByDate.get(logDate);
    const restingHrBpm =
      rhrList && rhrList.length > 0
        ? Math.round(rhrList.reduce((sum, v) => sum + v, 0) / rhrList.length)
        : null;

    const hrvList = hrvSamplesByDate.get(logDate);
    const hrvMs =
      hrvList && hrvList.length > 0
        ? Number(
            (
              hrvList.reduce((sum, v) => sum + v, 0) / hrvList.length
            ).toFixed(1)
          )
        : null;

    return {
      logDate,
      steps: stepsByDate.get(logDate) ?? null,
      cardioMinutes,
      exerciseSessions: sessions,
      sleepDurationMinutes: sleep?.durationMinutes ?? null,
      bedtime: sleep?.bedtime ?? null,
      waketime: sleep?.waketime ?? null,
      caloriesKcal: nut?.hasKcal ? Math.round(nut.kcal) : null,
      proteinG: nut?.hasProtein ? Number(nut.protein.toFixed(1)) : null,
      carbsG: nut?.hasCarbs ? Number(nut.carbs.toFixed(1)) : null,
      fatG: nut?.hasFat ? Number(nut.fat.toFixed(1)) : null,
      restingHrBpm,
      hrvMs,
    };
  });

  return {
    days,
    recordsTotal,
    recordsRejected,
    sleepNapsIgnored,
  };
}

export function parseCardioExerciseTypesJson(
  raw: string | null | undefined
): HealthConnectExerciseTypeCode[] {
  if (!raw || !raw.trim()) {
    return [...DEFAULT_CARDIO_EXERCISE_TYPES];
  }
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [...DEFAULT_CARDIO_EXERCISE_TYPES];
    }
    const validCodes = new Set<string>(
      CARDIO_EXERCISE_TYPE_CATALOG.map((c) => c.code)
    );
    return parsed.filter(
      (item): item is HealthConnectExerciseTypeCode =>
        typeof item === 'string' && validCodes.has(item)
    );
  } catch {
    return [...DEFAULT_CARDIO_EXERCISE_TYPES];
  }
}

export function recomputeCardioMinutesForSessions(
  sessions: ReadonlyArray<HcExerciseSessionItem>,
  enabledCardioTypes: ReadonlySet<string>
): { updatedSessions: HcExerciseSessionItem[]; cardioMinutes: number | null } {
  const updatedSessions = sessions.map((s) => ({
    ...s,
    countedAsCardio: enabledCardioTypes.has(s.exerciseType),
  }));
  const counted = updatedSessions.filter((s) => s.countedAsCardio);
  const cardioMinutes =
    counted.length > 0
      ? counted.reduce((sum, s) => sum + s.durationMinutes, 0)
      : null;
  return { updatedSessions, cardioMinutes };
}
