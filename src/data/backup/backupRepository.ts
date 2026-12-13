import initSqlJs, { type Database } from 'sql.js';
import { CURRENT_SCHEMA_VERSION, TABLE_CATALOG } from '../db/schema';
import {
  exportLocalSqliteBytes,
  replaceLocalSqliteBytes,
} from '../db/sqliteDatabase';
import { shareViaAndroidNativeBridge } from '../native/androidNativeBridge';

/**
 * Bereich System · Lokales SQLite-Backup (SPEC 3.11).
 * - Exportiert die komplette SQLite-Datenbank als .db-Datei (Teilen / Download).
 * - Validiert fremde/ausgewählte Backup-Dateien streng, bevor Daten angetastet werden:
 *   SQLite-3-Header, PRAGMA quick_check, PRAGMA foreign_key_check, Schema-Version,
 *   alle 15 App-Tabellen, Pflichtspalten und app_settings (id = 1).
 * - Ersetzt die Datenbank erst nach expliziter Warnung + Bestätigung.
 */

const SQLITE_MAGIC_HEADER = 'SQLite format 3\0';

export const BACKUP_REMINDER_INTERVAL_DAYS = 14;
const LAST_BACKUP_AT_KEY = 'train_thrive_last_backup_at_v1';
const BACKUP_REMINDER_ANCHOR_KEY = 'train_thrive_backup_anchor_v1';
const BACKUP_REMINDER_SNOOZE_UNTIL_KEY = 'train_thrive_backup_snooze_until_v1';

export interface BackupReminderStatus {
  shouldRemind: boolean;
  daysSinceLastBackup: number | null;
  lastBackupIso: string | null;
  neverBackedUp: boolean;
}

function readStorageSafe(key: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorageSafe(key: string, value: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, value);
  } catch {
    // ignore storage errors
  }
}

