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
  XiaomiParsedDataset,
  XiaomiParsedDay,
} from './xiaomiCsvParser';

export type ImportDayAction = 'new' | 'updated' | 'skipped';

export interface XiaomiPreviewDayRow {
  logDate: string;
  action: ImportDayAction;
  sleepDurationMinutes: number | null;
  bedtime: string | null;
  waketime: string | null;
  hrvMs: number | null;
  hrvDetail: string | null;
  restingHrBpm: number | null;
  steps: number | null;
  willWriteFields: AutoCapableDailyFieldKey[];
  protectedManualFields: AutoCapableDailyFieldKey[];
  protectedHcFields: AutoCapableDailyFieldKey[];
  isDuplicateHrvSample: boolean;
}

export interface XiaomiImportPreview {
  dataset: XiaomiParsedDataset;
  rows: XiaomiPreviewDayRow[];
  daysNew: number;
  daysUpdated: number;
  daysSkipped: number;
  protectedManualFieldCount: number;
  protectedHcFieldCount: number;
  summaryLine: string;
}

export interface ImportBatchRecord {
  id: number;
  source: 'xiaomi_csv' | 'health_connect' | 'garmin_export';
  fileName: string | null;
  importedAt: string;
  dateFrom: string | null;
  dateTo: string | null;
  rowsTotal: number;
  rowsUsed: number;
  rowsRejected: number;
  summaryNote: string | null;
}

export interface XiaomiCommitResult {
  batchId: number;
  daysNew: number;
  daysUpdated: number;
  daysSkipped: number;
  hrvSamplesInserted: number;
  protectedManualFieldCount: number;
  protectedHcFieldCount: number;
}

function getLastInsertId(db: Database): number {
  const res = db.exec('SELECT last_insert_rowid()');
  return Number(res[0]?.values[0]?.[0] ?? 0);
}

function buildIncomingPatchForDay(day: XiaomiParsedDay): AutomaticDailyFieldsPatch {
  const patch: AutomaticDailyFieldsPatch = {};
  if (day.sleep) {
    patch.sleep_duration_minutes = day.sleep.durationMinutes;
    if (day.sleep.bedtimeHhMm) patch.bedtime = day.sleep.bedtimeHhMm;
    if (day.sleep.waketimeHhMm) patch.waketime = day.sleep.waketimeHhMm;
    if (day.sleep.avgHrvMs !== null) patch.hrv_ms = day.sleep.avgHrvMs;
  }
  if (day.restingHr) {
    patch.resting_hr_bpm = day.restingHr.bpm;
  }
  if (day.steps !== null) {
    patch.steps = day.steps;
  }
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
    case 'bodyweight_kg':
      return existing.bodyweightKg;
    case 'weigh_in_time':
      return existing.weighInTime;
    case 'fat_g':
      return existing.fatG;
  }
}

function hrvSampleExistsSync(
  db: Database,
  measuredAtIso: string,
  sourceKey: string
): boolean {
  const res = db.exec(
    'SELECT 1 FROM hrv_samples WHERE measured_at = ? AND source_key = ? LIMIT 1',
    [measuredAtIso, sourceKey]
  );
  return Boolean(res[0]?.values[0]);
}

function formatHrvDetail(day: XiaomiParsedDay): string | null {
  const ex = day.sleep?.extra;
  if (!ex || day.sleep?.avgHrvMs === null) return null;
  const parts: string[] = [];
  if (ex.hrvMedian !== null) parts.push(`Med ${Math.round(ex.hrvMedian)}`);
  if (ex.minHrv !== null && ex.maxHrv !== null) {
    parts.push(`${Math.round(ex.minHrv)}–${Math.round(ex.maxHrv)}`);
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

/**
 * Erstellt die schreibgeschützte Vorschau vor dem Import (SPEC 3.8 Ablauf Schritt 3):
 * „X Nächte gefunden, Y mit HRV, Z neu, W aktualisiert, V übersprungen“
 * Prüft Duplikate, manuell geschützte Felder und Health-Connect-Vorrang.
 */
export function buildXiaomiImportPreviewSync(
  db: Database,
  dataset: XiaomiParsedDataset
): XiaomiImportPreview {
  const rows: XiaomiPreviewDayRow[] = [];
  let daysNew = 0;
  let daysUpdated = 0;
  let daysSkipped = 0;
  let protectedManualFieldCount = 0;
  let protectedHcFieldCount = 0;

  for (const day of dataset.days) {
    const existing = readDailyLogSync(db, day.logDate);
    const incomingPatch = buildIncomingPatchForDay(day);
    const willWriteFields: AutoCapableDailyFieldKey[] = [];
    const protectedManualFields: AutoCapableDailyFieldKey[] = [];
    const protectedHcFields: AutoCapableDailyFieldKey[] = [];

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
      if (!canAutomaticSourceOverwrite(currentSource, 'xiaomi_csv')) {
        protectedHcFields.push(field);
        protectedHcFieldCount += 1;
        continue;
      }

      if (currentVal !== incomingVal || currentSource !== 'xiaomi_csv') {
        willWriteFields.push(field);
      }
    }

    const isDuplicateHrvSample =
      day.sleep !== null &&
      day.sleep.avgHrvMs !== null &&
      hrvSampleExistsSync(db, day.sleep.measuredAtIso, 'sleep');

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
      sleepDurationMinutes: day.sleep?.durationMinutes ?? null,
      bedtime: day.sleep?.bedtimeHhMm ?? null,
      waketime: day.sleep?.waketimeHhMm ?? null,
      hrvMs: day.sleep?.avgHrvMs ?? null,
      hrvDetail: formatHrvDetail(day),
      restingHrBpm: day.restingHr?.bpm ?? null,
      steps: day.steps,
      willWriteFields,
      protectedManualFields,
      protectedHcFields,
      isDuplicateHrvSample,
    });
  }

  const summaryLine =
    `${dataset.nightsFound} Nächte gefunden, ${dataset.nightsWithHrv} mit HRV, ` +
    `${daysNew} neu, ${daysUpdated} aktualisiert, ${daysSkipped} übersprungen`;

  return {
    dataset,
    rows,
    daysNew,
    daysUpdated,
    daysSkipped,
    protectedManualFieldCount,
    protectedHcFieldCount,
    summaryLine,
  };
}

