import type { Database } from 'sql.js';
import {
  getLocalSqliteDb,
  persistLocalSqliteDb,
} from '../db/sqliteDatabase';
import {
  getLocalNowIso,
  getLocalTodayIso,
} from '../workout/workoutRepository';
import {
  AUTO_CAPABLE_DAILY_FIELDS,
  canAutomaticSourceOverwrite,
  createEmptyDailyLog,
  parseFieldSourcesJson,
  serializeFieldSourcesJson,
  type AutoCapableDailyFieldKey,
  type DailyLogRecord,
  type DailyTrackedFieldKey,
  type GlucoseUnit,
  type LinkedDayWorkoutSummary,
  type SorenessValue,
} from './types';
import {
  computeWeeklySummary,
  getProgramWeekWindow,
  shiftIsoDate,
  type ProgramWeekReport,
} from './weekAggregator';
import type { DataSourceType } from '../../ui/components/SourceIcon';
import type { HcExerciseSessionItem } from '../healthconnect/healthConnectTypes';

export interface DailyTrackerMeta {
  programName: string;
  programStartDate: string; // ISO YYYY-MM-DD (z. B. 2026-05-15 = Freitag)
  glucoseUnit: GlucoseUnit;
}

export type DailyManualPatch = Partial<{
  bodyweightKg: number | null;
  weighInTime: string | null;
  caloriesKcal: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  hungerScore: number | null;
  cravingsText: string | null;
  offPlanMealsText: string | null;
  digestionIssuesText: string | null;
  steps: number | null;
  cardioMinutes: number | null;
  sleepDurationMinutes: number | null;
  sleepQualityScore: number | null;
  bedtime: string | null;
  waketime: string | null;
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
}>;

export type AutomaticDailyFieldsPatch = Partial<
  Record<AutoCapableDailyFieldKey, number | string | null>
>;

const PATCH_KEY_TO_COLUMN: Record<keyof DailyManualPatch, DailyTrackedFieldKey> = {
  bodyweightKg: 'bodyweight_kg',
  weighInTime: 'weigh_in_time',
  caloriesKcal: 'calories_kcal',
  proteinG: 'protein_g',
  carbsG: 'carbs_g',
  fatG: 'fat_g',
  hungerScore: 'hunger_score',
  cravingsText: 'cravings_text',
  offPlanMealsText: 'off_plan_meals_text',
  digestionIssuesText: 'digestion_issues_text',
  steps: 'steps',
  cardioMinutes: 'cardio_minutes',
  sleepDurationMinutes: 'sleep_duration_minutes',
  sleepQualityScore: 'sleep_quality_score',
  bedtime: 'bedtime',
  waketime: 'waketime',
  energyScore: 'energy_score',
  moodScore: 'mood_score',
  stressScore: 'stress_score',
  recoveryScore: 'recovery_score',
  soreness: 'soreness',
  restingHrBpm: 'resting_hr_bpm',
  hrvMs: 'hrv_ms',
  bpSystolic: 'bp_systolic',
  bpDiastolic: 'bp_diastolic',
  bloodGlucose: 'blood_glucose',
};

const SCORE_COLUMNS = new Set<DailyTrackedFieldKey>([
  'hunger_score',
  'sleep_quality_score',
  'energy_score',
  'mood_score',
  'stress_score',
  'recovery_score',
]);