function removeStorageSafe(key: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

export function getLastBackupTimestampIso(): string | null {
  return readStorageSafe(LAST_BACKUP_AT_KEY);
}

export function recordBackupCompleted(now: Date = new Date()): void {
  writeStorageSafe(LAST_BACKUP_AT_KEY, now.toISOString());
  removeStorageSafe(BACKUP_REMINDER_SNOOZE_UNTIL_KEY);
}

export function snoozeBackupReminder(
  days = 3,
  now: Date = new Date()
): void {
  const until = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  writeStorageSafe(BACKUP_REMINDER_SNOOZE_UNTIL_KEY, until.toISOString());
}

/**
 * Prüft lokal, ob der dezente 14-Tage-Backup-Hinweis angezeigt werden soll.
 * - Nach erfolgreichem Backup erst wieder ab 14 Tagen.
 * - Falls noch nie ein Backup erstellt wurde: erst ab 14 Tagen seit dem ältesten
 *   Tageslog/Workout (bzw. dem ersten App-Start), damit neue Nutzer nicht sofort
 *   am ersten Tag erinnert werden.
 */
export function getBackupReminderStatus(
  oldestUserDataDateIso: string | null,
  now: Date = new Date()
): BackupReminderStatus {
  const lastBackupIso = getLastBackupTimestampIso();
  const snoozeUntilIso = readStorageSafe(BACKUP_REMINDER_SNOOZE_UNTIL_KEY);
  const isSnoozed =
    snoozeUntilIso !== null &&
    Number.isFinite(Date.parse(snoozeUntilIso)) &&
    now.getTime() < Date.parse(snoozeUntilIso);

  const msPerDay = 24 * 60 * 60 * 1000;

  if (lastBackupIso && Number.isFinite(Date.parse(lastBackupIso))) {
    const daysSince = Math.max(
      0,
      Math.floor((now.getTime() - Date.parse(lastBackupIso)) / msPerDay)
    );
    return {
      shouldRemind:
        !isSnoozed && daysSince >= BACKUP_REMINDER_INTERVAL_DAYS,
      daysSinceLastBackup: daysSince,
      lastBackupIso,
      neverBackedUp: false,
    };
  }

  // Noch nie ein Backup erstellt: Ankerpunkt bestimmen
  let anchorMs: number | null = null;
  if (oldestUserDataDateIso && /^\d{4}-\d{2}-\d{2}$/.test(oldestUserDataDateIso)) {
    const parsed = Date.parse(`${oldestUserDataDateIso}T00:00:00`);
    if (Number.isFinite(parsed)) {
      anchorMs = parsed;
    }
  }

  const storedAnchor = readStorageSafe(BACKUP_REMINDER_ANCHOR_KEY);
  if (storedAnchor && Number.isFinite(Date.parse(storedAnchor))) {
    const storedMs = Date.parse(storedAnchor);
    anchorMs = anchorMs !== null ? Math.min(anchorMs, storedMs) : storedMs;
  } else {
    writeStorageSafe(BACKUP_REMINDER_ANCHOR_KEY, now.toISOString());
    if (anchorMs === null) {
      anchorMs = now.getTime();
    }
  }

  const daysWithoutBackup = Math.max(
    0,
    Math.floor((now.getTime() - anchorMs) / msPerDay)
  );

  return {
    shouldRemind:
      !isSnoozed && daysWithoutBackup >= BACKUP_REMINDER_INTERVAL_DAYS,
    daysSinceLastBackup: daysWithoutBackup,
    lastBackupIso: null,
    neverBackedUp: true,
  };
}

const REQUIRED_TABLES: ReadonlyArray<string> = TABLE_CATALOG.map((t) => t.name);

const REQUIRED_COLUMNS: ReadonlyArray<{ table: string; columns: string[] }> = [
  {
    table: 'app_settings',
    columns: [
      'id',
      'default_effort_type',
      'field_config_json',
      'export_columns_json',
      'cardio_exercise_types_json',
      'glucose_unit',
    ],
  },
  {
    table: 'daily_logs',
    columns: [
      'id',
      'log_date',
      'bodyweight_kg',
      'steps',
      'cardio_minutes',
      'sleep_duration_minutes',
      'field_sources_json',
    ],
  },
  {
    table: 'workouts',
    columns: ['id', 'daily_log_id', 'workout_date', 'title'],
  },
  {
    table: 'workout_sets',
    columns: ['id', 'workout_id', 'setup_id', 'load_kg', 'reps_full'],
  },
  {
    table: 'exercise_setups',
    columns: ['id', 'exercise_id', 'root_setup_id', 'version', 'is_active'],
  },
  {
    table: 'hrv_samples',
    columns: ['id', 'batch_id', 'measured_at', 'log_date', 'source_key', 'hrv_ms'],
  },
];

export interface BackupTableSummary {
  dailyLogs: number;
  workouts: number;
  workoutSets: number;
  exercises: number;
  machines: number;
  exerciseSetups: number;
  importBatches: number;
  hrvSamples: number;
  totalRows: number;
}

export interface BackupValidationSuccess {
  valid: true;
  fileName: string;
  byteLength: number;
  schemaVersion: number;
  summary: BackupTableSummary;
  bytes: Uint8Array;
}

export interface BackupValidationFailure {
  valid: false;
  fileName: string;
  reason: string;
  details?: string;
}

export type BackupValidationResult =
  | BackupValidationSuccess
  | BackupValidationFailure;

export function hasValidSqliteHeader(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 100) return false;
  for (let i = 0; i < SQLITE_MAGIC_HEADER.length; i += 1) {
    if (bytes[i] !== SQLITE_MAGIC_HEADER.charCodeAt(i)) {
      return false;
    }
  }
  return true;
}

export function buildBackupFileName(now: Date = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `train_and_thrive_backup_${yyyy}-${mm}-${dd}_${hh}${min}.db`;
}

function queryScalarInt(db: Database, sql: string): number {
  const res = db.exec(sql);
  return Number(res[0]?.values[0]?.[0] ?? 0);
}

/**
 * Validiert eine SQLite-Backup-Datei isoliert auf einem bereits geladenen sql.js-Modul.
 * Tastet niemals die produktive Datenbank an.
 */
