import type { Database } from 'sql.js';
import {
  getLocalSqliteDb,
  persistLocalSqliteDb,
} from '../db/sqliteDatabase';
import {
  applyAutomaticFieldUpdatesSync,
  type AutomaticDailyFieldsPatch,
} from '../daily/dailyRepository';
import {
  parseFieldSourcesJson,
  serializeFieldSourcesJson,
  type AutoCapableDailyFieldKey,
} from '../daily/types';
import type { DataSourceType } from '../../ui/components/SourceIcon';
import {
  getLocalNowIso,
  getLocalTodayIso,
} from '../workout/workoutRepository';
import { shiftIsoDate } from '../daily/weekAggregator';
import {
  aggregateHealthConnectRecords,
  DEFAULT_CARDIO_EXERCISE_TYPES,
  HEALTH_CONNECT_PERMISSIONS,
  parseCardioExerciseTypesJson,
  recomputeCardioMinutesForSessions,
  type HealthConnectAvailability,
  type HealthConnectExerciseTypeCode,
  type HealthConnectPermissionKey,
  type HealthConnectSyncStatusCode,
  type RawHealthConnectPayload,
} from './healthConnectTypes';

export interface HealthConnectSyncResult {
  batchId: number;
  syncedAtIso: string;
  daysTouched: number;
  stepsDaysCount: number;
  sleepDaysCount: number;
  nutritionDaysCount: number;
  weightDaysCount: number;
  fieldsApplied: number;
  protectedManualFields: number;
  exerciseSessionsStored: number;
  recordsTotal: number;
  recordsRejected: number;
  sleepNapsIgnored: number;
  dateFrom: string | null;
  dateTo: string | null;
}

export interface HealthConnectStatusSnapshot {
  availability: HealthConnectAvailability;
  statusCode: HealthConnectSyncStatusCode;
  grantedPermissions: HealthConnectPermissionKey[];
  missingCorePermissions: HealthConnectPermissionKey[];
  missingOptionalPermissions: HealthConnectPermissionKey[];
  lastSyncedAtIso: string | null;
  lastSyncSummaryNote: string | null;
  isBrowserPreview: boolean;
}

export interface DetectedHealthConnectSource {
  packageName: string;
  label: string;
}

export interface DetectedHealthConnectSources {
  stepsSources: DetectedHealthConnectSource[];
  sleepSources: DetectedHealthConnectSource[];
}

export interface HcRawAppDayEntry {
  packageName: string;
  label: string;
  aggregatedSteps: number;
  rawStepsSum: number;
  rawRecordCount: number;
  firstStepTime: string | null;
  lastStepTime: string | null;
  zoneOffsets: string[];
  sleepMinutes: number;
  sleepRecordCount: number;
}

export interface HcRawNativeDaySummary {
  dateIso: string;
  allAppsSteps: number;
  apps: HcRawAppDayEntry[];
}

export interface HcRawDayInspection extends HcRawNativeDaySummary {
  storedSteps: number | null;
  storedStepsSource: DataSourceType | null;
  storedSleepMinutes: number | null;
  storedSleepSource: DataSourceType | null;
}

export interface HcRawInspectionResult {
  supported: boolean;
  days: HcRawDayInspection[];
}

export interface HealthConnectSourcePrefs {
  /** Leer/null = alle Apps; sonst Package-Name(n), z. B. "com.xiaomi.wearable,com.mi.health" */
  stepsSourcePackage: string | null;
  /** Leer/null = alle Apps; sonst Package-Name(n) für Schlaf */
  sleepSourcePackage: string | null;
}

const HC_SOURCE_PREFS_KEY = 'eisen_hc_source_prefs_v1';

export function getHealthConnectSourcePrefs(): HealthConnectSourcePrefs {
  try {
    const raw = localStorage.getItem(HC_SOURCE_PREFS_KEY);
    if (!raw) {
      return { stepsSourcePackage: null, sleepSourcePackage: null };
    }
    const parsed = JSON.parse(raw) as Partial<HealthConnectSourcePrefs>;
    return {
      stepsSourcePackage:
        typeof parsed.stepsSourcePackage === 'string' &&
        parsed.stepsSourcePackage.trim().length > 0
          ? parsed.stepsSourcePackage.trim()
          : null,
      sleepSourcePackage:
        typeof parsed.sleepSourcePackage === 'string' &&
        parsed.sleepSourcePackage.trim().length > 0
          ? parsed.sleepSourcePackage.trim()
          : null,
    };
  } catch {
    return { stepsSourcePackage: null, sleepSourcePackage: null };
  }
}