export function getLocalCurrentClockHhMm(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function queryLinkedWorkoutsByDates(
  db: Database,
  dates: ReadonlyArray<string>
): Map<string, LinkedDayWorkoutSummary[]> {
  const result = new Map<string, LinkedDayWorkoutSummary[]>();
  if (dates.length === 0) return result;

  const placeholders = dates.map(() => '?').join(', ');
  const res = db.exec(
    `
    SELECT
      dl.log_date,
      w.id,
      w.title,
      w.strength_performance_rating,
      w.workout_notes,
      w.finished_at
    FROM workouts w
    JOIN daily_logs dl ON dl.id = w.daily_log_id
    WHERE dl.log_date IN (${placeholders})
    ORDER BY w.id ASC
  `,
    [...dates]
  );

  for (const row of res[0]?.values ?? []) {
    const logDate = String(row[0]);
    const list = result.get(logDate) ?? [];
    list.push({
      id: Number(row[1]),
      title: String(row[2]),
      strengthPerformanceRating:
        row[3] !== null && row[3] !== undefined ? Number(row[3]) : null,
      workoutNotes: row[4] ? String(row[4]) : null,
      finishedAt: row[5] ? String(row[5]) : null,
    });
    result.set(logDate, list);
  }

  return result;
}

function mapDailyLogRow(
  row: unknown[],
  workouts: LinkedDayWorkoutSummary[]
): DailyLogRecord {
  const parsedSources = parseFieldSourcesJson(
    row[24] !== null && row[24] !== undefined ? String(row[24]) : null
  );

  return {
    id: Number(row[0]),
    logDate: String(row[1]),
    bodyweightKg:
      row[2] !== null && row[2] !== undefined ? Number(row[2]) : null,
    weighInTime: row[3] ? String(row[3]) : null,
    caloriesKcal:
      row[26] !== null && row[26] !== undefined ? Number(row[26]) : null,
    proteinG:
      row[27] !== null && row[27] !== undefined ? Number(row[27]) : null,
    carbsG:
      row[28] !== null && row[28] !== undefined ? Number(row[28]) : null,
    fatG:
      row[29] !== null && row[29] !== undefined ? Number(row[29]) : null,
    hungerScore:
      row[4] !== null && row[4] !== undefined ? Number(row[4]) : null,
    cravingsText: row[5] ? String(row[5]) : null,
    offPlanMealsText: row[6] ? String(row[6]) : null,
    digestionIssuesText: row[7] ? String(row[7]) : null,
    steps: row[8] !== null && row[8] !== undefined ? Number(row[8]) : null,
    cardioMinutes:
      row[9] !== null && row[9] !== undefined ? Number(row[9]) : null,
    sleepDurationMinutes:
      row[10] !== null && row[10] !== undefined ? Number(row[10]) : null,
    sleepQualityScore:
      row[11] !== null && row[11] !== undefined ? Number(row[11]) : null,
    bedtime: row[12] ? String(row[12]) : null,
    waketime: row[13] ? String(row[13]) : null,
    energyScore:
      row[14] !== null && row[14] !== undefined ? Number(row[14]) : null,
    moodScore:
      row[15] !== null && row[15] !== undefined ? Number(row[15]) : null,
    stressScore:
      row[16] !== null && row[16] !== undefined ? Number(row[16]) : null,
    recoveryScore:
      row[17] !== null && row[17] !== undefined ? Number(row[17]) : null,
    soreness:
      row[18] === 'Ja' || row[18] === 'Nein'
        ? (row[18] as SorenessValue)
        : null,
    restingHrBpm:
      row[19] !== null && row[19] !== undefined ? Number(row[19]) : null,
    hrvMs: row[20] !== null && row[20] !== undefined ? Number(row[20]) : null,
    bpSystolic:
      row[21] !== null && row[21] !== undefined ? Number(row[21]) : null,
    bpDiastolic:
      row[22] !== null && row[22] !== undefined ? Number(row[22]) : null,
    bloodGlucose:
      row[23] !== null && row[23] !== undefined ? Number(row[23]) : null,
    fieldSources: parsedSources.sources,
    autoCache: parsedSources.autoCache,
    hcExerciseSessions: parsedSources.hcExerciseSessions,
    hcLastSyncedAt: row[25] ? String(row[25]) : null,
    workouts,
  };
}

const DAILY_LOG_SELECT_COLUMNS = `
  id, log_date, bodyweight_kg, weigh_in_time, hunger_score,
  cravings_text, off_plan_meals_text, digestion_issues_text,
  steps, cardio_minutes, sleep_duration_minutes, sleep_quality_score,
  bedtime, waketime, energy_score, mood_score, stress_score,
  recovery_score, soreness, resting_hr_bpm, hrv_ms,
  bp_systolic, bp_diastolic, blood_glucose,
  field_sources_json, hc_last_synced_at,
  calories_kcal, protein_g, carbs_g, fat_g
`;

export function readDailyLogSync(db: Database, logDate: string): DailyLogRecord {
  const workoutsByDate = queryLinkedWorkoutsByDates(db, [logDate]);
  const workouts = workoutsByDate.get(logDate) ?? [];

  const res = db.exec(
    `SELECT ${DAILY_LOG_SELECT_COLUMNS} FROM daily_logs WHERE log_date = ? LIMIT 1`,
    [logDate]
  );
  if (!res[0]?.values[0]) {
    const empty = createEmptyDailyLog(logDate);
    empty.workouts = workouts;
    return empty;
  }
  return mapDailyLogRow(res[0].values[0], workouts);
}

export async function getDailyTrackerMeta(): Promise<DailyTrackerMeta> {
  const db = await getLocalSqliteDb();

  let progRes = db.exec(
    'SELECT name, start_date FROM programs WHERE is_active = 1 ORDER BY id ASC LIMIT 1'
  );
  if (!progRes[0]?.values[0]) {
    progRes = db.exec(
      'SELECT name, start_date FROM programs ORDER BY id ASC LIMIT 1'
    );
  }
  const programName = progRes[0]?.values[0]?.[0]
    ? String(progRes[0].values[0][0])
    : 'Diät';
  const programStartDate = progRes[0]?.values[0]?.[1]
    ? String(progRes[0].values[0][1])
    : '2026-05-15';

  const settingsRes = db.exec(
    'SELECT glucose_unit FROM app_settings WHERE id = 1 LIMIT 1'
  );
  const rawUnit = settingsRes[0]?.values[0]?.[0];
  const glucoseUnit: GlucoseUnit = rawUnit === 'mg/dL' ? 'mg/dL' : 'mmol/L';

  return {
    programName,
    programStartDate,
    glucoseUnit,
  };
}

export async function getDailyLogForDate(
  logDate: string
): Promise<DailyLogRecord> {
  const db = await getLocalSqliteDb();
  return readDailyLogSync(db, logDate);
}

/**
 * Kern-Schreibfunktion für manuelle Eingaben (SPEC 3.7 & 3.9).
 * - Setzt `weigh_in_time` automatisch auf die aktuelle Uhrzeit, sobald `bodyweight_kg`
 *   erstmalig eingetragen wird (bleibt danach frei änderbar).
 * - Markiert jedes geänderte Feld als `manual` in `field_sources_json` (oder entfernt den
 *   Quelleneintrag, wenn ein Feld wieder vollständig geleert wird).
 */
export function saveManualDailyPatchSync(
  db: Database,
  logDate: string,
  patch: DailyManualPatch,
  nowClockHhMm: string = getLocalCurrentClockHhMm()
): DailyLogRecord {
  // Sicherstellen, dass die Tageszeile existiert
  const existing = readDailyLogSync(db, logDate);
  if (existing.id === null) {
    db.run('INSERT INTO daily_logs (log_date) VALUES (?)', [logDate]);
  }

  const nextSources = { ...existing.fieldSources };
  const nextAutoCache = { ...existing.autoCache };

  // Automatische Wiegezeit beim Eintragen des Gewichts (bleibt jederzeit änderbar)
  const effectivePatch: DailyManualPatch = { ...patch };
  if (
    effectivePatch.bodyweightKg !== undefined &&
    effectivePatch.bodyweightKg !== null &&
    effectivePatch.weighInTime === undefined &&
    !existing.weighInTime
  ) {
    effectivePatch.weighInTime = nowClockHhMm;
  }

  const setClauses: string[] = [];
  const params: Array<string | number | null> = [];

  for (const [patchKey, rawValue] of Object.entries(effectivePatch)) {
    if (rawValue === undefined) continue;
    const column = PATCH_KEY_TO_COLUMN[patchKey as keyof DailyManualPatch];
    if (!column) continue;

    let cleanValue: string | number | null = rawValue as string | number | null;
    if (typeof cleanValue === 'string') {
      const trimmed = cleanValue.trim();
      cleanValue = trimmed.length > 0 ? trimmed : null;
    }

    if (SCORE_COLUMNS.has(column) && cleanValue !== null) {
      const n = Number(cleanValue);
      if (!Number.isInteger(n) || n < 1 || n > 5) {
        throw new Error(`Ungültiger Score-Wert für ${column}: ${cleanValue}`);
      }
      cleanValue = n;
    }

    if (
      column === 'soreness' &&
      cleanValue !== null &&
      cleanValue !== 'Ja' &&
      cleanValue !== 'Nein'
    ) {
      throw new Error(`Ungültiger Muskelkater-Wert: ${cleanValue}`);
    }

    setClauses.push(`${column} = ?`);
    params.push(cleanValue);

    if (cleanValue === null) {
      delete nextSources[column];
    } else {
      nextSources[column] = 'manual';
    }
  }

  if (setClauses.length > 0) {
    const serializedSources = serializeFieldSourcesJson(
      nextSources,
      nextAutoCache,
      existing.hcExerciseSessions
    );
    setClauses.push('field_sources_json = ?');
    params.push(serializedSources);
    params.push(logDate);

    db.run(
      `UPDATE daily_logs SET ${setClauses.join(', ')} WHERE log_date = ?`,
      params
    );
  }

  return readDailyLogSync(db, logDate);
}

export async function saveManualDailyPatch(
  logDate: string,
  patch: DailyManualPatch
): Promise<DailyLogRecord> {
  const db = await getLocalSqliteDb();
  const updated = saveManualDailyPatchSync(db, logDate, patch);
  await persistLocalSqliteDb();
  return updated;
}

/**
 * Definierte Service-Schicht Bereich C -> Bereich B (SPEC 2, 3.8 #5, 3.9):
 * - Speichert eingehende automatische Werte (Health Connect / Xiaomi-CSV) im Auto-Cache.
 * - Überschreibt NIEMALS Felder mit Quelle `manual`.
 * - Xiaomi-CSV hat Vorrang vor Health Connect (exakte Rohdaten aus wöchentlichem Export).
 */
export function applyAutomaticFieldUpdatesSync(
  db: Database,
  logDate: string,
  incomingSource: Exclude<DataSourceType, 'manual'>,
  incomingValues: AutomaticDailyFieldsPatch,
  timestampIso: string = getLocalNowIso(),
  hcExerciseSessions?: ReadonlyArray<HcExerciseSessionItem>
): { record: DailyLogRecord; appliedFields: AutoCapableDailyFieldKey[]; skippedManualFields: AutoCapableDailyFieldKey[] } {
  const existing = readDailyLogSync(db, logDate);
  if (existing.id === null) {
    db.run('INSERT INTO daily_logs (log_date) VALUES (?)', [logDate]);
  }

  const nextSources = { ...existing.fieldSources };
  const nextAutoCache = { ...existing.autoCache };
  const nextHcSessions =
    hcExerciseSessions !== undefined
      ? [...hcExerciseSessions]
      : existing.hcExerciseSessions;
  const setClauses: string[] = [];
  const params: Array<string | number | null> = [];
  const appliedFields: AutoCapableDailyFieldKey[] = [];
  const skippedManualFields: AutoCapableDailyFieldKey[] = [];

  for (const [rawField, rawValue] of Object.entries(incomingValues)) {
    const field = rawField as AutoCapableDailyFieldKey;
    if (!AUTO_CAPABLE_DAILY_FIELDS.has(field)) continue;
    if (rawValue === undefined || rawValue === null) continue;

    // Auto-Cache aktualisieren (Xiaomi-CSV hat Vorrang vor Health Connect auch im Cache)
    const cached = nextAutoCache[field];
    if (
      !cached ||
      cached.source === incomingSource ||
      incomingSource === 'xiaomi_csv'
    ) {
      nextAutoCache[field] = {
        source: incomingSource,
        value: rawValue,
        updatedAt: timestampIso,
      };
    }

    const currentSource = nextSources[field];
    if (currentSource === 'manual') {
      skippedManualFields.push(field);
      continue;
    }
    if (!canAutomaticSourceOverwrite(currentSource, incomingSource)) {
      continue;
    }

    setClauses.push(`${field} = ?`);
    params.push(rawValue);
    nextSources[field] = incomingSource;
    appliedFields.push(field);
  }

  if (incomingSource === 'health_connect') {
    setClauses.push('hc_last_synced_at = ?');
    params.push(timestampIso);
  }

  setClauses.push('field_sources_json = ?');
  params.push(
    serializeFieldSourcesJson(nextSources, nextAutoCache, nextHcSessions)
  );
  params.push(logDate);

  db.run(
    `UPDATE daily_logs SET ${setClauses.join(', ')} WHERE log_date = ?`,
    params
  );

  return {
    record: readDailyLogSync(db, logDate),
    appliedFields,
    skippedManualFields,
  };
}

export async function applyAutomaticFieldUpdates(
  logDate: string,
  incomingSource: Exclude<DataSourceType, 'manual'>,
  incomingValues: AutomaticDailyFieldsPatch
): Promise<DailyLogRecord> {
  const db = await getLocalSqliteDb();
  const { record } = applyAutomaticFieldUpdatesSync(
    db,
    logDate,
    incomingSource,
    incomingValues
  );
  await persistLocalSqliteDb();
  return record;
}

/**
 * SPEC 3.9: „Zurück auf automatisch“ für ein manuell überschriebenes Feld.
 * - Falls ein automatischer Wert (Health Connect / Xiaomi-CSV) für diesen Tag im Cache vorliegt,
 *   wird dieser sofort samt seiner ursprünglichen Quelle wiederhergestellt.
 * - Andernfalls wird die manuelle Sperre aufgehoben (Feld = NULL, keine manual-Markierung),
 *   sodass der nächste Sync/Import das Feld automatisch befüllt.
 */
export function resetFieldToAutomaticSync(
  db: Database,
  logDate: string,
  field: AutoCapableDailyFieldKey
): DailyLogRecord {
  const existing = readDailyLogSync(db, logDate);
  if (existing.id === null) {
    return existing;
  }

  const nextSources = { ...existing.fieldSources };
  const nextAutoCache = { ...existing.autoCache };
  const cached = nextAutoCache[field];

  let restoredValue: string | number | null = null;
  if (cached) {
    restoredValue = cached.value;
    nextSources[field] = cached.source;
  } else {
    delete nextSources[field];
  }

  const serializedSources = serializeFieldSourcesJson(
    nextSources,
    nextAutoCache,
    existing.hcExerciseSessions
  );
  db.run(
    `UPDATE daily_logs SET ${field} = ?, field_sources_json = ? WHERE log_date = ?`,
    [restoredValue, serializedSources, logDate]
  );

  return readDailyLogSync(db, logDate);
}

export async function resetFieldToAutomatic(
  logDate: string,
  field: AutoCapableDailyFieldKey
): Promise<DailyLogRecord> {
  const db = await getLocalSqliteDb();
  const updated = resetFieldToAutomaticSync(db, logDate, field);
  await persistLocalSqliteDb();
  return updated;
}

/**
 * Lädt die komplette Programmwoche (Fr–Do ab Programmstart) inkl. aller 7 Tageszeilen
 * (mit verknüpften Workouts) und der Durchschnittszeile nach SPEC 3.10.
 */
export function readProgramWeekReportSync(
  db: Database,
  programStartDateIso: string,
  referenceDateIso: string
): ProgramWeekReport {
  const window = getProgramWeekWindow(programStartDateIso, referenceDateIso);
  const placeholders = window.dates.map(() => '?').join(', ');

  const logsRes = db.exec(
    `SELECT ${DAILY_LOG_SELECT_COLUMNS} FROM daily_logs WHERE log_date IN (${placeholders})`,
    window.dates
  );
  const workoutsByDate = queryLinkedWorkoutsByDates(db, window.dates);

  const rowMap = new Map<string, DailyLogRecord>();
  for (const row of logsRes[0]?.values ?? []) {
    const logDate = String(row[1]);
    rowMap.set(
      logDate,
      mapDailyLogRow(row, workoutsByDate.get(logDate) ?? [])
    );
  }

  const days = window.dates.map((isoDate) => {
    const existing = rowMap.get(isoDate);
    if (existing) return existing;
    const empty = createEmptyDailyLog(isoDate);
    empty.workouts = workoutsByDate.get(isoDate) ?? [];
    return empty;
  });

  const summary = computeWeeklySummary(days);
  return { window, days, summary };
}

export async function getProgramWeekReport(
  referenceDateIso: string = getLocalTodayIso(),
  programStartDateOverride?: string
): Promise<ProgramWeekReport> {
  const db = await getLocalSqliteDb();
  let startDate = programStartDateOverride;
  if (!startDate) {
    const meta = await getDailyTrackerMeta();
    startDate = meta.programStartDate;
  }
  return readProgramWeekReportSync(db, startDate, referenceDateIso);
}

export async function getLatestLoggedBodyweight(
  beforeOrOnDateIso: string
): Promise<number | null> {
  const db = await getLocalSqliteDb();
  const res = db.exec(
    `SELECT bodyweight_kg FROM daily_logs
     WHERE bodyweight_kg IS NOT NULL AND log_date <= ?
     ORDER BY log_date DESC LIMIT 1`,
    [beforeOrOnDateIso]
  );
  const val = res[0]?.values[0]?.[0];
  return val !== null && val !== undefined ? Number(val) : null;
}

export interface RollingWeightTrend {
  avg7dKg: number | null;
  daysLogged7d: number;
  prevAvg7dKg: number | null;
  deltaVsPrev7dKg: number | null;
}

/**
 * Berechnet den gleitenden 7-Tage-Körpergewichtsschnitt bis inkl. `referenceDateIso`
 * sowie die Veränderung gegenüber den 7 Tagen davor (glättet Wasserschwankungen).
 */
export async function getRollingWeightTrend(
  referenceDateIso: string
): Promise<RollingWeightTrend> {
  const db = await getLocalSqliteDb();
  const currStart = shiftIsoDate(referenceDateIso, -6);
  const prevStart = shiftIsoDate(referenceDateIso, -13);
  const prevEnd = shiftIsoDate(referenceDateIso, -7);

  const currRes = db.exec(
    `SELECT AVG(bodyweight_kg), COUNT(bodyweight_kg)
     FROM daily_logs
     WHERE bodyweight_kg IS NOT NULL
       AND log_date >= ? AND log_date <= ?`,
    [currStart, referenceDateIso]
  );
  const currAvgRaw = currRes[0]?.values[0]?.[0];
  const currCount = Number(currRes[0]?.values[0]?.[1] ?? 0);
  const avg7dKg =
    currCount > 0 && currAvgRaw !== null && currAvgRaw !== undefined
      ? Number(Number(currAvgRaw).toFixed(1))
      : null;

  const prevRes = db.exec(
    `SELECT AVG(bodyweight_kg), COUNT(bodyweight_kg)
     FROM daily_logs
     WHERE bodyweight_kg IS NOT NULL
       AND log_date >= ? AND log_date <= ?`,
    [prevStart, prevEnd]
  );
  const prevAvgRaw = prevRes[0]?.values[0]?.[0];
  const prevCount = Number(prevRes[0]?.values[0]?.[1] ?? 0);
  const prevAvg7dKg =
    prevCount > 0 && prevAvgRaw !== null && prevAvgRaw !== undefined
      ? Number(Number(prevAvgRaw).toFixed(1))
      : null;

  const deltaVsPrev7dKg =
    avg7dKg !== null && prevAvg7dKg !== null
      ? Number((avg7dKg - prevAvg7dKg).toFixed(1))
      : null;

  return {
    avg7dKg,
    daysLogged7d: currCount,
    prevAvg7dKg,
    deltaVsPrev7dKg,
  };
}

/**
 * Liefert das älteste gespeicherte Tageslog- oder Workout-Datum (für den 14-Tage-Backup-Hinweis).
 */
export async function getOldestUserDataDateIso(): Promise<string | null> {
  const db = await getLocalSqliteDb();
  const res = db.exec(
    `SELECT MIN(d) FROM (
      SELECT MIN(log_date) AS d FROM daily_logs
      UNION ALL
      SELECT MIN(workout_date) AS d FROM workouts
    ) WHERE d IS NOT NULL`
  );
  const val = res[0]?.values[0]?.[0];
  return val ? String(val) : null;
}