export function validateBackupBytesWithSql(
  SQL: Awaited<ReturnType<typeof initSqlJs>>,
  bytes: Uint8Array,
  fileName: string
): BackupValidationResult {
  if (!bytes || bytes.byteLength === 0) {
    return {
      valid: false,
      fileName,
      reason: 'Die ausgewählte Datei ist leer.',
    };
  }

  if (!hasValidSqliteHeader(bytes)) {
    return {
      valid: false,
      fileName,
      reason: 'Keine gültige SQLite-Datenbankdatei.',
      details: 'Der SQLite-3-Dateikopf fehlt oder die Datei ist kein Backup dieser App.',
    };
  }

  let candidate: Database | null = null;
  try {
    candidate = new SQL.Database(bytes);

    // 1. Integritätsprüfung
    const quickRes = candidate.exec('PRAGMA quick_check');
    const quickStatus = String(quickRes[0]?.values[0]?.[0] ?? '').toLowerCase();
    if (quickStatus !== 'ok') {
      return {
        valid: false,
        fileName,
        reason: 'Die Backup-Datei ist beschädigt (Integritätsprüfung fehlgeschlagen).',
        details: quickStatus || undefined,
      };
    }

    // 2. Schema-Version prüfen (keine inkompatiblen neueren Versionen zulassen)
    const userVersion = queryScalarInt(candidate, 'PRAGMA user_version');
    if (userVersion > CURRENT_SCHEMA_VERSION) {
      return {
        valid: false,
        fileName,
        reason: `Backup stammt aus einer neueren App-Version (Schema v${userVersion}, unterstützt bis v${CURRENT_SCHEMA_VERSION}).`,
      };
    }

    // 3. Prüfen, ob alle 15 App-Tabellen vorhanden sind
    const tablesRes = candidate.exec(
      "SELECT name FROM sqlite_master WHERE type = 'table'"
    );
    const existingTables = new Set<string>(
      (tablesRes[0]?.values ?? []).map((row) => String(row[0]))
    );
    const missingTables = REQUIRED_TABLES.filter((t) => !existingTables.has(t));
    if (missingTables.length > 0) {
      return {
        valid: false,
        fileName,
        reason: 'Diese SQLite-Datei gehört nicht zu dieser App.',
        details: `Fehlende Tabellen (${missingTables.length}): ${missingTables
          .slice(0, 5)
          .join(', ')}${missingTables.length > 5 ? ' …' : ''}`,
      };
    }

    // 4. Kritische Spalten je Kerntabelle prüfen
    for (const check of REQUIRED_COLUMNS) {
      const colRes = candidate.exec(`PRAGMA table_info(${check.table})`);
      const existingCols = new Set<string>(
        (colRes[0]?.values ?? []).map((row) => String(row[1]))
      );
      const missingCols = check.columns.filter((col) => !existingCols.has(col));
      if (missingCols.length > 0) {
        return {
          valid: false,
          fileName,
          reason: `Inkompatible Tabellenstruktur in „${check.table}“.`,
          details: `Fehlende Spalten: ${missingCols.join(', ')}`,
        };
      }
    }

    // 5. app_settings (id = 1) vorhanden?
    const settingsCount = queryScalarInt(
      candidate,
      'SELECT COUNT(*) FROM app_settings WHERE id = 1'
    );
    if (settingsCount !== 1) {
      return {
        valid: false,
        fileName,
        reason: 'Ungültige App-Konfiguration im Backup (app_settings fehlt).',
      };
    }

    // 6. Fremdschlüssel-Prüfung
    const fkRes = candidate.exec('PRAGMA foreign_key_check');
    const fkViolations = fkRes[0]?.values.length ?? 0;
    if (fkViolations > 0) {
      return {
        valid: false,
        fileName,
        reason: `Das Backup enthält ${fkViolations} Fremdschlüssel-Fehler und wird zum Schutz deiner Daten abgelehnt.`,
      };
    }

    // 7. Inhalts-Übersicht für die Bestätigungs-Warnung lesen
    const totalRows = REQUIRED_TABLES.reduce(
      (sum, tableName) =>
        sum + queryScalarInt(candidate!, `SELECT COUNT(*) FROM ${tableName}`),
      0
    );

    const summary: BackupTableSummary = {
      dailyLogs: queryScalarInt(candidate, 'SELECT COUNT(*) FROM daily_logs'),
      workouts: queryScalarInt(candidate, 'SELECT COUNT(*) FROM workouts'),
      workoutSets: queryScalarInt(candidate, 'SELECT COUNT(*) FROM workout_sets'),
      exercises: queryScalarInt(candidate, 'SELECT COUNT(*) FROM exercises'),
      machines: queryScalarInt(candidate, 'SELECT COUNT(*) FROM machines'),
      exerciseSetups: queryScalarInt(
        candidate,
        'SELECT COUNT(*) FROM exercise_setups'
      ),
      importBatches: queryScalarInt(
        candidate,
        'SELECT COUNT(*) FROM import_batches'
      ),
      hrvSamples: queryScalarInt(candidate, 'SELECT COUNT(*) FROM hrv_samples'),
      totalRows,
    };

    return {
      valid: true,
      fileName,
      byteLength: bytes.byteLength,
      schemaVersion: userVersion > 0 ? userVersion : CURRENT_SCHEMA_VERSION,
      summary,
      bytes,
    };
  } catch (err) {
    return {
      valid: false,
      fileName,
      reason: 'Die Datei konnte nicht als gültige SQLite-Datenbank geöffnet werden.',
      details: err instanceof Error ? err.message : undefined,
    };
  } finally {
    if (candidate) {
      try {
        candidate.close();
      } catch {
        // ignorieren
      }
    }
  }
}

