import type { Database } from 'sql.js';
import {
  getLocalSqliteDb,
  persistLocalSqliteDb,
} from '../db/sqliteDatabase';
import {
  applyAutomaticFieldUpdatesSync,
  readDailyLogSync,
  type AutomaticDailyFieldsPatch,
} from '../daily/dailyRepository';
import {
  canAutomaticSourceOverwrite,
  type AutoCapableDailyFieldKey,
} from '../daily/types';
import { getLocalNowIso } from '../workout/workoutRepository';
import type {
  GarminParsedDataset,
  GarminParsedDay,
} from './garminExportParser';
import type { ImportDayAction } from './xiaomiImportRepository';

export interface GarminPreviewDayRow {
  logDate: string;
  action: ImportDayAction;
  steps: number | null;
  sleepDurationMinutes: number | null;
  bedtime: string | null;
  waketime: string | null;
  restingHrBpm: number | null;
  hrvMs: number | null;
  bodyweightKg: number | null;
  weighInTime: string | null;
  willWriteFields: AutoCapableDailyFieldKey[];
  replacesHcFields: AutoCapableDailyFieldKey[];
  protectedManualFields: AutoCapableDailyFieldKey[];
  protectedXiaomiFields: AutoCapableDailyFieldKey[];
}

export interface GarminImportPreview {
  dataset: GarminParsedDataset;
  rows: GarminPreviewDayRow[];
  daysNew: number;
  daysUpdated: number;
  daysSkipped: number;
  replacedHcFieldCount: number;
  protectedManualFieldCount: number;
  protectedXiaomiFieldCount: number;
  summaryLine: string;
}

export interface GarminCommitResult {
  batchId: number;
  daysNew: number;
  daysUpdated: number;
  daysSkipped: number;
  replacedHcFieldCount: number;
  protectedManualFieldCount: number;
  protectedXiaomiFieldCount: number;
}

function getLastInsertId(db: Database): number {
  const res = db.exec('SELECT last_insert_rowid()');
  return Number(res[0]?.values[0]?.[0] ?? 0);
}

function buildIncomingPatchForGarminDay(
  day: GarminParsedDay
): AutomaticDailyFieldsPatch {
  const patch: AutomaticDailyFieldsPatch = {};
  if (day.steps !== null) patch.steps = day.steps;
  if (day.sleepDurationMinutes !== null) {
    patch.sleep_duration_minutes = day.sleepDurationMinutes;
  }
  if (day.bedtime !== null) patch.bedtime = day.bedtime;
  if (day.waketime !== null) patch.waketime = day.waketime;
  if (day.restingHrBpm !== null) patch.resting_hr_bpm = day.restingHrBpm;
  if (day.hrvMs !== null) patch.hrv_ms = day.hrvMs;
  if (day.bodyweightKg !== null) patch.bodyweight_kg = day.bodyweightKg;
  if (day.weighInTime !== null) patch.weigh_in_time = day.weighInTime;
  return patch;
}

function getExistingFieldValue(
  existing: ReturnType<typeof readDailyLogSync>,
  field: AutoCapableDailyFieldKey
): number | string | null {
  switch (field) {
    case 'sleep_duration_minutes':
      return existing.sleepDurationMinutes;
    case 'bedtime':
      return existing.bedtime;
    case 'waketime':
      return existing.waketime;
    case 'hrv_ms':
      return existing.hrvMs;
    case 'resting_hr_bpm':
      return existing.restingHrBpm;
    case 'steps':
      return existing.steps;
    case 'cardio_minutes':
      return existing.cardioMinutes;
    case 'calories_kcal':
      return existing.caloriesKcal;
    case 'protein_g':
      return existing.proteinG;
    case 'carbs_g':
      return existing.carbsG;
    case 'fat_g':
      return existing.fatG;
    case 'bodyweight_kg':
      return existing.bodyweightKg;
    case 'weigh_in_time':
      return existing.weighInTime;
  }
}

/**
 * Erstellt die schreibgeschützte Vorschau für einen Garmin-Connect-Export (ZIP, JSON oder CSV).
 * - Manuelle Einträge bleiben IMMER geschützt.
 * - Xiaomi-CSV-Einträge bleiben geschützt.
 * - Ungenaue/alte Health-Connect-Werte werden sauber durch die exakten Garmin-Werte ersetzt.
 */