export async function buildXiaomiImportPreview(
  dataset: XiaomiParsedDataset
): Promise<XiaomiImportPreview> {
  const db = await getLocalSqliteDb();
  return buildXiaomiImportPreviewSync(db, dataset);
}

/**
 * Schreibt den freigegebenen Import transaktional in Bereich C (`import_batches`, `hrv_samples`)
 * und ausschließlich über `applyAutomaticFieldUpdatesSync` in Bereich B (`daily_logs`).
 */
export function commitXiaomiImportSync(
  db: Database,
  dataset: XiaomiParsedDataset,
  nowIso: string = getLocalNowIso()
): XiaomiCommitResult {
  const preview = buildXiaomiImportPreviewSync(db, dataset);

  db.run('BEGIN TRANSACTION');
  try {
    const reportJson = JSON.stringify({
      summary: preview.summaryLine,
      nightsFound: dataset.nightsFound,
      nightsWithHrv: dataset.nightsWithHrv,
      restingHrDaysFound: dataset.restingHrDaysFound,
      stepsDaysFound: dataset.stepsDaysFound,
      daysNew: preview.daysNew,
      daysUpdated: preview.daysUpdated,
      daysSkipped: preview.daysSkipped,
      napsSkipped: dataset.napsSkipped,
      incompleteNights: dataset.incompleteNights,
      protectedManualFieldCount: preview.protectedManualFieldCount,
      protectedHcFieldCount: preview.protectedHcFieldCount,
      issues: dataset.issues.slice(0, 50),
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

    let hrvSamplesInserted = 0;

    for (const day of dataset.days) {
      // 1. HRV-Rohwert mit Duplikatschutz UNIQUE(measured_at, source_key) in hrv_samples sichern
      if (day.sleep && day.sleep.avgHrvMs !== null) {
        const existed = hrvSampleExistsSync(db, day.sleep.measuredAtIso, 'sleep');
        if (!existed) {
          db.run(
            `INSERT OR IGNORE INTO hrv_samples (
              batch_id, measured_at, log_date, source_key, hrv_ms
            ) VALUES (?, ?, ?, 'sleep', ?)`,
            [
              batchId,
              day.sleep.measuredAtIso,
              day.logDate,
              day.sleep.avgHrvMs,
            ]
          );
          hrvSamplesInserted += 1;
        }
      }

      // 2. Über definierte Service-Schicht Bereich C -> Bereich B schreiben (schützt Manuell & HC!)
      const incomingPatch = buildIncomingPatchForDay(day);
      if (Object.keys(incomingPatch).length > 0) {
        applyAutomaticFieldUpdatesSync(
          db,
          day.logDate,
          'xiaomi_csv',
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
      hrvSamplesInserted,
      protectedManualFieldCount: preview.protectedManualFieldCount,
      protectedHcFieldCount: preview.protectedHcFieldCount,
    };
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
}

export async function commitXiaomiImport(
  dataset: XiaomiParsedDataset
): Promise<XiaomiCommitResult> {
  const db = await getLocalSqliteDb();
  const result = commitXiaomiImportSync(db, dataset);
  await persistLocalSqliteDb();
  return result;
}

export function listImportBatchesSync(
  db: Database,
  limit = 15
): ImportBatchRecord[] {
  const res = db.exec(
    `SELECT
      id, source, file_name, imported_at, date_from, date_to,
      rows_total, rows_used, rows_rejected, report_json
     FROM import_batches
     ORDER BY imported_at DESC, id DESC
     LIMIT ?`,
    [limit]
  );

  return (res[0]?.values ?? []).map((row) => {
    let summaryNote: string | null = null;
    let provider: string | null = null;
    if (row[9]) {
      try {
        const parsed = JSON.parse(String(row[9])) as {
          summary?: string;
          provider?: string;
        };
        summaryNote = parsed.summary ?? null;
        provider = parsed.provider ?? null;
      } catch {
        summaryNote = null;
      }
    }
    const resolvedSource: ImportBatchRecord['source'] =
      provider === 'garmin_export'
        ? 'garmin_export'
        : String(row[1]) === 'health_connect'
          ? 'health_connect'
          : 'xiaomi_csv';

    return {
      id: Number(row[0]),
      source: resolvedSource,
      fileName: row[2] ? String(row[2]) : null,
      importedAt: String(row[3] ?? ''),
      dateFrom: row[4] ? String(row[4]) : null,
      dateTo: row[5] ? String(row[5]) : null,
      rowsTotal: Number(row[6] ?? 0),
      rowsUsed: Number(row[7] ?? 0),
      rowsRejected: Number(row[8] ?? 0),
      summaryNote,
    };
  });
}

export async function listImportBatches(
  limit = 15
): Promise<ImportBatchRecord[]> {
  const db = await getLocalSqliteDb();
  return listImportBatchesSync(db, limit);
}
