import initSqlJs, { type Database } from 'sql.js';
import {
  CURRENT_SCHEMA_VERSION,
  DATABASE_MIGRATIONS,
  TABLE_CATALOG,
  type TableDomainGroup,
} from './schema';
import { buildExerciseDisplayName, seedDatabaseIfEmpty } from './seed';
import { syncBuiltInCatalogAndPlans } from './catalogPlansSeed';

/**
 * Lokale SQLite-Datenbank im Browser via sql.js (WASM lokal unter /sql-wasm.wasm)
 * mit dauerhafter lokaler Speicherung in IndexedDB.
 * Kein Server, keine Cloud, kein Netzwerkzugriff.
 */

const IDB_NAME = 'eisen_biofeedback_sqlite_store';
const IDB_STORE = 'databases';
const IDB_KEY = 'eisen_biofeedback_local.db';

export interface TableCountEntry {
  tableName: string;
  label: string;
  group: TableDomainGroup;
  expectedSeedNote: string;
  rowCount: number;
}

export interface SeededBlockSummary {
  id: number;
  name: string;
  itemCount: number;
  totalTargetSets: number;
}

export interface SeededDaySummary {
  id: number;
  dayIndex: number;
  label: string;
  blockNames: string;
}

export interface SeededSettingsSummary {
  defaultEffortType: string;
  glucoseUnit: string;
  exportDateFormat: string;
  autoRotationEnabled: boolean;
}

export interface DatabaseDiagnostics {
  schemaVersion: number;
  targetSchemaVersion: number;
  foreignKeysEnabled: boolean;
  migrationPolicy: string;
  storageMode: string;
  databaseBytes: number;
  totalRows: number;
  tableCounts: TableCountEntry[];
  muscleGroups: string[];
  chestExerciseCount: number;
  planExerciseCount: number;
  chestExercisesPreview: string[];
  programSummary: {
    name: string;
    startDateIso: string;
    blocks: SeededBlockSummary[];
    rotationDays: SeededDaySummary[];
  } | null;
  settingsSummary: SeededSettingsSummary | null;
  lastCheckedAt: string;
}

let dbInstance: Database | null = null;
let initPromise: Promise<Database> | null = null;

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB ist in dieser Umgebung nicht verfügbar.'));
      return;
    }
    const request = indexedDB.open(IDB_NAME, 1);
    request.onupgradeneeded = () => {
      const idb = request.result;
      if (!idb.objectStoreNames.contains(IDB_STORE)) {
        idb.createObjectStore(IDB_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('IndexedDB konnte nicht geöffnet werden.'));
  });
}