export function saveHealthConnectSourcePrefs(
  prefs: HealthConnectSourcePrefs
): HealthConnectSourcePrefs {
  const clean: HealthConnectSourcePrefs = {
    stepsSourcePackage: prefs.stepsSourcePackage?.trim() || null,
    sleepSourcePackage: prefs.sleepSourcePackage?.trim() || null,
  };
  try {
    localStorage.setItem(HC_SOURCE_PREFS_KEY, JSON.stringify(clean));
  } catch {
    // ignore storage errors
  }
  return clean;
}

interface AndroidHealthConnectBridge {
  getSdkStatus?: () => string;
  getGrantedPermissionsJson?: () => string;
  getDetectedSourcesJson?: () => string;
  inspectRawDaySummaryJson?: (daysBack: number) => string;
  requestPermissions?: () => void;
  syncNowJson?: () => string;
  syncNowWithOptionsJson?: (optionsJson: string) => string;
  openMiFitness?: () => boolean;
  openAppPackage?: (packageName: string) => boolean;
  openHealthConnectSettings?: () => boolean;
}

function getAndroidBridge(): AndroidHealthConnectBridge | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AndroidHealthConnect?: AndroidHealthConnectBridge;
  };
  return w.AndroidHealthConnect ?? null;
}

export function getDetectedHealthConnectSources(): DetectedHealthConnectSources {
  const bridge = getAndroidBridge();
  if (!bridge?.getDetectedSourcesJson) {
    return { stepsSources: [], sleepSources: [] };
  }
  try {
    const raw = bridge.getDetectedSourcesJson();
    if (!raw) return { stepsSources: [], sleepSources: [] };
    const parsed = JSON.parse(raw) as Partial<DetectedHealthConnectSources>;
    return {
      stepsSources: Array.isArray(parsed.stepsSources)
        ? parsed.stepsSources.filter(
            (s): s is DetectedHealthConnectSource =>
              Boolean(s && typeof s.packageName === 'string' && typeof s.label === 'string')
          )
        : [],
      sleepSources: Array.isArray(parsed.sleepSources)
        ? parsed.sleepSources.filter(
            (s): s is DetectedHealthConnectSource =>
              Boolean(s && typeof s.packageName === 'string' && typeof s.label === 'string')
          )
        : [],
    };
  } catch {
    return { stepsSources: [], sleepSources: [] };
  }
}

export function readNativeHealthConnectPayload(
  prefs: HealthConnectSourcePrefs = getHealthConnectSourcePrefs()
): RawHealthConnectPayload | null {
  const bridge = getAndroidBridge();
  if (!bridge) return null;
  try {
    const optionsJson = JSON.stringify({
      stepsSourcePackage: prefs.stepsSourcePackage ?? '',
      sleepSourcePackage: prefs.sleepSourcePackage ?? '',
    });
    const rawJson = bridge.syncNowWithOptionsJson
      ? bridge.syncNowWithOptionsJson(optionsJson)
      : bridge.syncNowJson?.() ?? '';
    if (!rawJson) return null;
    return JSON.parse(rawJson) as RawHealthConnectPayload;
  } catch {
    return null;
  }
}

export function mergeRawHcInspectionWithDbSync(
  db: Database,
  nativeDays: ReadonlyArray<HcRawNativeDaySummary>
): HcRawDayInspection[] {
  if (nativeDays.length === 0) return [];
  const dates = nativeDays.map((d) => d.dateIso);
  const placeholders = dates.map(() => '?').join(', ');
  const res = db.exec(
    `SELECT log_date, steps, sleep_duration_minutes, field_sources_json
     FROM daily_logs
     WHERE log_date IN (${placeholders})`,
    dates
  );

  const storedMap = new Map<
    string,
    {
      steps: number | null;
      stepsSource: DataSourceType | null;
      sleepMinutes: number | null;
      sleepSource: DataSourceType | null;
    }
  >();

  for (const row of res[0]?.values ?? []) {
    const logDate = String(row[0]);
    const steps = row[1] !== null && row[1] !== undefined ? Number(row[1]) : null;
    const sleepMinutes =
      row[2] !== null && row[2] !== undefined ? Number(row[2]) : null;
    const parsed = parseFieldSourcesJson(
      row[3] !== null && row[3] !== undefined ? String(row[3]) : null
    );
    storedMap.set(logDate, {
      steps,
      stepsSource: parsed.sources.steps ?? null,
      sleepMinutes,
      sleepSource: parsed.sources.sleep_duration_minutes ?? null,
    });
  }

  return nativeDays.map((day) => {
    const stored = storedMap.get(day.dateIso);
    return {
      ...day,
      storedSteps: stored?.steps ?? null,
      storedStepsSource: stored?.stepsSource ?? null,
      storedSleepMinutes: stored?.sleepMinutes ?? null,
      storedSleepSource: stored?.sleepSource ?? null,
    };
  });
}