export async function validateBackupFileBytes(
  bytes: Uint8Array,
  fileName: string
): Promise<BackupValidationResult> {
  const SQL = await initSqlJs({
    locateFile: () => '/sql-wasm.wasm',
  });
  return validateBackupBytesWithSql(SQL, bytes, fileName);
}

/**
 * Exportiert die aktuelle lokale Datenbank als .db-Datei über das Teilen-Menü
 * (Web Share API auf Mobilgeräten / Android FileProvider nativ) oder direkten lokalen Download.
 */
export async function exportDatabaseBackup(): Promise<{
  fileName: string;
  byteLength: number;
  delivery: 'share' | 'download';
}> {
  const bytes = await exportLocalSqliteBytes();
  const fileName = buildBackupFileName();
  const copied = new Uint8Array(bytes.byteLength);
  copied.set(bytes);
  const blob = new Blob([copied.buffer], {
    type: 'application/vnd.sqlite3',
  });

  // 1. Natives Android-Teilen-Menü via FileProvider-Bridge (APK auf dem Handy)
  if (
    shareViaAndroidNativeBridge({
      fileName,
      mimeType: 'application/vnd.sqlite3',
      content: copied,
      folder: 'backups',
    })
  ) {
    recordBackupCompleted();
    return { fileName, byteLength: bytes.byteLength, delivery: 'share' };
  }

  const androidBridge = (
    window as unknown as {
      AndroidBackup?: { shareDatabaseBackup?: () => boolean };
    }
  ).AndroidBackup;
  if (androidBridge?.shareDatabaseBackup?.()) {
    recordBackupCompleted();
    return { fileName, byteLength: bytes.byteLength, delivery: 'share' };
  }

  // 2. Web Share API mit Datei (z. B. direkt nach Google Drive auf Android Chrome)
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], fileName, {
        type: 'application/vnd.sqlite3',
      });
      if (
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: 'Backup · Train & Thrive',
          text: 'Lokales SQLite-Backup (z. B. in Google Drive sichern).',
          files: [file],
        });
        recordBackupCompleted();
        return { fileName, byteLength: bytes.byteLength, delivery: 'share' };
      }
    } catch (err) {
      // Abbruch durch Nutzer nicht als Fehler behandeln; bei nicht unterstütztem Share auf Download fallen
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new Error('Teilen abgebrochen.');
      }
    }
  }

  // 3. Direkter lokaler Datei-Download
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  recordBackupCompleted();
  return { fileName, byteLength: bytes.byteLength, delivery: 'download' };
}

/**
 * Spielt ein bereits validiertes Backup atomar ein und erzwingt danach einen Neustart.
 */
export async function restoreValidatedBackup(
  validated: BackupValidationSuccess
): Promise<void> {
  await replaceLocalSqliteBytes(validated.bytes);
  recordBackupCompleted();
}
