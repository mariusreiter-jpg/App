import assert from 'node:assert/strict';
import initSqlJs from 'sql.js';
import { BlobWriter, TextReader, ZipWriter } from '@zip.js/zip.js';
import { SCHEMA_LATEST_SQL } from '../db/schema';
import { seedDatabaseIfEmpty } from '../db/seed';
import {
  applyAutomaticFieldUpdatesSync,
  readDailyLogSync,
  saveManualDailyPatchSync,
} from '../daily/dailyRepository';
import {
  mergeGarminDatasets,
  parseGarminCsvText,
  parseGarminDate,
  parseGarminZipBlob,
} from './garminExportParser';
import {
  buildGarminImportPreviewSync,
  commitGarminImportSync,
} from './garminImportRepository';
import { listImportBatchesSync } from './xiaomiImportRepository';

async function runTests() {
  const refDate = new Date(2026, 11, 13); // 13.12.2026

  // 1. Datums-Parser (DE & EN, mit & ohne Jahr, Jahreswechsel)
  assert.equal(parseGarminDate('2026-12-02', refDate), '2026-12-02');
  assert.equal(parseGarminDate('02.12.2026', refDate), '2026-12-02');
  assert.equal(parseGarminDate('2. Dez.', refDate), '2026-12-02');
  assert.equal(parseGarminDate('Dec 2', refDate), '2026-12-02');
  assert.equal(parseGarminDate('Dec 2, 2026', refDate), '2026-12-02');
  assert.equal(
    parseGarminDate('28. Dez.', new Date(2027, 0, 5)),
    '2026-12-28'
  );

  // 2. Garmin Connect Web CSV (Deutsch: Schritte mit "Ist"/"Ziel", Tausenderpunkt, ohne Jahr)
  const deStepsCsv = [
    'Datum,Ist,Ziel',
    '"2. Dez.","13.449","10.000"',
    '"1. Dez.","9.812","10.000"',
  ].join('\n');
  const stepsDs = parseGarminCsvText(deStepsCsv, 'Schritte.csv', refDate);
  assert.equal(stepsDs.days.length, 2);
  assert.equal(stepsDs.days[1].logDate, '2026-12-02');
  assert.equal(stepsDs.days[1].steps, 13449);

  // 3. Garmin Connect Web CSV (Schlaf + Ruhepuls + HRV + Gewicht zusammenführen)
  const sleepCsv = [
    'Datum;Dauer;Schlafenszeit;Aufwachzeit;Ruheherzfrequenz;Overnight HRV',
    '02.12.2026;7 Std. 42 Min.;23:15;06:57;52 bpm;61 ms',
  ].join('\n');
  const sleepDs = parseGarminCsvText(sleepCsv, 'Schlaf.csv', refDate);
  const mergedCsv = mergeGarminDatasets(
    [stepsDs, sleepDs],
    'Schritte.csv + Schlaf.csv'
  );
  const dec2Merged = mergedCsv.days.find((d) => d.logDate === '2026-12-02');
  assert.ok(dec2Merged);
  assert.equal(dec2Merged.steps, 13449);
  assert.equal(dec2Merged.sleepDurationMinutes, 462);
  assert.equal(dec2Merged.bedtime, '23:15');
  assert.equal(dec2Merged.waketime, '06:57');
  assert.equal(dec2Merged.restingHrBpm, 52);
  assert.equal(dec2Merged.hrvMs, 61);

  // 4. Offizielles Garmin-Export-.zip (UDSFile_*.json + *_sleepData.json + Gewicht in Gramm)
  const zipWriter = new ZipWriter(new BlobWriter('application/zip'));
  await zipWriter.add(
    'DI_CONNECT/DI-Connect-Aggregator/UDSFile_2026-11-01_2026-12-13.json',
    new TextReader(
      JSON.stringify([
        {
          calendarDate: '2026-12-02',
          totalSteps: 13449,
          restingHeartRate: 51,
          sleepingSeconds: 25200,
        },
        {
          calendarDate: '2026-12-03',
          totalSteps: 11205,
          restingHeartRate: 50,
        },
      ])
    )
  );
  await zipWriter.add(
    'DI_CONNECT/DI-Connect-Wellness/2026-12_sleepData.json',
    new TextReader(
      JSON.stringify([
        {
          calendarDate: '2026-12-02',
          sleepStartTimestampLocal: '2026-12-01T23:10:00.0',
          sleepEndTimestampLocal: '2026-12-02T06:55:00.0',
          deepSleepSeconds: 5400,
          lightSleepSeconds: 16200,
          remSleepSeconds: 5400,
          awakeSleepSeconds: 900,
        },
      ])
    )
  );
  await zipWriter.add(
    'DI_CONNECT/DI-Connect-User/userBiometrics_2026.json',
    new TextReader(
      JSON.stringify([
        {
          calendarDate: '2026-12-02',
          weight: 104400, // Gramm -> 104,4 kg
          timestampGMT: '2026-12-02T07:12:00.0',
        },
      ])
    )
  );
  const zipBlob = await zipWriter.close();
  const zipDs = await parseGarminZipBlob(
    zipBlob,
    'garmin_export_2026.zip',
    refDate
  );

  const dec2Zip = zipDs.days.find((d) => d.logDate === '2026-12-02');
  assert.ok(dec2Zip);
  assert.equal(dec2Zip.steps, 13449);
  assert.equal(dec2Zip.sleepDurationMinutes, 450); // 90+270+90 min (ohne wach!)
  assert.equal(dec2Zip.bedtime, '23:10');
  assert.equal(dec2Zip.waketime, '06:55');
  assert.equal(dec2Zip.restingHrBpm, 51);
  assert.equal(dec2Zip.bodyweightKg, 104.4);
  assert.equal(dec2Zip.weighInTime, '07:12');

  // 5. SQLite-Integration: Garmin korrigiert ungenaue HC-Schritte (12.573 -> 13.449),
  // schützt manuelle & Xiaomi-CSV-Werte und wird nicht mehr von HC überschrieben!
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  db.run(SCHEMA_LATEST_SQL);
  seedDatabaseIfEmpty(db);

  // Ausgangslage am 02.12.: falscher Health-Connect-Wert 12.573 Schritte + manuelles Gewicht 103,8 kg
  applyAutomaticFieldUpdatesSync(
    db,
    '2026-12-02',
    'health_connect',
    { steps: 12573 },
    '2026-12-13T10:00:00'
  );
  saveManualDailyPatchSync(db, '2026-12-02', { bodyweightKg: 103.8 });

  // Am 03.12.: bereits exakter Xiaomi-CSV-Wert 11.999 Schritte
  applyAutomaticFieldUpdatesSync(
    db,
    '2026-12-03',
    'xiaomi_csv',
    { steps: 11999 },
    '2026-12-13T10:00:00'
  );

  const preview = buildGarminImportPreviewSync(db, zipDs);
  assert.equal(preview.replacedHcFieldCount, 1);
  // bodyweight_kg + automatisch mitgesetzte weigh_in_time sind beide manuell geschützt
  assert.equal(preview.protectedManualFieldCount, 2);
  assert.equal(preview.protectedXiaomiFieldCount, 1);

  const commit = commitGarminImportSync(db, zipDs, '2026-12-13T11:10:00');
  assert.equal(commit.daysUpdated, 2);

  const dec2After = readDailyLogSync(db, '2026-12-02');
  assert.equal(dec2After.steps, 13449);
  assert.equal(dec2After.fieldSources.steps, 'garmin_export');
  assert.equal(dec2After.bodyweightKg, 103.8); // Manuell geschützt!
  assert.equal(dec2After.fieldSources.bodyweight_kg, 'manual');
  assert.equal(dec2After.sleepDurationMinutes, 450);

  const dec3After = readDailyLogSync(db, '2026-12-03');
  assert.equal(dec3After.steps, 11999); // Xiaomi-CSV geschützt!
  assert.equal(dec3After.fieldSources.steps, 'xiaomi_csv');
  assert.equal(dec3After.restingHrBpm, 50); // Fehlender Ruhepuls ergänzt!

  // Nachfolgender Health-Connect-Sync darf die korrigierten Garmin-Schritte NICHT wieder kaputtmachen!
  applyAutomaticFieldUpdatesSync(
    db,
    '2026-12-02',
    'health_connect',
    { steps: 12573 },
    '2026-12-13T11:20:00'
  );
  const dec2AfterHc = readDailyLogSync(db, '2026-12-02');
  assert.equal(dec2AfterHc.steps, 13449);
  assert.equal(dec2AfterHc.fieldSources.steps, 'garmin_export');

  // Import-Protokoll zeigt den Lauf sauber als garmin_export an
  const batches = listImportBatchesSync(db, 10);
  assert.equal(batches.length, 1);
  assert.equal(batches[0].source, 'garmin_export');
  assert.equal(batches[0].fileName, 'garmin_export_2026.zip');

  console.log('ALL GARMIN EXPORT IMPORT TESTS PASSED');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