export function buildGarminImportPreviewSync(
  db: Database,
  dataset: GarminParsedDataset
): GarminImportPreview {
  const rows: GarminPreviewDayRow[] = [];
  let daysNew = 0;
  let daysUpdated = 0;
  let daysSkipped = 0;
  let replacedHcFieldCount = 0;
  let protectedManualFieldCount = 0;
  let protectedXiaomiFieldCount = 0;

  for (const day of dataset.days) {
    const existing = readDailyLogSync(db, day.logDate);
    const incomingPatch = buildIncomingPatchForGarminDay(day);

    const willWriteFields: AutoCapableDailyFieldKey[] = [];
    const replacesHcFields: AutoCapableDailyFieldKey[] = [];
    const protectedManualFields: AutoCapableDailyFieldKey[] = [];
    const protectedXiaomiFields: AutoCapableDailyFieldKey[] = [];

    for (const [rawKey, incomingVal] of Object.entries(incomingPatch)) {
      const field = rawKey as AutoCapableDailyFieldKey;
      if (incomingVal === null || incomingVal === undefined) continue;

      const currentSource = existing.fieldSources[field];
      const currentVal = getExistingFieldValue(existing, field);

      if (currentSource === 'manual') {
        protectedManualFields.push(field);
        protectedManualFieldCount += 1;
        continue;
      }

      if (!canAutomaticSourceOverwrite(currentSource, 'garmin_export')) {
        protectedXiaomiFields.push(field);
        protectedXiaomiFieldCount += 1;
        continue;
      }

      if (currentVal !== incomingVal || currentSource !== 'garmin_export') {
        willWriteFields.push(field);
        if (currentSource === 'health_connect') {
          replacesHcFields.push(field);
          replacedHcFieldCount += 1;
        }
      }
    }

    let action: ImportDayAction;
    if (willWriteFields.length === 0) {
      action = 'skipped';
      daysSkipped += 1;
    } else if (existing.id === null) {
      action = 'new';
      daysNew += 1;
    } else {
      action = 'updated';
      daysUpdated += 1;
    }

    rows.push({
      logDate: day.logDate,
      action,
      steps: day.steps,
      sleepDurationMinutes: day.sleepDurationMinutes,
      bedtime: day.bedtime,
      waketime: day.waketime,
      restingHrBpm: day.restingHrBpm,
      hrvMs: day.hrvMs,
      bodyweightKg: day.bodyweightKg,
      weighInTime: day.weighInTime,
      willWriteFields,
      replacesHcFields,
      protectedManualFields,
      protectedXiaomiFields,
    });
  }

  const summaryLine =
    `${dataset.days.length} Garmin-Tage gefunden ` +
    `(${dataset.stepsDaysFound} Schritte, ${dataset.sleepDaysFound} Schlaf) · ` +
    `${daysNew} neu, ${daysUpdated} aktualisiert, ${daysSkipped} übersprungen`;

  return {
    dataset,
    rows,
    daysNew,
    daysUpdated,
    daysSkipped,
    replacedHcFieldCount,
    protectedManualFieldCount,
    protectedXiaomiFieldCount,
    summaryLine,
  };
}

export async function buildGarminImportPreview(
  dataset: GarminParsedDataset
): Promise<GarminImportPreview> {
  const db = await getLocalSqliteDb();
  return buildGarminImportPreviewSync(db, dataset);
}

/**
 * Schreibt den freigegebenen Garmin-Export transaktional in SQLite (`import_batches` + `daily_logs`).
 * Hinweis: `import_batches.source` nutzt zur 100 %igen Abwärtskompatibilität mit bestehenden v2-DBs
 * das erlaubte Schema-Literal `'xiaomi_csv'` und kennzeichnet `provider: 'garmin_export'` im `report_json`.
 */
export function commitGarminImportSync(
  db: Database,
  dataset: GarminParsedDataset,
  nowIso: string = getLocalNowIso()
): GarminCommitResult {
  const preview = buildGarminImportPreviewSync(db, dataset);

  db.run('BEGIN TRANSACTION');
  try {
    const reportJson = JSON.stringify({
      provider: 'garmin_export',
      summary: preview.summaryLine,
      detectedFiles: dataset.detectedFiles.slice(0, 20),
      stepsDaysFound: dataset.stepsDaysFound,
      sleepDaysFound: dataset.sleepDaysFound,
      restingHrDaysFound: dataset.restingHrDaysFound,
      hrvDaysFound: dataset.hrvDaysFound,
      weightDaysFound: dataset.weightDaysFound,
      daysNew: preview.daysNew,
      daysUpdated: preview.daysUpdated,
      daysSkipped: preview.daysSkipped,
      replacedHcFieldCount: preview.replacedHcFieldCount,
      protectedManualFieldCount: preview.protectedManualFieldCount,
      protectedXiaomiFieldCount: preview.protectedXiaomiFieldCount,
    });

    const rowsUsed = preview.daysNew + preview.daysUpdated;
    db.run(
      `INSERT INTO import_batches (
        source, file_name, imported_at, date_from, date_to,
        rows_total, rows_used, rows_rejected, report_json
      ) VALUES ('xiaomi_csv', ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        dataset.fileName,
        nowIso,
        dataset.dateFrom,
        dataset.dateTo,
        dataset.rowsTotal,
        rowsUsed,
        dataset.rowsRejected,
        reportJson,
      ]
    );
    const batchId = getLastInsertId(db);

    for (const day of dataset.days) {
      const incomingPatch = buildIncomingPatchForGarminDay(day);
      if (Object.keys(incomingPatch).length > 0) {
        applyAutomaticFieldUpdatesSync(
          db,
          day.logDate,
          'garmin_export',
          incomingPatch,
          nowIso
        );
      }
    }

    db.run('COMMIT');
    return {
      batchId,
      daysNew: preview.daysNew,
      daysUpdated: preview.daysUpdated,
      daysSkipped: preview.daysSkipped,
      replacedHcFieldCount: preview.replacedHcFieldCount,
      protectedManualFieldCount: preview.protectedManualFieldCount,
      protectedXiaomiFieldCount: preview.protectedXiaomiFieldCount,
    };
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
}

export async function commitGarminImport(
  dataset: GarminParsedDataset
): Promise<GarminCommitResult> {
  const db = await getLocalSqliteDb();
  const result = commitGarminImportSync(db, dataset);
  await persistLocalSqliteDb();
  return result;
}