export async function inspectHealthConnectRawDays(
  daysBack: number = 14
): Promise<HcRawInspectionResult> {
  const bridge = getAndroidBridge();
  if (!bridge?.inspectRawDaySummaryJson) {
    return { supported: false, days: [] };
  }
  try {
    const raw = bridge.inspectRawDaySummaryJson(daysBack);
    if (!raw) return { supported: true, days: [] };
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return { supported: true, days: [] };

    const nativeDays: HcRawNativeDaySummary[] = parsed
      .filter(
        (d): d is Record<string, unknown> =>
          Boolean(d && typeof d === 'object' && typeof (d as Record<string, unknown>).dateIso === 'string')
      )
      .map((d) => ({
        dateIso: String(d.dateIso),
        allAppsSteps: Number(d.allAppsSteps ?? 0),
        apps: Array.isArray(d.apps)
          ? d.apps
              .filter(
                (a): a is Record<string, unknown> =>
                  Boolean(a && typeof a === 'object' && typeof (a as Record<string, unknown>).packageName === 'string')
              )
              .map((a) => ({
                packageName: String(a.packageName),
                label: String(a.label ?? a.packageName),
                aggregatedSteps: Number(a.aggregatedSteps ?? 0),
                rawStepsSum: Number(a.rawStepsSum ?? 0),
                rawRecordCount: Number(a.rawRecordCount ?? 0),
                firstStepTime:
                  typeof a.firstStepTime === 'string' ? a.firstStepTime : null,
                lastStepTime:
                  typeof a.lastStepTime === 'string' ? a.lastStepTime : null,
                zoneOffsets: Array.isArray(a.zoneOffsets)
                  ? a.zoneOffsets.filter((z): z is string => typeof z === 'string')
                  : [],
                sleepMinutes: Number(a.sleepMinutes ?? 0),
                sleepRecordCount: Number(a.sleepRecordCount ?? 0),
              }))
          : [],
      }));

    const db = await getLocalSqliteDb();
    return {
      supported: true,
      days: mergeRawHcInspectionWithDbSync(db, nativeDays),
    };
  } catch {
    return { supported: true, days: [] };
  }
}

function getLastInsertId(db: Database): number {
  const res = db.exec('SELECT last_insert_rowid()');
  return Number(res[0]?.values[0]?.[0] ?? 0);
}

/** ===== CARDIO-TYPEN IN APP_SETTINGS (SPEC 3.7) ===== */

export function readCardioExerciseTypesSync(
  db: Database
): HealthConnectExerciseTypeCode[] {
  const res = db.exec(
    'SELECT cardio_exercise_types_json FROM app_settings WHERE id = 1 LIMIT 1'
  );
  const raw = res[0]?.values[0]?.[0];
  return parseCardioExerciseTypesJson(
    raw !== null && raw !== undefined ? String(raw) : null
  );
}

export async function getCardioExerciseTypes(): Promise<
  HealthConnectExerciseTypeCode[]
> {
  const db = await getLocalSqliteDb();
  return readCardioExerciseTypesSync(db);
}

/**
 * Speichert die angehakten Cardio-Trainingstypen in `app_settings.cardio_exercise_types_json`
 * und berechnet `cardio_minutes` für alle bereits per Health Connect synchronisierten Tage
 * anhand ihrer gespeicherten Einzel-Sessions neu – manuelle Cardio-Werte bleiben unberührt!
 */