async function loadPersistedBytes(): Promise<Uint8Array | null> {
  try {
    const idb = await openIdb();
    return await new Promise<Uint8Array | null>((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => {
        const value = req.result;
        if (value instanceof Uint8Array) {
          resolve(value);
        } else if (value instanceof ArrayBuffer) {
          resolve(new Uint8Array(value));
        } else {
          resolve(null);
        }
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function persistBytes(bytes: Uint8Array): Promise<void> {
  try {
    const idb = await openIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(bytes, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB-Schreibfehler.'));
    });
  } catch {
    // Fallback: Datenbank bleibt im Arbeitsspeicher aktiv
  }
}

function getUserVersion(db: Database): number {
  const res = db.exec('PRAGMA user_version');
  return Number(res[0]?.values[0]?.[0] ?? 0);
}

/**
 * Führt ausschließlich explizite, nicht-destruktive Migrationen aus.
 * Bricht sauber mit Fehler ab, falls ein Migrationspfad fehlt.
 */
function runNonDestructiveMigrations(db: Database): boolean {
  let version = getUserVersion(db);
  let migrated = false;

  if (version > CURRENT_SCHEMA_VERSION) {
    throw new Error(
      `Datenbank-Version ${version} ist neuer als unterstützt (${CURRENT_SCHEMA_VERSION}). Keine Destructive Migration erlaubt.`
    );
  }

  while (version < CURRENT_SCHEMA_VERSION) {
    const step = DATABASE_MIGRATIONS.find((m) => m.fromVersion === version);
    if (!step) {
      throw new Error(
        `Fehlender Migrationspfad ab Schema-Version ${version}. Destructive Migration ist deaktiviert.`
      );
    }
    db.run('BEGIN TRANSACTION');
    try {
      db.exec(step.sql);
      db.run(`PRAGMA user_version = ${step.toVersion}`);
      db.run('COMMIT');
      version = step.toVersion;
      migrated = true;
    } catch (error) {
      db.run('ROLLBACK');
      throw error;
    }
  }

  return migrated;
}

export async function getLocalSqliteDb(): Promise<Database> {
  if (dbInstance) {
    return dbInstance;
  }
  if (!initPromise) {
    initPromise = (async () => {
      const SQL = await initSqlJs({
        locateFile: () => `${import.meta.env.BASE_URL}sql-wasm.wasm`,
      });

      const savedBytes = await loadPersistedBytes();
      const db = savedBytes ? new SQL.Database(savedBytes) : new SQL.Database();

      // Fremdschlüssel-Prüfung immer aktivieren (SPEC Abschnitt 4)
      db.run('PRAGMA foreign_keys = ON');

      const didMigrate = runNonDestructiveMigrations(db);
      const didSeed = seedDatabaseIfEmpty(db);
      const catalogSync = syncBuiltInCatalogAndPlans(db);

      if (didMigrate || didSeed || catalogSync.applied || !savedBytes) {
        await persistBytes(db.export());
      }

      dbInstance = db;
      return db;
    })();
  }
  return initPromise;
}

export async function persistLocalSqliteDb(): Promise<void> {
  if (!dbInstance) return;
  await persistBytes(dbInstance.export());
}

/**
 * Exportiert die komplette lokale SQLite-Datenbank als eigenständiges Byte-Array (SPEC 3.11).
 */
export async function exportLocalSqliteBytes(): Promise<Uint8Array> {
  const db = await getLocalSqliteDb();
  const bytes = db.export();
  await persistBytes(bytes);
  return bytes;
}

/**
 * Ersetzt die lokale SQLite-Datenbank atomar mit bereits validierten Backup-Bytes,
 * schließt die alte Instanz sauber und speichert die neue Datei dauerhaft in IndexedDB.
 */
export async function replaceLocalSqliteBytes(
  validatedBytes: Uint8Array
): Promise<void> {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // bereits geschlossen
    }
    dbInstance = null;
  }
  initPromise = null;
  await persistBytes(validatedBytes);
  // Neu initialisieren, damit Fremdschlüssel & ggf. ausstehende Migrationen direkt greifen
  await getLocalSqliteDb();
}

export async function getDatabaseDiagnostics(): Promise<DatabaseDiagnostics> {
  const db = await getLocalSqliteDb();

  const schemaVersion = getUserVersion(db);
  const fkRes = db.exec('PRAGMA foreign_keys');
  const foreignKeysEnabled = Number(fkRes[0]?.values[0]?.[0] ?? 0) === 1;

  // Live SELECT COUNT(*) je Tabelle
  const tableCounts: TableCountEntry[] = TABLE_CATALOG.map((meta) => {
    const res = db.exec(`SELECT COUNT(*) FROM ${meta.name}`);
    const rowCount = Number(res[0]?.values[0]?.[0] ?? 0);
    return {
      tableName: meta.name,
      label: meta.label,
      group: meta.group,
      expectedSeedNote: meta.expectedSeedNote,
      rowCount,
    };
  });

  const totalRows = tableCounts.reduce((acc, item) => acc + item.rowCount, 0);

  // Muskelgruppen
  const mgRes = db.exec(
    'SELECT name FROM muscle_groups ORDER BY sort_order ASC, id ASC'
  );
  const muscleGroups = (mgRes[0]?.values ?? []).map((row) => String(row[0]));

  // Übungen: Brust (Anhang A) vs. weitere Plan-Übungen (Anhang B)
  const chestRes = db.exec(`
    SELECT e.movement, e.equipment, e.load_type, e.bench_angle, e.body_position, e.cable_height, e.variant_note, e.display_name
    FROM exercises e
    JOIN muscle_groups mg ON mg.id = e.primary_muscle_group_id
    WHERE mg.name = 'Brust'
    ORDER BY e.id ASC
  `);
  const chestExercisesPreview = (chestRes[0]?.values ?? []).map((row) =>
    buildExerciseDisplayName({
      movement: String(row[0]),
      equipment: String(row[1]),
      load_type: String(row[2]),
      bench_angle: row[3] ? String(row[3]) : null,
      body_position: row[4] ? String(row[4]) : null,
      cable_height: row[5] ? String(row[5]) : null,
      variant_note: row[6] ? String(row[6]) : null,
      display_name: row[7] ? String(row[7]) : null,
    })
  );

  const totalExCount =
    tableCounts.find((t) => t.tableName === 'exercises')?.rowCount ?? 0;
  const chestExerciseCount = chestExercisesPreview.length;
  const planExerciseCount = Math.max(0, totalExCount - chestExerciseCount);

  // Programm „Diät“, Blöcke & Trainingstage
  const progRes = db.exec(
    'SELECT id, name, start_date FROM programs WHERE is_active = 1 ORDER BY id ASC LIMIT 1'
  );
  let programSummary: DatabaseDiagnostics['programSummary'] = null;

  if (progRes[0]?.values[0]) {
    const [progId, progName, startDateIso] = progRes[0].values[0];
    const blocksRes = db.exec(
      `
      SELECT wt.id, wt.name, COUNT(ti.id) AS item_count, COALESCE(SUM(ti.target_sets), 0) AS total_sets
      FROM workout_templates wt
      LEFT JOIN template_items ti ON ti.template_id = wt.id
      WHERE wt.program_id = ?
      GROUP BY wt.id, wt.name
      ORDER BY wt.sort_order ASC, wt.id ASC
    `,
      [Number(progId)]
    );

    const blocks: SeededBlockSummary[] = (blocksRes[0]?.values ?? []).map(
      (row) => ({
        id: Number(row[0]),
        name: String(row[1]),
        itemCount: Number(row[2]),
        totalTargetSets: Number(row[3]),
      })
    );

    const daysRes = db.exec(
      `
      SELECT rd.id, rd.day_index, rd.label, COALESCE(GROUP_CONCAT(wt.name, ' + '), '–')
      FROM rotation_days rd
      LEFT JOIN rotation_day_templates rdt ON rdt.rotation_day_id = rd.id
      LEFT JOIN workout_templates wt ON wt.id = rdt.template_id
      WHERE rd.program_id = ?
      GROUP BY rd.id, rd.day_index, rd.label
      ORDER BY rd.day_index ASC
    `,
      [Number(progId)]
    );

    const rotationDays: SeededDaySummary[] = (daysRes[0]?.values ?? []).map(
      (row) => ({
        id: Number(row[0]),
        dayIndex: Number(row[1]),
        label: String(row[2]),
        blockNames: String(row[3]),
      })
    );

    programSummary = {
      name: String(progName),
      startDateIso: String(startDateIso),
      blocks,
      rotationDays,
    };
  }

  // app_settings
  const settingsRes = db.exec(
    'SELECT default_effort_type, glucose_unit, export_date_format, field_config_json FROM app_settings WHERE id = 1'
  );
  let settingsSummary: SeededSettingsSummary | null = null;
  if (settingsRes[0]?.values[0]) {
    const [effort, glucose, dateFmt, fieldJson] = settingsRes[0].values[0];
    let autoRotationEnabled = false;
    try {
      const parsed = JSON.parse(String(fieldJson));
      autoRotationEnabled = Boolean(parsed?.auto_rotation_enabled);
    } catch {
      autoRotationEnabled = false;
    }
    settingsSummary = {
      defaultEffortType: String(effort),
      glucoseUnit: String(glucose),
      exportDateFormat: String(dateFmt),
      autoRotationEnabled,
    };
  }

  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');

  return {
    schemaVersion,
    targetSchemaVersion: CURRENT_SCHEMA_VERSION,
    foreignKeysEnabled,
    migrationPolicy: 'Versioniert · Keine Destructive Migration',
    storageMode: 'SQLite lokal (IndexedDB)',
    databaseBytes: db.export().byteLength,
    totalRows,
    tableCounts,
    muscleGroups,
    chestExerciseCount,
    planExerciseCount,
    chestExercisesPreview,
    programSummary,
    settingsSummary,
    lastCheckedAt: `${hh}:${mm}:${ss}`,
  };
}
