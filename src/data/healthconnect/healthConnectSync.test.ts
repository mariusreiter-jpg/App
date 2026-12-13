/**
 * Automatisierte Unit-Tests für Schritt 8: Health Connect Sync (SPEC 3.7).
 * Ausführen mit: npx tsx src/data/healthconnect/healthConnectSync.test.ts
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import initSqlJs from 'sql.js';
import { SCHEMA_LATEST_SQL } from '../db/schema';
import { seedDatabaseIfEmpty } from '../db/seed';
import {
  applyAutomaticFieldUpdatesSync,
  readDailyLogSync,
  resetFieldToAutomaticSync,
  saveManualDailyPatchSync,
} from '../daily/dailyRepository';
import {
  aggregateHealthConnectRecords,
  DEFAULT_CARDIO_EXERCISE_TYPES,
  type RawHealthConnectPayload,
} from './healthConnectTypes';
import {
  clearHealthConnectTrackerValuesSync,
  mergeRawHcInspectionWithDbSync,
  readCardioExerciseTypesSync,
  readLastHealthConnectSyncSync,
  saveCardioExerciseTypesSync,
  syncHealthConnectPayloadSync,
} from './healthConnectRepository';

async function createInMemorySeededDb() {
  const wasmPath = path.resolve(process.cwd(), 'public/sql-wasm.wasm');
  const wasmBuf = fs.readFileSync(wasmPath);
  const wasmBinary = wasmBuf.buffer.slice(
    wasmBuf.byteOffset,
    wasmBuf.byteOffset + wasmBuf.byteLength
  );
  const SQL = await initSqlJs({ wasmBinary });
  const db = new SQL.Database();
  db.run('PRAGMA foreign_keys = ON;');
  db.run(SCHEMA_LATEST_SQL);
  seedDatabaseIfEmpty(db);
  return db;
}

async function runTests() {
  const db = await createInMemorySeededDb();

  // 1. Standard-Cardio-Typen aus app_settings prüfen (Krafttraining NICHT enthalten)
  const initialCardio = readCardioExerciseTypesSync(db);
  assert.ok(initialCardio.includes('BIKING'), 'BIKING sollte Standard sein');
  assert.ok(initialCardio.includes('ELLIPTICAL'), 'ELLIPTICAL sollte Standard sein');
  assert.ok(
    !initialCardio.includes('STRENGTH_TRAINING'),
    'STRENGTH_TRAINING darf standardmäßig NICHT als Cardio zählen'
  );

  // 2. Reine Aggregationslogik testen: Schritte-Summe, Hauptschlaf vs. Nap, Cardio-Filter, RHR & HRV-Plausibilität
  const payload: RawHealthConnectPayload = {
    syncedAtIso: '2026-05-16T08:15:00+02:00',
    timeZone: 'Europe/Berlin',
    steps: [
      {
        startTimeIso: '2026-05-16T07:00:00+02:00',
        endTimeIso: '2026-05-16T12:00:00+02:00',
        count: 5400,
      },
      {
        startTimeIso: '2026-05-16T12:00:00+02:00',
        endTimeIso: '2026-05-16T20:00:00+02:00',
        count: 9100,
      },
    ],
    sleepSessions: [
      {
        // Hauptschlaf (7h 30m = 450 min, Aufwachdatum 2026-05-16)
        id: 'sleep-main',
        startTimeIso: '2026-05-15T23:00:00+02:00',
        endTimeIso: '2026-05-16T06:30:00+02:00',
      },
      {
        // Kürzeres Nickerchen am selben Aufwachdatum -> muss ignoriert werden
        id: 'sleep-nap',
        startTimeIso: '2026-05-16T13:00:00+02:00',
        endTimeIso: '2026-05-16T13:40:00+02:00',
      },
    ],
    exerciseSessions: [
      {
        id: 'ex-1',
        exerciseType: 'BIKING_STATIONARY',
        title: 'Ergometer morgens',
        startTimeIso: '2026-05-16T07:10:00+02:00',
        endTimeIso: '2026-05-16T07:35:00+02:00',
        sourceApp: 'Mi Fitness',
      },
      {
        id: 'ex-2',
        exerciseType: 'ELLIPTICAL',
        title: 'Crosstrainer abends',
        startTimeIso: '2026-05-16T18:00:00+02:00',
        endTimeIso: '2026-05-16T18:15:00+02:00',
        sourceApp: 'Mi Fitness',
      },
      {
        id: 'ex-3',
        exerciseType: 'STRENGTH_TRAINING',
        title: 'Push A (Band)',
        startTimeIso: '2026-05-16T16:00:00+02:00',
        endTimeIso: '2026-05-16T17:10:00+02:00',
        sourceApp: 'Mi Fitness',
      },
    ],
    restingHeartRates: [
      { timeIso: '2026-05-16T06:35:00+02:00', beatsPerMinute: 55 },
      { timeIso: '2026-05-16T06:50:00+02:00', beatsPerMinute: 57 },
    ],
    hrvRecords: [
      { timeIso: '2026-05-16T06:15:00+02:00', heartRateVariabilityMillis: 51.4 },
      // Unplausibler Ausreißer (> 250 ms) muss verworfen werden
      { timeIso: '2026-05-16T06:20:00+02:00', heartRateVariabilityMillis: 999 },
    ],
    nutritionRecords: [
      {
        startTimeIso: '2026-05-16T08:00:00+02:00',
        endTimeIso: '2026-05-16T08:25:00+02:00',
        energyKcal: 780,
        proteinG: 58,
        carbsG: 84,
        fatG: 22,
      },
      {
        startTimeIso: '2026-05-16T13:15:00+02:00',
        endTimeIso: '2026-05-16T13:45:00+02:00',
        energyKcal: 1120,
        proteinG: 72,
        carbsG: 136,
        fatG: 28,
      },
    ],
  };

  const agg = aggregateHealthConnectRecords(
    payload,
    new Set(DEFAULT_CARDIO_EXERCISE_TYPES)
  );
  assert.equal(agg.days.length, 1);
  assert.equal(agg.sleepNapsIgnored, 1);
  assert.equal(agg.recordsRejected, 1, 'Unplausibler HRV-Ausreißer muss verworfen werden');
  const dayAgg = agg.days[0];
  assert.equal(dayAgg.logDate, '2026-05-16');
  assert.equal(dayAgg.steps, 14500, 'Schritte müssen Tagessumme sein (5400 + 9100)');
  assert.equal(dayAgg.sleepDurationMinutes, 450, 'Hauptschlaf muss 450 Min sein');
  assert.equal(dayAgg.bedtime, '23:00');
  assert.equal(dayAgg.waketime, '06:30');
  assert.equal(dayAgg.cardioMinutes, 40, 'Cardio = 25 + 15 Min, Krafttraining (70 Min) darf nicht zählen');
  assert.equal(dayAgg.exerciseSessions.length, 3, 'Alle 3 einzelnen Sessions müssen sichtbar bleiben');
  assert.equal(dayAgg.restingHrBpm, 56);
  assert.equal(dayAgg.hrvMs, 51.4);
  assert.equal(dayAgg.caloriesKcal, 1900, 'Gegessene Kalorien müssen Tagessumme sein (780 + 1120)');
  assert.equal(dayAgg.proteinG, 130, 'Gegessenes Eiweiß muss Tagessumme sein (58 + 72)');
  assert.equal(dayAgg.carbsG, 220, 'Gegessene Carbs müssen Tagessumme sein (84 + 136)');
  assert.equal(dayAgg.fatG, 50, 'Gegessenes Fett muss Tagessumme sein (22 + 28)');

  // 3. Schutz manueller Werte (Schritte & gegessene Kalorien) vor Health-Connect-Sync prüfen
  saveManualDailyPatchSync(
    db,
    '2026-05-16',
    { steps: 16000, caloriesKcal: 2050 },
    '07:00'
  );

  const syncRes = syncHealthConnectPayloadSync(
    db,
    payload,
    'Health Connect Testlauf'
  );
  assert.equal(syncRes.daysTouched, 1);
  assert.equal(syncRes.protectedManualFields, 2, 'Manuelle Schritte & Kalorien müssen geschützt bleiben');
  assert.equal(syncRes.exerciseSessionsStored, 3);
  assert.equal(syncRes.nutritionDaysCount, 1);

  const savedLog = readDailyLogSync(db, '2026-05-16');
  assert.equal(savedLog.steps, 16000, 'Manuelle Schritte dürfen NICHT überschrieben werden');
  assert.equal(savedLog.fieldSources.steps, 'manual');
  assert.equal(savedLog.autoCache.steps?.value, 14500, 'HC-Wert liegt im Auto-Cache für Reset bereit');
  assert.equal(savedLog.caloriesKcal, 2050, 'Manuelle gegessene Kalorien dürfen NICHT überschrieben werden');
  assert.equal(savedLog.fieldSources.calories_kcal, 'manual');
  assert.equal(savedLog.autoCache.calories_kcal?.value, 1900, 'HC-Kalorien liegen im Auto-Cache bereit');
  assert.equal(savedLog.proteinG, 130);
  assert.equal(savedLog.carbsG, 220);
  assert.equal(savedLog.fatG, 50);
  assert.equal(savedLog.fieldSources.protein_g, 'health_connect');
  assert.equal(savedLog.cardioMinutes, 40);
  assert.equal(savedLog.fieldSources.cardio_minutes, 'health_connect');
  assert.equal(savedLog.hcExerciseSessions.length, 3);
  assert.equal(savedLog.sleepDurationMinutes, 450);
  assert.equal(savedLog.hcLastSyncedAt, '2026-05-16T08:15:00+02:00');

  // 4. „Zurück auf automatisch“ stellt HC-Schritte (14500) & HC-Kalorien (1900) wieder her
  const resetLog = resetFieldToAutomaticSync(db, '2026-05-16', 'steps');
  assert.equal(resetLog.steps, 14500);
  assert.equal(resetLog.fieldSources.steps, 'health_connect');
  const resetKcalLog = resetFieldToAutomaticSync(
    db,
    '2026-05-16',
    'calories_kcal'
  );
  assert.equal(resetKcalLog.caloriesKcal, 1900);
  assert.equal(resetKcalLog.fieldSources.calories_kcal, 'health_connect');

  // 5. Cardio-Filter in Einstellungen ändern -> bestehende HC-Tage sofort neu berechnen
  // Nur BIKING_STATIONARY anhaken -> ELLIPTICAL (15 min) fällt weg, Cardio sinkt von 40 auf 25 min
  const recalcRes = saveCardioExerciseTypesSync(db, ['BIKING_STATIONARY']);
  assert.equal(recalcRes.recalculatedDays, 1);
  const afterFilterLog = readDailyLogSync(db, '2026-05-16');
  assert.equal(afterFilterLog.cardioMinutes, 25, 'Cardio muss auf 25 Min neu berechnet sein');
  assert.equal(
    afterFilterLog.hcExerciseSessions.filter((s) => s.countedAsCardio).length,
    1
  );

  // Manuelle Cardio-Minuten dürfen beim Filterwechsel NICHT überschrieben werden
  saveManualDailyPatchSync(db, '2026-05-16', { cardioMinutes: 99 }, '09:00');
  saveCardioExerciseTypesSync(db, ['BIKING_STATIONARY', 'ELLIPTICAL']);
  const manualProtectedLog = readDailyLogSync(db, '2026-05-16');
  assert.equal(
    manualProtectedLog.cardioMinutes,
    99,
    'Manuelles Cardio darf beim Ändern der Cardio-Filter nicht überschrieben werden'
  );
  assert.equal(manualProtectedLog.autoCache.cardio_minutes?.value, 40);

  // 6. Sync-Protokoll in import_batches prüfen
  const lastSync = readLastHealthConnectSyncSync(db);
  assert.equal(lastSync.lastSyncedAtIso, '2026-05-16T08:15:00+02:00');
  assert.ok(lastSync.lastSyncSummaryNote?.includes('1 Tage synchronisiert'));

  // 7. Segmentierter Schlaf (z. B. Garmin / Google Fit mit 10–40-Min.-Einzelblöcken + Mitternachtsübergang + Wachphasen)
  const segmentedPayload: RawHealthConnectPayload = {
    syncedAtIso: '2026-11-28T08:00:00+01:00',
    timeZone: 'Europe/Berlin',
    steps: [],
    exerciseSessions: [],
    sleepSessions: [
      // Vor Mitternacht (23:20–23:55 = 35 min)
      {
        id: 'seg-1',
        sourceApp: 'com.garmin.android.apps.connectmobile',
        startTimeIso: '2026-11-27T23:20:00+01:00',
        endTimeIso: '2026-11-27T23:55:00+01:00',
      },
      // Reiner Wachblock (23:55–00:05 = 10 min awake -> darf nicht als Schlaf zählen)
      {
        id: 'seg-awake',
        sourceApp: 'com.garmin.android.apps.connectmobile',
        startTimeIso: '2026-11-27T23:55:00+01:00',
        endTimeIso: '2026-11-28T00:05:00+01:00',
        stages: [
          {
            startTimeIso: '2026-11-27T23:55:00+01:00',
            endTimeIso: '2026-11-28T00:05:00+01:00',
            stage: 'awake',
          },
        ],
      },
      // Nach Mitternacht (00:05–03:25 = 200 min, 03:40–07:00 = 200 min -> gesamt 35 + 200 + 200 = 435 min)
      {
        id: 'seg-2',
        sourceApp: 'com.garmin.android.apps.connectmobile',
        startTimeIso: '2026-11-28T00:05:00+01:00',
        endTimeIso: '2026-11-28T03:25:00+01:00',
      },
      {
        id: 'seg-3',
        sourceApp: 'com.garmin.android.apps.connectmobile',
        startTimeIso: '2026-11-28T03:40:00+01:00',
        endTimeIso: '2026-11-28T07:00:00+01:00',
      },
      // Isoliertes 15-Min.-Fragment an anderem Tag -> muss verworfen werden (< 60 Min.)
      {
        id: 'seg-noise',
        sourceApp: 'com.google.android.apps.fitness',
        startTimeIso: '2026-11-26T14:00:00+01:00',
        endTimeIso: '2026-11-26T14:15:00+01:00',
      },
    ],
  };
  const segAgg = aggregateHealthConnectRecords(
    segmentedPayload,
    new Set(DEFAULT_CARDIO_EXERCISE_TYPES)
  );
  assert.equal(segAgg.days.length, 1, 'Nur die zusammengesetzte Nacht am 28.11., kein 35-Min.-Geist am 27.11. und kein 15-Min.-Rauschen am 26.11.');
  assert.equal(segAgg.days[0].logDate, '2026-11-28');
  assert.equal(segAgg.days[0].sleepDurationMinutes, 435, '35 + 200 + 200 = 435 Min. (ohne 10-Min.-Wachphase)');
  assert.equal(segAgg.days[0].bedtime, '23:20');
  assert.equal(segAgg.days[0].waketime, '07:00');

  // 8. Auto-Bereinigung alter kaputter HC-Schlaffragmente (< 60 Min.) + Reset schützt Manuell & Xiaomi-CSV
  applyAutomaticFieldUpdatesSync(db, '2026-11-25', 'health_connect', {
    sleep_duration_minutes: 10,
    bedtime: '02:00',
    waketime: '02:10',
  });
  applyAutomaticFieldUpdatesSync(db, '2026-12-05', 'xiaomi_csv', {
    sleep_duration_minutes: 579,
    steps: 17457,
  });
  syncHealthConnectPayloadSync(db, segmentedPayload, 'HC Segment-Test');
  assert.equal(
    readDailyLogSync(db, '2026-11-25').sleepDurationMinutes,
    null,
    'Altes kaputtes 10-Min.-HC-Fragment muss automatisch bereinigt werden'
  );
  assert.equal(
    readDailyLogSync(db, '2026-11-28').sleepDurationMinutes,
    435
  );
  assert.equal(
    readDailyLogSync(db, '2026-12-05').sleepDurationMinutes,
    579,
    'Xiaomi-CSV-Nacht muss unangetastet bleiben'
  );

  // HC-Reset entfernt nur health_connect-Tracker-Werte, niemals xiaomi_csv oder manual
  clearHealthConnectTrackerValuesSync(db);
  assert.equal(readDailyLogSync(db, '2026-11-28').sleepDurationMinutes, null);
  assert.equal(readDailyLogSync(db, '2026-12-05').sleepDurationMinutes, 579);
  assert.equal(readDailyLogSync(db, '2026-12-05').steps, 17457);
  assert.equal(readDailyLogSync(db, '2026-05-16').cardioMinutes, 99);

  // 9. Multi-App-Schritte (Garmin + Google Fit am selben Tag -> keine Doppelzählung; Garmin & Xiaomi an getrennten Tagen -> beide erhalten)
  const multiAppStepsPayload: RawHealthConnectPayload = {
    syncedAtIso: '2026-12-06T09:00:00+01:00',
    timeZone: 'Europe/Berlin',
    exerciseSessions: [],
    sleepSessions: [],
    steps: [
      // 04.12.: Garmin (4000 + 6500 = 10500) + Google Fit (9800) -> muss 10500 sein (NICHT 20300!)
      {
        startTimeIso: '2026-12-04T08:00:00+01:00',
        endTimeIso: '2026-12-04T12:00:00+01:00',
        count: 4000,
        sourceApp: 'com.garmin.android.apps.connectmobile',
      },
      {
        startTimeIso: '2026-12-04T12:00:00+01:00',
        endTimeIso: '2026-12-04T20:00:00+01:00',
        count: 6500,
        sourceApp: 'com.garmin.android.apps.connectmobile',
      },
      {
        startTimeIso: '2026-12-04T08:00:00+01:00',
        endTimeIso: '2026-12-04T20:00:00+01:00',
        count: 9800,
        sourceApp: 'com.google.android.apps.fitness',
      },
      // 06.12.: Mi Fitness (12400)
      {
        startTimeIso: '2026-12-06T07:00:00+01:00',
        endTimeIso: '2026-12-06T21:00:00+01:00',
        count: 12400,
        sourceApp: 'com.xiaomi.wearable',
      },
    ],
  };
  const multiAgg = aggregateHealthConnectRecords(
    multiAppStepsPayload,
    new Set(DEFAULT_CARDIO_EXERCISE_TYPES)
  );
  assert.equal(multiAgg.days.length, 2);
  assert.equal(multiAgg.days[0].logDate, '2026-12-04');
  assert.equal(multiAgg.days[0].steps, 10500, 'Garmin & Google Fit dürfen nicht zusammenaddiert werden');
  assert.equal(multiAgg.days[1].logDate, '2026-12-06');
  assert.equal(multiAgg.days[1].steps, 12400, 'Mi Fitness Tag muss ebenfalls erhalten bleiben');

  // 10. UTC-Instant für lokales Mitternachts-Fenster (Europe/Berlin) + Rohdaten-Inspektion gegen SQLite
  const utcDayPayload: RawHealthConnectPayload = {
    syncedAtIso: '2026-12-07T08:00:00+01:00',
    timeZone: 'Europe/Berlin',
    steps: [
      {
        // 2026-12-02 00:00:00+01:00 == 2026-12-01T23:00:00Z
        startTimeIso: '2026-12-01T23:00:00Z',
        endTimeIso: '2026-12-02T23:00:00Z',
        count: 13449,
      },
    ],
    sleepSessions: [],
    exerciseSessions: [],
  };
  syncHealthConnectPayloadSync(db, utcDayPayload, 'HC UTC-Mitternacht-Test');
  const dec2Log = readDailyLogSync(db, '2026-12-02');
  assert.equal(
    dec2Log.steps,
    13449,
    '2026-12-01T23:00:00Z muss exakt auf 2026-12-02 (Europe/Berlin) abgebildet werden'
  );
  assert.equal(dec2Log.fieldSources.steps, 'health_connect');

  const inspected = mergeRawHcInspectionWithDbSync(db, [
    {
      dateIso: '2026-12-02',
      allAppsSteps: 13449,
      apps: [
        {
          packageName: 'com.garmin.android.apps.connectmobile',
          label: 'Garmin Connect',
          aggregatedSteps: 13449,
          rawStepsSum: 13449,
          rawRecordCount: 18,
          firstStepTime: '06:15',
          lastStepTime: '23:40',
          zoneOffsets: ['+01:00'],
          sleepMinutes: 0,
          sleepRecordCount: 0,
        },
      ],
    },
    {
      dateIso: '2026-12-05',
      allAppsSteps: 16200,
      apps: [],
    },
  ]);
  assert.equal(inspected.length, 2);
  assert.equal(inspected[0].storedSteps, 13449);
  assert.equal(inspected[0].storedStepsSource, 'health_connect');
  assert.equal(inspected[1].storedSteps, 17457);
  assert.equal(inspected[1].storedStepsSource, 'xiaomi_csv');

  // 11. Körpergewicht aus Health Connect (Withings-Waage): Morgengewicht gewinnt vor Abendmessung, manuell geschützt
  const withingsPayload: RawHealthConnectPayload = {
    syncedAtIso: '2026-12-08T08:00:00+01:00',
    timeZone: 'Europe/Berlin',
    steps: [],
    sleepSessions: [],
    exerciseSessions: [],
    weightRecords: [
      // Morgendliche Doppelmessung innerhalb 30 Min -> stabilere 2. Messung (88,3 kg um 06:54) gewinnt
      {
        timeIso: '2026-12-08T06:50:00+01:00',
        weightKg: 88.5,
        sourceApp: 'com.withings.wiscale2',
      },
      {
        timeIso: '2026-12-08T06:54:00+01:00',
        weightKg: 88.34,
        sourceApp: 'com.withings.wiscale2',
      },
      // Abendmessung -> darf Morgengewicht nicht verdrängen
      {
        timeIso: '2026-12-08T21:10:00+01:00',
        weightKg: 90.1,
        sourceApp: 'com.withings.wiscale2',
      },
      // Unplausibler Wert -> verwerfen
      {
        timeIso: '2026-12-08T07:00:00+01:00',
        weightKg: 5,
        sourceApp: 'com.withings.wiscale2',
      },
    ],
  };
  const wtSync = syncHealthConnectPayloadSync(db, withingsPayload, 'Withings Test');
  assert.equal(wtSync.weightDaysCount, 1);
  assert.equal(wtSync.recordsRejected, 1);
  const wtLog = readDailyLogSync(db, '2026-12-08');
  assert.equal(wtLog.bodyweightKg, 88.3);
  assert.equal(wtLog.weighInTime, '06:54');
  assert.equal(wtLog.fieldSources.bodyweight_kg, 'health_connect');

  // Manuelles Gewicht wird nicht überschrieben, Reset stellt Withings-Gewicht wieder her
  saveManualDailyPatchSync(db, '2026-12-08', { bodyweightKg: 87.9 }, '07:10');
  syncHealthConnectPayloadSync(db, withingsPayload, 'Withings Test 2');
  assert.equal(readDailyLogSync(db, '2026-12-08').bodyweightKg, 87.9);
  const wtReset = resetFieldToAutomaticSync(db, '2026-12-08', 'bodyweight_kg');
  assert.equal(wtReset.bodyweightKg, 88.3);
  assert.equal(wtReset.fieldSources.bodyweight_kg, 'health_connect');

  // 12. Fremdschlüssel-Integrität prüfen
  const fkCheck = db.exec('PRAGMA foreign_key_check;');
  assert.equal(fkCheck.length, 0, 'Keine Fremdschlüssel-Verletzungen');

  db.close();
  console.log(
    JSON.stringify({
      passed: true,
      stepsSum: dayAgg.steps,
      mainSleepMin: dayAgg.sleepDurationMinutes,
      cardioMinDefault: dayAgg.cardioMinutes,
      cardioMinAfterFilter: afterFilterLog.cardioMinutes,
      sessionsStored: savedLog.hcExerciseSessions.length,
      manualProtected: true,
    })
  );
}

runTests().catch((err) => {
  console.error('Health Connect Unit-Tests fehlgeschlagen:', err);
  process.exit(1);
});
