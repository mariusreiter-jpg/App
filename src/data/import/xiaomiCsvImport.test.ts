import assert from 'node:assert/strict';
import fs from 'node:fs';
import initSqlJs from 'sql.js';
import { SCHEMA_LATEST_SQL } from '../db/schema';
import { seedDatabaseIfEmpty } from '../db/seed';
import {
  applyAutomaticFieldUpdatesSync,
  readDailyLogSync,
  saveManualDailyPatchSync,
} from '../daily/dailyRepository';
import {
  isXiaomiAggregatedFitnessCsvName,
  isXiaomiFitnessCsvName,
  mergeXiaomiDatasets,
  parseCsvLine,
  parseXiaomiCsvText,
} from './xiaomiCsvParser';
import {
  buildXiaomiImportPreviewSync,
  commitXiaomiImportSync,
  listImportBatchesSync,
} from './xiaomiImportRepository';

const SAMPLE_CSV_PATH =
  'public/assets/aistudio/BEISPIEL_hlth_center_fitness_data_3624cef3.csv';

async function runTests() {
  // 1. Dateinamen-Erkennung über Endung
  assert.equal(
    isXiaomiFitnessCsvName('20261210_123456_MiFitness_hlth_center_fitness_data.csv'),
    true
  );
  assert.equal(
    isXiaomiFitnessCsvName('BEISPIEL_hlth_center_fitness_data_3624cef3.csv'),
    true
  );
  assert.equal(
    isXiaomiFitnessCsvName('20261210_123456_MiFitness_hlth_center_sport_record.csv'),
    false
  );
  assert.equal(
    isXiaomiFitnessCsvName('20261213_6452531646_MiFitness_hlth_center_aggregated_fitness_data.csv'),
    false
  );
  assert.equal(
    isXiaomiAggregatedFitnessCsvName('20261213_6452531646_MiFitness_hlth_center_aggregated_fitness_data.csv'),
    true
  );

  // 2. Quote-Handling im CSV-Parser (kein split(","))
  const parsedCols = parseCsvLine(
    '1000000001,SID_1,resting_heart_rate,1738368000,"{""bpm"":60,""date_time"":1738368000}",1738435344'
  );
  assert.equal(parsedCols.length, 6);
  assert.equal(parsedCols[2], 'resting_heart_rate');
  assert.equal(parsedCols[4], '{"bpm":60,"date_time":1738368000}');

  // 3. Echte pseudonymisierte Beispieldatei aus Anhang C parsen
  const sampleText = fs.readFileSync(SAMPLE_CSV_PATH, 'utf8');
  const dataset = parseXiaomiCsvText(
    sampleText,
    'BEISPIEL_hlth_center_fitness_data.csv'
  );

  assert.equal(dataset.rowsTotal, 15, '15 Datenzeilen erwartet');
  assert.equal(dataset.rowsIgnoredOtherKeys, 4, '4 Nicht-Sleep/RHR/Steps-Zeilen ignoriert');
  assert.equal(dataset.nightsFound, 5, '5 Nächte erwartet');
  assert.equal(dataset.nightsWithHrv, 4, '4 Nächte mit avg_hrv (1 ältere Nacht ohne HRV)');
  assert.equal(dataset.restingHrDaysFound, 3, '3 Ruhepuls-Tage erwartet');
  assert.equal(dataset.stepsDaysFound, 1, '1 Schritte-Tag erwartet (2025-02-03)');
  assert.equal(dataset.rowsRejected, 0, 'Keine verworfenen Zeilen in Beispieldatei');

  const feb03 = dataset.days.find((d) => d.logDate === '2025-02-03');
  assert.equal(feb03?.steps, 106, '3 Schritt-Zeilen am 03.02.2025 (13 + 46 + 47 = 106)');

  // Prüfe, dass `duration` (374) verwendet wurde und NICHT `sleep_duration` (787)
  const dayJan31 = dataset.days.find((d) => d.logDate === '2025-01-31');
  assert.ok(dayJan31?.sleep, 'Nacht vom 31.01.2025 muss existieren');
  assert.equal(dayJan31.sleep.durationMinutes, 374);
  assert.equal(dayJan31.sleep.avgHrvMs, 48);
  assert.equal(dayJan31.sleep.bedtimeHhMm, '22:54');
  assert.equal(dayJan31.sleep.waketimeHhMm, '05:24');

  // Prüfe ältere Nacht ohne avg_hrv (09.04.2023)
  const oldNight = dataset.days.find((d) => d.logDate === '2023-04-09');
  assert.ok(oldNight?.sleep, 'Ältere Nacht vom 09.04.2023 muss existieren');
  assert.equal(oldNight.sleep.durationMinutes, 484);
  assert.equal(oldNight.sleep.avgHrvMs, null);

  // Prüfe Ruhepuls UTC-Datum (1738368000 = 2025-02-01 00:00 UTC)
  const feb01 = dataset.days.find((d) => d.logDate === '2025-02-01');
  assert.equal(feb01?.restingHr?.bpm, 60);
  assert.equal(feb01?.sleep?.avgHrvMs, 54);
  assert.equal(feb01?.sleep?.durationMinutes, 434);

  // 4. Randfälle: Nickerchen (Hauptschlaf = längste duration), kurzes is_uncomplete-Fragment (< 60 Min.) vs. echte Morgennacht, HRV außerhalb 5..250 ms
  const edgeCsv = [
    'Uid,Sid,Key,Time,Value,UpdateTime',
    // Kurzes Nickerchen (45 min, HRV 99) am selben Tag wie Hauptschlaf (420 min, HRV 52)
    '1,S,sleep,1738400000,"{""bedtime"":1738390000,""wake_up_time"":1738400000,""duration"":45,""avg_hrv"":99,""timezone"":4}",1738400100',
    '1,S,sleep,1738389900,"{""bedtime"":1738359840,""wake_up_time"":1738389900,""duration"":420,""avg_hrv"":52,""timezone"":4}",1738393562',
    // Kurzes unvollständiges Fragment (< 60 min) -> muss verworfen werden
    '1,S,sleep,1738475220,"{""bedtime"":1738473720,""wake_up_time"":1738475220,""duration"":25,""avg_hrv"":40,""is_uncomplete"":true,""timezone"":4}",1738478883',
    // Echte Morgennacht mit is_uncomplete=true (wie im Mi-Fitness-Export am Exportmorgen) -> muss übernommen werden
    '1,S,sleep,1738649520,"{""bedtime"":1738629240,""wake_up_time"":1738649520,""duration"":334,""avg_hrv"":50,""is_uncomplete"":true,""timezone"":4}",1738653000',
    // Unplausible HRV (290 ms) -> Schlaf ok, HRV = null
    '1,S,sleep,1738563480,"{""bedtime"":1738538520,""wake_up_time"":1738563480,""duration"":410,""avg_hrv"":290,""timezone"":4}",1738567143',
  ].join('\n');
  const edgeParsed = parseXiaomiCsvText(edgeCsv, 'edge_hlth_center_fitness_data.csv');
  assert.equal(edgeParsed.napsSkipped, 1, 'Kürzeres Nickerchen muss übersprungen werden');
  assert.equal(edgeParsed.incompleteNights, 1, 'Kurzes is_uncomplete-Fragment (< 60 Min.) muss verworfen werden');
  assert.equal(edgeParsed.days.find((d) => d.logDate === '2025-02-01')?.sleep?.durationMinutes, 420);
  assert.equal(edgeParsed.days.find((d) => d.logDate === '2025-02-01')?.sleep?.avgHrvMs, 52);
  assert.equal(edgeParsed.days.find((d) => d.logDate === '2025-02-02'), undefined);
  assert.equal(edgeParsed.days.find((d) => d.logDate === '2025-02-03')?.sleep?.avgHrvMs, null);
  assert.equal(edgeParsed.days.find((d) => d.logDate === '2025-02-04')?.sleep?.durationMinutes, 334);
  assert.equal(edgeParsed.days.find((d) => d.logDate === '2025-02-04')?.sleep?.avgHrvMs, 50);

  // 5. SQLite-Integration: Vorschau, Quellen-Vorrang (Manuell > Xiaomi-CSV > HC), Commit & Duplikatschutz
  const wasmBuf = fs.readFileSync('public/sql-wasm.wasm');
  const SQL = await initSqlJs({
    wasmBinary: wasmBuf.buffer.slice(
      wasmBuf.byteOffset,
      wasmBuf.byteOffset + wasmBuf.byteLength
    ),
  });
  const db = new SQL.Database();
  db.run('PRAGMA foreign_keys = ON;');
  db.run(SCHEMA_LATEST_SQL);
  seedDatabaseIfEmpty(db);

  // Manueller HRV-Wert am 01.02.2025 + Health-Connect-Ruhepuls am 02.02.2025 vorbereiten
  saveManualDailyPatchSync(db, '2025-02-01', { hrvMs: 77 });
  applyAutomaticFieldUpdatesSync(db, '2025-02-02', 'health_connect', {
    resting_hr_bpm: 53,
  });

  const preview1 = buildXiaomiImportPreviewSync(db, dataset);
  assert.equal(preview1.daysNew, 3, '3 komplett neue Tage (2023-04-09, 2025-01-31, 2025-02-03)');
  assert.equal(preview1.daysUpdated, 2, '2 aktualisierte Tage (2025-02-01, 2025-02-02)');
  assert.equal(preview1.daysSkipped, 0);
  assert.equal(preview1.protectedManualFieldCount, 1, 'Manuelle HRV geschützt');
  assert.equal(preview1.protectedHcFieldCount, 0, 'Xiaomi-CSV hat Vorrang vor Health Connect');

  const commit1 = commitXiaomiImportSync(db, dataset, '2026-12-10T10:30:00');
  assert.equal(commit1.hrvSamplesInserted, 4);

  // Verifiziere: manuelle HRV (77) bleibt geschützt, HC-Ruhepuls (53) wird durch exakten Xiaomi-Wert (61) korrigiert
  const afterFeb01 = readDailyLogSync(db, '2025-02-01');
  assert.equal(afterFeb01.hrvMs, 77);
  assert.equal(afterFeb01.fieldSources.hrv_ms, 'manual');
  assert.equal(afterFeb01.restingHrBpm, 60);
  assert.equal(afterFeb01.fieldSources.resting_hr_bpm, 'xiaomi_csv');

  const afterFeb02 = readDailyLogSync(db, '2025-02-02');
  assert.equal(afterFeb02.restingHrBpm, 61);
  assert.equal(afterFeb02.fieldSources.resting_hr_bpm, 'xiaomi_csv');
  assert.equal(afterFeb02.hrvMs, 44);
  assert.equal(afterFeb02.fieldSources.hrv_ms, 'xiaomi_csv');

  // Späterer Health-Connect-Sync darf exakte Xiaomi-CSV-Werte nicht wieder überschreiben
  applyAutomaticFieldUpdatesSync(db, '2025-02-02', 'health_connect', {
    resting_hr_bpm: 51,
  });
  const afterLaterHc = readDailyLogSync(db, '2025-02-02');
  assert.equal(afterLaterHc.restingHrBpm, 61);
  assert.equal(afterLaterHc.fieldSources.resting_hr_bpm, 'xiaomi_csv');

  const afterFeb03 = readDailyLogSync(db, '2025-02-03');
  assert.equal(afterFeb03.steps, 106);
  assert.equal(afterFeb03.fieldSources.steps, 'xiaomi_csv');

  // 6. Zweiter Import derselben Datei -> 100 % Duplikatschutz!
  const preview2 = buildXiaomiImportPreviewSync(db, dataset);
  assert.equal(preview2.daysNew, 0);
  assert.equal(preview2.daysUpdated, 0);
  assert.equal(preview2.daysSkipped, 5, 'Alle 5 Tage beim Re-Import übersprungen');

  const batches = listImportBatchesSync(db);
  assert.equal(batches.length, 1);
  const fkViolations = db.exec('PRAGMA foreign_key_check;');
  assert.equal(fkViolations.length, 0);

  // 7. Aggregierte Mi-Fitness-Tagessummen + Multi-Device-Deduplizierung prüfen
  const multiDeviceRawCsv = [
    'Uid,Sid,Key,Time,Value,UpdateTime',
    // Gleiche Minute: Smart Band (numerische SID) meldet 120, Handy meldet 115 -> Band gewinnt (keine Doppelzählung!)
    '1,2270911537,steps,1796472000,"{""steps"":120,""time"":1796472000,""timezone"":4}",1796472060',
    '1,hlth.gen_177679611461659,steps,1796472015,"{""steps"":115,""time"":1796472015,""timezone"":4}",1796472060',
    // Andere Minute: nur Handy aktiv -> 80 Schritte werden ergänzt
    '1,hlth.gen_177679611461659,steps,1796472120,"{""steps"":80,""time"":1796472120,""timezone"":4}",1796472180',
  ].join('\n');
  const multiRawParsed = parseXiaomiCsvText(
    multiDeviceRawCsv,
    '20261213_MiFitness_hlth_center_fitness_data.csv'
  );
  assert.equal(
    multiRawParsed.days.find((d) => d.logDate === '2026-12-05')?.steps,
    200,
    'Multi-Device-Fallback zählt 120 (Band) + 80 (Handy in anderer Minute) = 200 ohne Doppelzählung'
  );

  const aggCsv = [
    'Uid,Sid,Tag,Key,Time,Value,UpdateTime',
    '6452531646,default,daily_report,steps,1796428800,"{""calories"":693,""distance"":10599,""steps"":17457}",1796515200',
    '6452531646,default,daily_report,steps,1796860800,"{""calories"":431,""distance"":7274,""steps"":11578}",1796947200',
    '6452531646,default,daily_mark,steps,1796428800,"{""has_data"":true}",1796515200',
  ].join('\n');
  const aggParsed = parseXiaomiCsvText(
    aggCsv,
    '20261213_MiFitness_hlth_center_aggregated_fitness_data.csv'
  );
  assert.equal(aggParsed.usedAggregatedSteps, true);
  assert.equal(aggParsed.days.find((d) => d.logDate === '2026-12-05')?.steps, 17457);
  assert.equal(aggParsed.days.find((d) => d.logDate === '2026-12-10')?.steps, 11578);

  const merged = mergeXiaomiDatasets(multiRawParsed, aggParsed);
  assert.equal(merged.usedAggregatedSteps, true);
  assert.equal(
    merged.days.find((d) => d.logDate === '2026-12-05')?.steps,
    17457,
    'Aggregierte Mi-Fitness-Tagessumme (17457) schlägt Roh-Fallback (200)'
  );

  console.log(
    JSON.stringify({
      passed: true,
      summary: preview1.summaryLine,
      days: dataset.days.map((d) => ({
        date: d.logDate,
        sleepMin: d.sleep?.durationMinutes ?? null,
        bed: d.sleep?.bedtimeHhMm ?? null,
        wake: d.sleep?.waketimeHhMm ?? null,
        hrv: d.sleep?.avgHrvMs ?? null,
        rhr: d.restingHr?.bpm ?? null,
      })),
    })
  );
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