export function saveCardioExerciseTypesSync(
  db: Database,
  selectedTypes: ReadonlyArray<HealthConnectExerciseTypeCode>
): { selected: HealthConnectExerciseTypeCode[]; recalculatedDays: number } {
  const unique = Array.from(new Set(selectedTypes));
  const enabledSet = new Set<string>(unique);

  db.run('UPDATE app_settings SET cardio_exercise_types_json = ? WHERE id = 1', [
    JSON.stringify(unique),
  ]);

  const rowsRes = db.exec(
    'SELECT log_date, field_sources_json FROM daily_logs WHERE field_sources_json IS NOT NULL'
  );

  let recalculatedDays = 0;

  for (const row of rowsRes[0]?.values ?? []) {
    const logDate = String(row[0]);
    const parsed = parseFieldSourcesJson(String(row[1]));
    if (parsed.hcExerciseSessions.length === 0) continue;

    const { updatedSessions, cardioMinutes } =
      recomputeCardioMinutesForSessions(parsed.hcExerciseSessions, enabledSet);

    const nextSources = { ...parsed.sources };
    const nextAutoCache = { ...parsed.autoCache };

    if (cardioMinutes !== null) {
      nextAutoCache.cardio_minutes = {
        source: 'health_connect',
        value: cardioMinutes,
        updatedAt: nextAutoCache.cardio_minutes?.updatedAt ?? getLocalNowIso(),
      };
    } else if (nextAutoCache.cardio_minutes?.source === 'health_connect') {
      delete nextAutoCache.cardio_minutes;
    }

    const isManualCardio = nextSources.cardio_minutes === 'manual';
    if (!isManualCardio) {
      if (cardioMinutes !== null) {
        nextSources.cardio_minutes = 'health_connect';
      } else if (nextSources.cardio_minutes === 'health_connect') {
        delete nextSources.cardio_minutes;
      }

      db.run(
        'UPDATE daily_logs SET cardio_minutes = ?, field_sources_json = ? WHERE log_date = ?',
        [
          cardioMinutes,
          serializeFieldSourcesJson(nextSources, nextAutoCache, updatedSessions),
          logDate,
        ]
      );
      recalculatedDays += 1;
    } else {
      // Manuelle Cardio-Minuten NIE überschreiben – nur Session-Marker & Auto-Cache aktualisieren
      db.run(
        'UPDATE daily_logs SET field_sources_json = ? WHERE log_date = ?',
        [
          serializeFieldSourcesJson(nextSources, nextAutoCache, updatedSessions),
          logDate,
        ]
      );
    }
  }

  return { selected: unique, recalculatedDays };
}

export async function saveCardioExerciseTypes(
  selectedTypes: ReadonlyArray<HealthConnectExerciseTypeCode>
): Promise<{ selected: HealthConnectExerciseTypeCode[]; recalculatedDays: number }> {
  const db = await getLocalSqliteDb();
  const result = saveCardioExerciseTypesSync(db, selectedTypes);
  await persistLocalSqliteDb();
  return result;
}

/** ===== HEALTH CONNECT SYNC (BEREICH C -> BEREICH B) ===== */

/**
 * Aggregiert rohe Health-Connect-Records gemäß SPEC 3.7 und schreibt sie transaktional
 * über die definierte Service-Schicht `applyAutomaticFieldUpdatesSync` in `daily_logs`
 * sowie als Protokolleintrag in `import_batches` (`source = 'health_connect'`).
 * Manuelle Werte werden garantiert NIEMALS überschrieben.
 */
