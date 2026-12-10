/**
 * Automatisierte Unit-Tests für Schritt 9: Backup & Validierung (SPEC 3.11).
 * Ausführen mit: npx tsx src/data/backup/backupRepository.test.ts
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import initSqlJs from 'sql.js';
import { CURRENT_SCHEMA_VERSION, SCHEMA_LATEST_SQL } from '../db/schema';
import { seedDatabaseIfEmpty } from '../db/seed';
import { saveManualDailyPatchSync } from '../daily/dailyRepository';
import {
  buildBackupFileName,
  hasValidSqliteHeader,
  validateBackupBytesWithSql,
} from './backupRepository';

async function loadSqlJs() {
  const wasmPath = path.resolve(process.cwd(), 'public/sql-wasm.wasm');
  const wasmBuf = fs.readFileSync(wasmPath);
  const wasmBinary = wasmBuf.buffer.slice(
    wasmBuf.byteOffset,
    wasmBuf.byteOffset + wasmBuf.byteLength
  );
  return initSqlJs({ wasmBinary });
}

async function runTests() {
  const SQL = await loadSqlJs();

  // 1. Gültige App-Datenbank exportieren und validieren
  const validDb = new SQL.Database();
  validDb.run('PRAGMA foreign_keys = ON;');
  validDb.run(SCHEMA_LATEST_SQL);
  validDb.run(`PRAGMA user_version = ${CURRENT_SCHEMA_VERSION};`);
  seedDatabaseIfEmpty(validDb);
  saveManualDailyPatchSync(
    validDb,
    '2026-05-16',
    { bodyweightKg: 103.8, hungerScore: 2 },
    '06:40'
  );
  const validBytes = validDb.export();
  validDb.close();

  assert.equal(hasValidSqliteHeader(validBytes), true);
  const validRes = validateBackupBytesWithSql(
    SQL,
    validBytes,
    buildBackupFileName(new Date('2026-12-10T10:35:00Z'))
  );
  assert.equal(validRes.valid, true, 'Gültige App-DB muss akzeptiert werden');
  if (validRes.valid) {
    assert.equal(validRes.schemaVersion, CURRENT_SCHEMA_VERSION);
    assert.equal(validRes.summary.dailyLogs, 1);
    assert.equal(validRes.summary.exercises, 55);
    assert.ok(validRes.summary.totalRows >= 120);
  }

  // 2. Leere Datei ablehnen
  const emptyRes = validateBackupBytesWithSql(
    SQL,
    new Uint8Array(0),
    'empty.db'
  );
  assert.equal(emptyRes.valid, false);

  // 3. Text-/CSV-Datei statt SQLite ablehnen
  const textBytes = new TextEncoder().encode(
    'Datum;Gewicht\n15.05.2026;104,4\n'.repeat(10)
  );
  const textRes = validateBackupBytesWithSql(SQL, textBytes, 'export.csv');
  assert.equal(textRes.valid, false);
  if (!textRes.valid) {
    assert.ok(textRes.reason.includes('SQLite'));
  }

  // 4. Fremde SQLite-Datenbank (andere App) ablehnen
  const foreignDb = new SQL.Database();
  foreignDb.run('CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT);');
  foreignDb.run("INSERT INTO notes (body) VALUES ('fremde App');");
  const foreignBytes = foreignDb.export();
  foreignDb.close();

  const foreignRes = validateBackupBytesWithSql(
    SQL,
    foreignBytes,
    'other_app.db'
  );
  assert.equal(foreignRes.valid, false, 'Fremde SQLite-DB muss abgelehnt werden');
  if (!foreignRes.valid) {
    assert.ok(foreignRes.reason.includes('gehört nicht zu dieser App'));
  }

  // 5. Neuere, inkompatible Schema-Version ablehnen
  const futureDb = new SQL.Database();
  futureDb.run(SCHEMA_LATEST_SQL);
  seedDatabaseIfEmpty(futureDb);
  futureDb.run('PRAGMA user_version = 99;');
  const futureBytes = futureDb.export();
  futureDb.close();

  const futureRes = validateBackupBytesWithSql(
    SQL,
    futureBytes,
    'future_v99.db'
  );
  assert.equal(futureRes.valid, false, 'Zu neue Schema-Version muss abgelehnt werden');

  // 6. Fehlende app_settings-Zeile ablehnen
  const missingSettingsDb = new SQL.Database();
  missingSettingsDb.run(SCHEMA_LATEST_SQL);
  missingSettingsDb.run(`PRAGMA user_version = ${CURRENT_SCHEMA_VERSION};`);
  const missingSettingsBytes = missingSettingsDb.export();
  missingSettingsDb.close();

  const missingSettingsRes = validateBackupBytesWithSql(
    SQL,
    missingSettingsBytes,
    'no_settings.db'
  );
  assert.equal(
    missingSettingsRes.valid,
    false,
    'DB ohne app_settings (id=1) muss abgelehnt werden'
  );

  // 7. Beschädigte SQLite-Datei (Header intakt, Nutzdaten zerstört) ablehnen
  const corrupted = new Uint8Array(validBytes);
  for (let i = 100; i < Math.min(corrupted.length, 4096); i += 1) {
    corrupted[i] = 0xff;
  }
  const corruptRes = validateBackupBytesWithSql(SQL, corrupted, 'corrupt.db');
  assert.equal(corruptRes.valid, false, 'Beschädigte DB muss abgelehnt werden');

  console.log(
    JSON.stringify({
      passed: true,
      validBytesLength: validBytes.byteLength,
      dailyLogsInBackup: validRes.valid ? validRes.summary.dailyLogs : 0,
      rejectedCases: 6,
    })
  );
}

runTests().catch((err) => {
  console.error('Backup Unit-Tests fehlgeschlagen:', err);
  process.exit(1);
});
