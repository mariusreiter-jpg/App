import assert from 'node:assert/strict';
import path from 'node:path';
import initSqlJs from 'sql.js';
import {
  CURRENT_SCHEMA_VERSION,
  DATABASE_MIGRATIONS,
} from './schema';
import { seedDatabaseIfEmpty } from './seed';
import {
  ADDITIONAL_CATALOG_EXERCISES,
  BUILT_IN_EXCEL_PLANS,
  EXCEL_CATALOG_PACK_ID,
  syncBuiltInCatalogAndPlans,
} from './catalogPlansSeed';

async function createBaseDb() {
  const SQL = await initSqlJs({
    locateFile: (file) => path.resolve('public', file),
  });
  const db = new SQL.Database();
  db.run('PRAGMA foreign_keys = ON');
  for (const step of DATABASE_MIGRATIONS) {
    db.exec(step.sql);
    db.run(`PRAGMA user_version = ${step.toVersion}`);
  }
  assert.equal(
    Number(db.exec('PRAGMA user_version')[0]?.values[0]?.[0] ?? 0),
    CURRENT_SCHEMA_VERSION
  );
  seedDatabaseIfEmpty(db);
  return db;
}

async function runTests() {
  // 1. Frische Datenbank: 55 Basis-Übungen + 61 neue Übungen = 116 Übungen, 1 + 13 = 14 Pläne
  const freshDb = await createBaseDb();
  const res1 = syncBuiltInCatalogAndPlans(freshDb);
  assert.equal(res1.applied, true);
  assert.equal(res1.addedExercises, ADDITIONAL_CATALOG_EXERCISES.length);
  assert.equal(res1.addedPrograms, BUILT_IN_EXCEL_PLANS.length);

  const totalExercises = Number(
    freshDb.exec('SELECT COUNT(*) FROM exercises')[0]?.values[0]?.[0] ?? 0
  );
  assert.equal(totalExercises, 55 + ADDITIONAL_CATALOG_EXERCISES.length);

  const totalPrograms = Number(
    freshDb.exec('SELECT COUNT(*) FROM programs')[0]?.values[0]?.[0] ?? 0
  );
  assert.equal(totalPrograms, 1 + BUILT_IN_EXCEL_PLANS.length);

  // „Diät“ bleibt der einzige aktive Plan
  const activeRows =
    freshDb.exec('SELECT name FROM programs WHERE is_active = 1')[0]?.values ?? [];
  assert.equal(activeRows.length, 1);
  assert.equal(String(activeRows[0][0]), 'Diät');

  // Keine Fremdschlüssel-Verletzungen
  const fkErrors = freshDb.exec('PRAGMA foreign_key_check');
  assert.equal(fkErrors.length, 0, 'Es dürfen keine Foreign-Key-Fehler auftreten');

  // Alle 13 neuen Pläne besitzen Rotationstage und Übungen mit sinnvollen Wdh.-Bereichen
  const planStats =
    freshDb.exec(`
      SELECT p.name, COUNT(DISTINCT rd.id) AS day_cnt, COUNT(ti.id) AS item_cnt,
             MIN(ti.rep_min) AS min_rep, MAX(ti.rep_max) AS max_rep
      FROM programs p
      JOIN rotation_days rd ON rd.program_id = p.id
      JOIN rotation_day_templates rdt ON rdt.rotation_day_id = rd.id
      JOIN template_items ti ON ti.template_id = rdt.template_id
      GROUP BY p.id
    `)[0]?.values ?? [];
  assert.equal(planStats.length, 14);
  for (const row of planStats) {
    assert.ok(Number(row[1]) >= 3, `Plan ${row[0]} braucht >= 3 Trainingstage`);
    assert.ok(Number(row[2]) >= 18, `Plan ${row[0]} braucht Übungen`);
    assert.ok(Number(row[3]) >= 5 && Number(row[4]) <= 25, `Plan ${row[0]} hat unplausible Wdh.: ${row[3]}-${row[4]}`);
  }

  // 2. Idempotenz & Respektieren von Nutzer-Löschungen
  const res2 = syncBuiltInCatalogAndPlans(freshDb);
  assert.equal(res2.applied, false);
  assert.equal(res2.addedExercises, 0);
  assert.equal(res2.addedPrograms, 0);

  // Nutzer löscht einen Plan -> bleibt nach erneutem Sync gelöscht!
  freshDb.run("DELETE FROM programs WHERE name = 'Booty Fokus Push / Pull (4×/Woche)'");
  const resAfterDel = syncBuiltInCatalogAndPlans(freshDb);
  assert.equal(resAfterDel.applied, false);
  const afterDelCount = Number(
    freshDb.exec('SELECT COUNT(*) FROM programs')[0]?.values[0]?.[0] ?? 0
  );
  assert.equal(afterDelCount, 13);

  // Pack-Marker in app_settings vorhanden
  const rawOverrides = String(
    freshDb.exec('SELECT design_overrides_json FROM app_settings WHERE id = 1')[0]?.values[0]?.[0] ?? ''
  );
  assert.ok(rawOverrides.includes(EXCEL_CATALOG_PACK_ID));
  freshDb.close();

  // 3. Bestehende Handy-Datenbank mit eigenen Einträgen & Workouts (keine Datenverluste, keine Duplikate)
  const existingDb = await createBaseDb();
  existingDb.run(
    "INSERT INTO daily_logs (log_date, bodyweight_kg, steps) VALUES ('2026-12-12', 88.4, 11200)"
  );
  const dailyLogId = Number(
    existingDb.exec('SELECT last_insert_rowid()')[0]?.values[0]?.[0]
  );
  existingDb.run(
    "INSERT INTO workouts (daily_log_id, workout_date, title, started_at, finished_at) VALUES (?, '2026-12-12', 'PULL A', '2026-12-12T17:00:00', '2026-12-12T18:05:00')",
    [dailyLogId]
  );
  // Nutzer hat bereits „Kniebeuge Langhantel“ manuell angelegt
  const quadMgId = Number(
    existingDb.exec("SELECT id FROM muscle_groups WHERE name = 'Quadrizeps'")[0]?.values[0]?.[0]
  );
  existingDb.run(
    `INSERT INTO exercises (movement, primary_muscle_group_id, equipment, load_type, body_position, display_name)
     VALUES ('Kniebeuge', ?, 'langhantel', 'frei', 'stehend', 'Kniebeuge Langhantel')`,
    [quadMgId]
  );

  const syncExisting = syncBuiltInCatalogAndPlans(existingDb);
  assert.equal(syncExisting.applied, true);
  // 1 Übung weniger eingefügt, da „Kniebeuge Langhantel“ schon existierte (kein Duplikat!)
  assert.equal(syncExisting.addedExercises, ADDITIONAL_CATALOG_EXERCISES.length - 1);
  assert.equal(syncExisting.addedPrograms, BUILT_IN_EXCEL_PLANS.length);

  const squatCount = Number(
    existingDb.exec("SELECT COUNT(*) FROM exercises WHERE display_name = 'Kniebeuge Langhantel'")[0]?.values[0]?.[0] ?? 0
  );
  assert.equal(squatCount, 1, 'Bereits existierende Übung darf nicht dupliziert werden');

  const logCount = Number(
    existingDb.exec('SELECT COUNT(*) FROM daily_logs')[0]?.values[0]?.[0] ?? 0
  );
  const workoutCount = Number(
    existingDb.exec('SELECT COUNT(*) FROM workouts')[0]?.values[0]?.[0] ?? 0
  );
  assert.equal(logCount, 1, 'Bestehende Tageswerte bleiben erhalten');
  assert.equal(workoutCount, 1, 'Bestehende Workouts bleiben erhalten');

  const fkErrorsExisting = existingDb.exec('PRAGMA foreign_key_check');
  assert.equal(fkErrorsExisting.length, 0);
  existingDb.close();

  console.log(
    `OK: catalogPlansSeed.test.ts bestanden (+${ADDITIONAL_CATALOG_EXERCISES.length} Übungen, +${BUILT_IN_EXCEL_PLANS.length} Pläne, 100% idempotent & nicht-destruktiv)`
  );
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