export function syncHealthConnectPayloadSync(
  db: Database,
  payload: RawHealthConnectPayload,
  label: string = 'Health Connect Sync'
): HealthConnectSyncResult {
  const syncedAtIso = payload.syncedAtIso ?? getLocalNowIso();
  const enabledCardioTypes = new Set<string>(readCardioExerciseTypesSync(db));
  const aggregated = aggregateHealthConnectRecords(payload, enabledCardioTypes);

  let daysTouched = 0;
  let stepsDaysCount = 0;
  let sleepDaysCount = 0;
  let nutritionDaysCount = 0;
  let weightDaysCount = 0;
  let fieldsApplied = 0;
  let protectedManualFields = 0;
  let exerciseSessionsStored = 0;

  db.run('BEGIN TRANSACTION');
  try {
    // Alte kaputte Health-Connect-Schlaffragmente (< 60 Min., z. B. aus unzusammenhängenden
    // 10- oder 40-Min.-Blöcken früherer Syncs) automatisch bereinigen – Manuell & Xiaomi-CSV bleiben 100 % geschützt!
    const syncedSleepDates = new Set(
      aggregated.days
        .filter((d) => d.sleepDurationMinutes !== null)
        .map((d) => d.logDate)
    );
    const staleShortSleepRows = db.exec(
      `SELECT log_date, field_sources_json
       FROM daily_logs
       WHERE sleep_duration_minutes IS NOT NULL
         AND sleep_duration_minutes < 60
         AND field_sources_json IS NOT NULL`
    );
    for (const row of staleShortSleepRows[0]?.values ?? []) {
      const logDate = String(row[0]);
      if (syncedSleepDates.has(logDate)) continue;
      const parsed = parseFieldSourcesJson(String(row[1]));
      if (parsed.sources.sleep_duration_minutes !== 'health_connect') continue;

      const nextSources = { ...parsed.sources };
      const nextAutoCache = { ...parsed.autoCache };
      delete nextSources.sleep_duration_minutes;
      if (nextSources.bedtime === 'health_connect') delete nextSources.bedtime;
      if (nextSources.waketime === 'health_connect') delete nextSources.waketime;
      if (nextAutoCache.sleep_duration_minutes?.source === 'health_connect') {
        delete nextAutoCache.sleep_duration_minutes;
      }
      if (nextAutoCache.bedtime?.source === 'health_connect') {
        delete nextAutoCache.bedtime;
      }
      if (nextAutoCache.waketime?.source === 'health_connect') {
        delete nextAutoCache.waketime;
      }

      db.run(
        `UPDATE daily_logs
         SET sleep_duration_minutes = NULL,
             bedtime = CASE WHEN ? THEN NULL ELSE bedtime END,
             waketime = CASE WHEN ? THEN NULL ELSE waketime END,
             field_sources_json = ?
         WHERE log_date = ?`,
        [
          parsed.sources.bedtime === 'health_connect' ? 1 : 0,
          parsed.sources.waketime === 'health_connect' ? 1 : 0,
          serializeFieldSourcesJson(
            nextSources,
            nextAutoCache,
            parsed.hcExerciseSessions
          ),
          logDate,
        ]
      );
    }

    for (const day of aggregated.days) {
      const patch: AutomaticDailyFieldsPatch = {};
      if (day.bodyweightKg !== null) {
        patch.bodyweight_kg = day.bodyweightKg;
        weightDaysCount += 1;
      }
      if (day.weighInTime !== null) {
        patch.weigh_in_time = day.weighInTime;
      }
      if (day.steps !== null) {
        patch.steps = day.steps;
        stepsDaysCount += 1;
      }
      if (day.cardioMinutes !== null) patch.cardio_minutes = day.cardioMinutes;
      if (day.sleepDurationMinutes !== null) {
        patch.sleep_duration_minutes = day.sleepDurationMinutes;
        sleepDaysCount += 1;
      }
      if (day.bedtime !== null) patch.bedtime = day.bedtime;
      if (day.waketime !== null) patch.waketime = day.waketime;
      if (
        day.caloriesKcal !== null ||
        day.proteinG !== null ||
        day.carbsG !== null ||
        day.fatG !== null
      ) {
        nutritionDaysCount += 1;
      }
      if (day.caloriesKcal !== null) patch.calories_kcal = day.caloriesKcal;
      if (day.proteinG !== null) patch.protein_g = day.proteinG;
      if (day.carbsG !== null) patch.carbs_g = day.carbsG;
      if (day.fatG !== null) patch.fat_g = day.fatG;
      if (day.restingHrBpm !== null) patch.resting_hr_bpm = day.restingHrBpm;
      if (day.hrvMs !== null) patch.hrv_ms = day.hrvMs;

      const updateRes = applyAutomaticFieldUpdatesSync(
        db,
        day.logDate,
        'health_connect',
        patch,
        syncedAtIso,
        day.exerciseSessions.length > 0 ? day.exerciseSessions : undefined
      );

      daysTouched += 1;
      fieldsApplied += updateRes.appliedFields.length;
      protectedManualFields += updateRes.skippedManualFields.length;
      exerciseSessionsStored += day.exerciseSessions.length;
    }

    const dateFrom =
      aggregated.days.length > 0 ? aggregated.days[0].logDate : null;
    const dateTo =
      aggregated.days.length > 0
        ? aggregated.days[aggregated.days.length - 1].logDate
        : null;

    const summaryParts = [
      `${daysTouched} Tage synchronisiert`,
      `Schritte: ${stepsDaysCount}`,
      `Schlaf: ${sleepDaysCount}`,
    ];
    if (nutritionDaysCount > 0) {
      summaryParts.push(`Ernährung: ${nutritionDaysCount}`);
    }
    if (weightDaysCount > 0) {
      summaryParts.push(`Gewicht: ${weightDaysCount}`);
    }
    summaryParts.push(`${exerciseSessionsStored} Trainings`);
    if (protectedManualFields > 0) {
      summaryParts.push(`${protectedManualFields} manuelle Felder geschützt`);
    }
    const summaryNote = summaryParts.join(' · ');

    const reportJson = JSON.stringify({
      summaryNote,
      daysTouched,
      stepsDaysCount,
      sleepDaysCount,
      nutritionDaysCount,
      weightDaysCount,
      fieldsApplied,
      protectedManualFields,
      exerciseSessionsStored,
      sleepNapsIgnored: aggregated.sleepNapsIgnored,
    });

    db.run(
      `INSERT INTO import_batches (
        source, file_name, imported_at, date_from, date_to,
        rows_total, rows_used, rows_rejected, report_json
      ) VALUES ('health_connect', ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        label,
        syncedAtIso,
        dateFrom,
        dateTo,
        aggregated.recordsTotal,
        aggregated.recordsTotal - aggregated.recordsRejected,
        aggregated.recordsRejected,
        reportJson,
      ]
    );
    const batchId = getLastInsertId(db);

    db.run('COMMIT');

    return {
      batchId,
      syncedAtIso,
      daysTouched,
      stepsDaysCount,
      sleepDaysCount,
      nutritionDaysCount,
      weightDaysCount,
      fieldsApplied,
      protectedManualFields,
      exerciseSessionsStored,
      recordsTotal: aggregated.recordsTotal,
      recordsRejected: aggregated.recordsRejected,
      sleepNapsIgnored: aggregated.sleepNapsIgnored,
      dateFrom,
      dateTo,
    };
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
}

export async function syncHealthConnectPayload(
  payload: RawHealthConnectPayload,
  label: string = 'Health Connect Sync'
): Promise<HealthConnectSyncResult> {
  const db = await getLocalSqliteDb();
  const result = syncHealthConnectPayloadSync(db, payload, label);
  await persistLocalSqliteDb();
  return result;
}

const HC_RESETTABLE_TRACKER_FIELDS: ReadonlyArray<AutoCapableDailyFieldKey> = [
  'steps',
  'sleep_duration_minutes',
  'bedtime',
  'waketime',
  'resting_hr_bpm',
  'hrv_ms',
];

/**
 * Entfernt ausschließlich `health_connect`-gespeicherte Schritte-, Schlaf-, RHR- und HRV-Werte,
 * damit ein Wechsel des Quellen-Filters (z. B. von „Alle Apps“ auf „Nur Garmin Connect“)
 * alte fehlerhafte Health-Connect-Einträge sauber entfernt.
 * Manuelle Werte (`manual`), Xiaomi-CSV-Werte (`xiaomi_csv`) und Ernährung bleiben 100 % unberührt!
 */
export function clearHealthConnectTrackerValuesSync(db: Database): number {
  const res = db.exec(
    'SELECT log_date, field_sources_json FROM daily_logs WHERE field_sources_json IS NOT NULL'
  );
  let clearedDays = 0;

  db.run('BEGIN TRANSACTION');
  try {
    for (const row of res[0]?.values ?? []) {
      const logDate = String(row[0]);
      const parsed = parseFieldSourcesJson(String(row[1]));
      const nextSources = { ...parsed.sources };
      const nextAutoCache = { ...parsed.autoCache };
      const setClauses: string[] = [];

      for (const field of HC_RESETTABLE_TRACKER_FIELDS) {
        if (nextSources[field] === 'health_connect') {
          setClauses.push(`${field} = NULL`);
          delete nextSources[field];
        }
        if (nextAutoCache[field]?.source === 'health_connect') {
          delete nextAutoCache[field];
        }
      }

      if (setClauses.length > 0) {
        setClauses.push('field_sources_json = ?');
        db.run(
          `UPDATE daily_logs SET ${setClauses.join(', ')} WHERE log_date = ?`,
          [
            serializeFieldSourcesJson(
              nextSources,
              nextAutoCache,
              parsed.hcExerciseSessions
            ),
            logDate,
          ]
        );
        clearedDays += 1;
      }
    }
    db.run('COMMIT');
    return clearedDays;
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
}

export async function clearHealthConnectTrackerValues(): Promise<number> {
  const db = await getLocalSqliteDb();
  const clearedDays = clearHealthConnectTrackerValuesSync(db);
  await persistLocalSqliteDb();
  return clearedDays;
}

/** ===== STATUS-ABFRAGE (OHNE PLAY-DIENSTE IM BROWSER EHRLICH ANGEZEIGT) ===== */

export function readLastHealthConnectSyncSync(db: Database): {
  lastSyncedAtIso: string | null;
  lastSyncSummaryNote: string | null;
} {
  const batchRes = db.exec(
    `SELECT imported_at, report_json
     FROM import_batches
     WHERE source = 'health_connect'
     ORDER BY id DESC
     LIMIT 1`
  );
  const row = batchRes[0]?.values[0];
  if (row) {
    let summaryNote: string | null = null;
    if (row[1]) {
      try {
        const parsed = JSON.parse(String(row[1])) as Record<string, unknown>;
        if (typeof parsed.summaryNote === 'string') {
          summaryNote = parsed.summaryNote;
        }
      } catch {
        summaryNote = null;
      }
    }
    return {
      lastSyncedAtIso: row[0] ? String(row[0]) : null,
      lastSyncSummaryNote: summaryNote,
    };
  }

  const logRes = db.exec(
    `SELECT hc_last_synced_at FROM daily_logs
     WHERE hc_last_synced_at IS NOT NULL
     ORDER BY hc_last_synced_at DESC
     LIMIT 1`
  );
  const ts = logRes[0]?.values[0]?.[0];
  return {
    lastSyncedAtIso: ts ? String(ts) : null,
    lastSyncSummaryNote: null,
  };
}

export async function getHealthConnectStatusSnapshot(): Promise<HealthConnectStatusSnapshot> {
  const db = await getLocalSqliteDb();
  const lastSync = readLastHealthConnectSyncSync(db);
  const bridge = getAndroidBridge();

  const coreKeys = HEALTH_CONNECT_PERMISSIONS.filter((p) => !p.optional).map(
    (p) => p.key
  );
  const optKeys = HEALTH_CONNECT_PERMISSIONS.filter((p) => p.optional).map(
    (p) => p.key
  );

  if (!bridge) {
    return {
      availability: 'browser_no_play_services',
      statusCode: 'hc_missing',
      grantedPermissions: [],
      missingCorePermissions: coreKeys,
      missingOptionalPermissions: optKeys,
      lastSyncedAtIso: lastSync.lastSyncedAtIso,
      lastSyncSummaryNote: lastSync.lastSyncSummaryNote,
      isBrowserPreview: true,
    };
  }

  const rawSdk = bridge.getSdkStatus?.() ?? 'unavailable';
  const availability: HealthConnectAvailability =
    rawSdk === 'available'
      ? 'available'
      : rawSdk === 'update_required'
        ? 'update_required'
        : 'unavailable';

  let grantedPermissions: HealthConnectPermissionKey[] = [];
  try {
    const parsed = JSON.parse(bridge.getGrantedPermissionsJson?.() ?? '[]');
    if (Array.isArray(parsed)) {
      grantedPermissions = parsed.filter(
        (k): k is HealthConnectPermissionKey => typeof k === 'string'
      );
    }
  } catch {
    grantedPermissions = [];
  }

  const grantedSet = new Set(grantedPermissions);
  const missingCorePermissions = coreKeys.filter((k) => !grantedSet.has(k));
  const missingOptionalPermissions = optKeys.filter((k) => !grantedSet.has(k));

  const statusCode: HealthConnectSyncStatusCode =
    availability === 'unavailable'
      ? 'hc_missing'
      : availability === 'update_required'
        ? 'hc_update_required'
        : missingCorePermissions.length > 0
          ? 'permissions_missing'
          : 'ready';

  return {
    availability,
    statusCode,
    grantedPermissions,
    missingCorePermissions,
    missingOptionalPermissions,
    lastSyncedAtIso: lastSync.lastSyncedAtIso,
    lastSyncSummaryNote: lastSync.lastSyncSummaryNote,
    isBrowserPreview: false,
  };
}

/**
 * Vordergrund-Sync beim App-Start (SPEC 3.7: kein Hintergrund-Sync in v1).
 * Läuft nur automatisch, wenn Health Connect auf dem Android-Gerät bereit ist
 * und die Basis-Berechtigungen erteilt wurden.
 */
export async function runStartupHealthConnectSyncIfReady(): Promise<HealthConnectSyncResult | null> {
  const bridge = getAndroidBridge();
  if (!bridge || (!bridge.syncNowWithOptionsJson && !bridge.syncNowJson)) {
    return null;
  }

  const status = await getHealthConnectStatusSnapshot();
  if (status.statusCode !== 'ready') return null;

  try {
    const payload = readNativeHealthConnectPayload();
    if (!payload) return null;
    return await syncHealthConnectPayload(payload, 'Health Connect (App-Start)');
  } catch {
    return null;
  }
}

export function triggerOpenExternalApp(packageName: string): boolean {
  const bridge = getAndroidBridge();
  if (bridge?.openAppPackage) {
    return bridge.openAppPackage(packageName);
  }
  if (packageName === 'com.xiaomi.wearable' && bridge?.openMiFitness) {
    return bridge.openMiFitness();
  }
  return false;
}

export function triggerOpenMiFitnessApp(): boolean {
  return triggerOpenExternalApp('com.xiaomi.wearable');
}

export function triggerOpenHealthConnectSettings(): boolean {
  const bridge = getAndroidBridge();
  if (bridge?.openHealthConnectSettings) {
    return bridge.openHealthConnectSettings();
  }
  return false;
}

/**
 * Nur für die lokale Browser-Vorschau (da der Browser-Emulator keine Google-Play-Dienste
 * bzw. kein Health Connect besitzt): erzeugt ein realistisches Mi-Fitness/Band-11-Paket
 * für heute und gestern, damit Cardio-Filter, Einzel-Trainings in der Tagesansicht
 * und der Schutz manueller Werte direkt vor der Handy-Installation geprüft werden können.
 */
export function buildBrowserPreviewHcTestPayload(
  todayIso: string = getLocalTodayIso()
): RawHealthConnectPayload {
  const yesterdayIso = shiftIsoDate(todayIso, -1);
  const twoDaysAgoIso = shiftIsoDate(todayIso, -2);

  return {
    syncedAtIso: getLocalNowIso(),
    timeZone: 'Europe/Berlin',
    steps: [
      {
        startTimeIso: `${yesterdayIso}T07:00:00+01:00`,
        endTimeIso: `${yesterdayIso}T12:30:00+01:00`,
        count: 6420,
      },
      {
        startTimeIso: `${yesterdayIso}T12:30:00+01:00`,
        endTimeIso: `${yesterdayIso}T21:15:00+01:00`,
        count: 7890,
      },
      {
        startTimeIso: `${todayIso}T06:45:00+01:00`,
        endTimeIso: `${todayIso}T15:30:00+01:00`,
        count: 11240,
      },
    ],
    sleepSessions: [
      {
        id: `hc-sleep-${yesterdayIso}`,
        startTimeIso: `${twoDaysAgoIso}T22:50:00+01:00`,
        endTimeIso: `${yesterdayIso}T06:42:00+01:00`,
      },
      {
        id: `hc-sleep-${todayIso}-main`,
        startTimeIso: `${yesterdayIso}T23:05:00+01:00`,
        endTimeIso: `${todayIso}T06:51:00+01:00`,
      },
      {
        // Kurzes Nickerchen am selben Tag -> muss ignoriert werden (Hauptschlaf gewinnt)
        id: `hc-sleep-${todayIso}-nap`,
        startTimeIso: `${todayIso}T13:15:00+01:00`,
        endTimeIso: `${todayIso}T13:45:00+01:00`,
      },
    ],
    exerciseSessions: [
      {
        id: `hc-ex-${yesterdayIso}-bike`,
        exerciseType: 'BIKING_STATIONARY',
        title: 'Ergometer Zone 2',
        startTimeIso: `${yesterdayIso}T18:10:00+01:00`,
        endTimeIso: `${yesterdayIso}T18:40:00+01:00`,
        sourceApp: 'Mi Fitness',
      },
      {
        id: `hc-ex-${todayIso}-elliptical`,
        exerciseType: 'ELLIPTICAL',
        title: 'Crosstrainer nüchtern',
        startTimeIso: `${todayIso}T07:15:00+01:00`,
        endTimeIso: `${todayIso}T07:40:00+01:00`,
        sourceApp: 'Mi Fitness',
      },
      {
        id: `hc-ex-${todayIso}-strength`,
        exerciseType: 'STRENGTH_TRAINING',
        title: 'Krafttraining (Band)',
        startTimeIso: `${todayIso}T16:30:00+01:00`,
        endTimeIso: `${todayIso}T17:35:00+01:00`,
        sourceApp: 'Mi Fitness',
      },
    ],
    nutritionRecords: [
      {
        startTimeIso: `${yesterdayIso}T08:00:00+01:00`,
        endTimeIso: `${yesterdayIso}T20:00:00+01:00`,
        energyKcal: 2480,
        proteinG: 208,
        carbsG: 265,
        fatG: 62,
      },
      {
        startTimeIso: `${todayIso}T08:15:00+01:00`,
        endTimeIso: `${todayIso}T19:30:00+01:00`,
        energyKcal: 2340,
        proteinG: 196,
        carbsG: 248,
        fatG: 58,
      },
    ],
    weightRecords: [
      {
        timeIso: `${yesterdayIso}T06:50:00+01:00`,
        weightKg: 88.6,
        sourceApp: 'com.withings.wiscale2',
      },
      {
        timeIso: `${todayIso}T06:58:00+01:00`,
        weightKg: 88.3,
        sourceApp: 'com.withings.wiscale2',
      },
    ],
    restingHeartRates: [
      {
        timeIso: `${yesterdayIso}T06:45:00+01:00`,
        beatsPerMinute: 56,
      },
      {
        timeIso: `${todayIso}T06:55:00+01:00`,
        beatsPerMinute: 54,
      },
    ],
    hrvRecords: [
      {
        timeIso: `${todayIso}T06:30:00+01:00`,
        heartRateVariabilityMillis: 52.4,
      },
    ],
  };
}

export { DEFAULT_CARDIO_EXERCISE_TYPES };
