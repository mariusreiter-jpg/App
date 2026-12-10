import type { Database } from 'sql.js';
import {
  getLocalSqliteDb,
  persistLocalSqliteDb,
} from '../db/sqliteDatabase';
import { buildExerciseDisplayName } from '../db/seed';
import {
  createEmptyDailyLog,
  parseFieldSourcesJson,
  type DailyLogRecord,
  type GlucoseUnit,
  type LinkedDayWorkoutSummary,
  type SorenessValue,
} from '../daily/types';
import {
  computeWeeklySummary,
  getProgramWeekWindow,
  type ProgramWeekReport,
} from '../daily/weekAggregator';
import {
  formatExportDate,
  getColumnDefinition,
  getDailyCellValue,
  getWeeklySummaryCellValue,
  parseExportColumnsJson,
  type DailyExportColumnKey,
  type ExportColumnPreference,
  type ExportDateFormat,
} from './exportColumns';
import {
  buildGermanCsv,
  buildXlsxWorkbook,
  type XlsxRowSpec,
} from './xlsxBuilder';
import { formatDecimalDe, formatIsoDateDe } from '../../ui/format/deFormat';

export interface ExportSettings {
  columns: ExportColumnPreference[];
  dateFormat: ExportDateFormat;
  glucoseUnit: GlucoseUnit;
  programName: string;
  programStartDate: string;
}

export interface TrainingSetExportRow {
  workoutDate: string;
  workoutTitle: string;
  blockName: string;
  exerciseDisplayName: string;
  setupLabel: string;
  sideLabel: string;
  setTypeLabel: string;
  loadKg: number;
  addedWeightKg: number;
  repsFull: number;
  repsPartials: number;
  effortText: string;
  tempo: string;
  restSeconds: number | null;
  intensityTechnique: string;
}

export interface ExportStatsSummary {
  dailyLogsCount: number;
  weeksCount: number;
  trainingSetsCount: number;
  visibleColumnsCount: number;
}

const SIDE_LABELS: Record<string, string> = {
  both: 'Beidseitig',
  left: 'Links',
  right: 'Rechts',
};

const SET_TYPE_LABELS: Record<string, string> = {
  warmup: 'Warmup',
  feeder: 'Feeder',
  working: 'Arbeitssatz',
  top_set: 'Top-Set',
  backoff: 'Backoff',
};

export function readExportSettingsSync(db: Database): ExportSettings {
  const sRes = db.exec(
    'SELECT export_columns_json, export_date_format, glucose_unit FROM app_settings WHERE id = 1 LIMIT 1'
  );
  const sRow = sRes[0]?.values[0];
  const columns = parseExportColumnsJson(
    sRow?.[0] !== null && sRow?.[0] !== undefined ? String(sRow[0]) : null
  );
  const dateFormat: ExportDateFormat =
    sRow?.[1] === 'de' ? 'de' : 'sheet';
  const glucoseUnit: GlucoseUnit =
    sRow?.[2] === 'mg/dL' ? 'mg/dL' : 'mmol/L';

  let progRes = db.exec(
    'SELECT name, start_date FROM programs WHERE is_active = 1 ORDER BY id ASC LIMIT 1'
  );
  if (!progRes[0]?.values[0]) {
    progRes = db.exec(
      'SELECT name, start_date FROM programs ORDER BY id ASC LIMIT 1'
    );
  }
  const programName = progRes[0]?.values[0]?.[0]
    ? String(progRes[0].values[0][0])
    : 'Diät';
  const programStartDate = progRes[0]?.values[0]?.[1]
    ? String(progRes[0].values[0][1])
    : '2026-05-15';

  return {
    columns,
    dateFormat,
    glucoseUnit,
    programName,
    programStartDate,
  };
}

export async function getExportSettings(): Promise<ExportSettings> {
  const db = await getLocalSqliteDb();
  return readExportSettingsSync(db);
}

export async function saveExportColumns(
  columns: ExportColumnPreference[]
): Promise<ExportSettings> {
  const db = await getLocalSqliteDb();
  db.run('UPDATE app_settings SET export_columns_json = ? WHERE id = 1', [
    JSON.stringify(columns),
  ]);
  await persistLocalSqliteDb();
  return readExportSettingsSync(db);
}

export async function saveExportDateFormat(
  dateFormat: ExportDateFormat
): Promise<ExportSettings> {
  if (dateFormat !== 'sheet' && dateFormat !== 'de') {
    throw new Error('Ungültiges Export-Datumsformat.');
  }
  const db = await getLocalSqliteDb();
  db.run('UPDATE app_settings SET export_date_format = ? WHERE id = 1', [
    dateFormat,
  ]);
  await persistLocalSqliteDb();
  return readExportSettingsSync(db);
}

export function readAllDailyLogsForExportSync(db: Database): DailyLogRecord[] {
  const workoutRes = db.exec(`
    SELECT
      dl.log_date,
      w.id,
      w.title,
      w.strength_performance_rating,
      w.workout_notes,
      w.finished_at
    FROM workouts w
    JOIN daily_logs dl ON dl.id = w.daily_log_id
    ORDER BY dl.log_date ASC, w.id ASC
  `);

  const workoutsByDate = new Map<string, LinkedDayWorkoutSummary[]>();
  for (const row of workoutRes[0]?.values ?? []) {
    const d = String(row[0]);
    const list = workoutsByDate.get(d) ?? [];
    list.push({
      id: Number(row[1]),
      title: String(row[2]),
      strengthPerformanceRating:
        row[3] !== null && row[3] !== undefined ? Number(row[3]) : null,
      workoutNotes: row[4] ? String(row[4]) : null,
      finishedAt: row[5] ? String(row[5]) : null,
    });
    workoutsByDate.set(d, list);
  }

  const res = db.exec(`
    SELECT
      id, log_date, bodyweight_kg, weigh_in_time, hunger_score,
      cravings_text, off_plan_meals_text, digestion_issues_text,
      steps, cardio_minutes, sleep_duration_minutes, sleep_quality_score,
      bedtime, waketime, energy_score, mood_score, stress_score,
      recovery_score, soreness, resting_hr_bpm, hrv_ms,
      bp_systolic, bp_diastolic, blood_glucose,
      field_sources_json, hc_last_synced_at,
      calories_kcal, protein_g, carbs_g, fat_g
    FROM daily_logs
    ORDER BY log_date ASC
  `);

  return (res[0]?.values ?? []).map((row) => {
    const logDate = String(row[1]);
    const parsedSources = parseFieldSourcesJson(
      row[24] !== null && row[24] !== undefined ? String(row[24]) : null
    );
    return {
      id: Number(row[0]),
      logDate,
      bodyweightKg:
        row[2] !== null && row[2] !== undefined ? Number(row[2]) : null,
      weighInTime: row[3] ? String(row[3]) : null,
      hungerScore:
        row[4] !== null && row[4] !== undefined ? Number(row[4]) : null,
      cravingsText: row[5] ? String(row[5]) : null,
      offPlanMealsText: row[6] ? String(row[6]) : null,
      digestionIssuesText: row[7] ? String(row[7]) : null,
      steps: row[8] !== null && row[8] !== undefined ? Number(row[8]) : null,
      cardioMinutes:
        row[9] !== null && row[9] !== undefined ? Number(row[9]) : null,
      sleepDurationMinutes:
        row[10] !== null && row[10] !== undefined ? Number(row[10]) : null,
      sleepQualityScore:
        row[11] !== null && row[11] !== undefined ? Number(row[11]) : null,
      bedtime: row[12] ? String(row[12]) : null,
      waketime: row[13] ? String(row[13]) : null,
      energyScore:
        row[14] !== null && row[14] !== undefined ? Number(row[14]) : null,
      moodScore:
        row[15] !== null && row[15] !== undefined ? Number(row[15]) : null,
      stressScore:
        row[16] !== null && row[16] !== undefined ? Number(row[16]) : null,
      recoveryScore:
        row[17] !== null && row[17] !== undefined ? Number(row[17]) : null,
      soreness:
        row[18] === 'Ja' || row[18] === 'Nein'
          ? (row[18] as SorenessValue)
          : null,
      restingHrBpm:
        row[19] !== null && row[19] !== undefined ? Number(row[19]) : null,
      hrvMs: row[20] !== null && row[20] !== undefined ? Number(row[20]) : null,
      bpSystolic:
        row[21] !== null && row[21] !== undefined ? Number(row[21]) : null,
      bpDiastolic:
        row[22] !== null && row[22] !== undefined ? Number(row[22]) : null,
      bloodGlucose:
        row[23] !== null && row[23] !== undefined ? Number(row[23]) : null,
      caloriesKcal:
        row[26] !== null && row[26] !== undefined ? Number(row[26]) : null,
      proteinG:
        row[27] !== null && row[27] !== undefined ? Number(row[27]) : null,
      carbsG:
        row[28] !== null && row[28] !== undefined ? Number(row[28]) : null,
      fatG: row[29] !== null && row[29] !== undefined ? Number(row[29]) : null,
      fieldSources: parsedSources.sources,
      autoCache: parsedSources.autoCache,
      hcExerciseSessions: parsedSources.hcExerciseSessions,
      hcLastSyncedAt: row[25] ? String(row[25]) : null,
      workouts: workoutsByDate.get(logDate) ?? [],
    };
  });
}

export function groupLogsIntoProgramWeeks(
  logs: ReadonlyArray<DailyLogRecord>,
  programStartDate: string
): ProgramWeekReport[] {
  if (logs.length === 0) return [];
  const logByDate = new Map(logs.map((l) => [l.logDate, l]));
  const weekBuckets = new Map<number, ReturnType<typeof getProgramWeekWindow>>();

  for (const log of logs) {
    const win = getProgramWeekWindow(programStartDate, log.logDate);
    if (!weekBuckets.has(win.weekOffset)) {
      weekBuckets.set(win.weekOffset, win);
    }
  }

  const sortedOffsets = Array.from(weekBuckets.keys()).sort((a, b) => a - b);
  return sortedOffsets.map((offset) => {
    const win = weekBuckets.get(offset)!;
    const days = win.dates.map((iso) => logByDate.get(iso) ?? createEmptyDailyLog(iso));
    const summary = computeWeeklySummary(days);
    return { window: win, days, summary };
  });
}

export function readTrainingSetsForExportSync(
  db: Database
): TrainingSetExportRow[] {
  const res = db.exec(`
    SELECT
      w.workout_date,
      w.title,
      wt.name AS block_name,
      e.movement,
      e.equipment,
      e.load_type,
      e.bench_angle,
      e.body_position,
      e.cable_height,
      e.variant_note,
      e.display_name,
      es.version,
      es.setup_label,
      ws.side,
      ws.set_type,
      ws.load_kg,
      ws.added_weight_kg,
      ws.reps_full,
      ws.reps_partials,
      ws.effort_type,
      ws.effort_value,
      ws.tempo,
      ws.rest_seconds,
      ws.intensity_technique
    FROM workout_sets ws
    JOIN workouts w ON w.id = ws.workout_id
    JOIN exercise_setups es ON es.id = ws.setup_id
    JOIN exercises e ON e.id = es.exercise_id
    LEFT JOIN template_items ti ON ti.id = ws.template_item_id
    LEFT JOIN workout_templates wt ON wt.id = ti.template_id
    ORDER BY w.workout_date ASC, w.id ASC, ws.set_order ASC, ws.id ASC
  `);

  return (res[0]?.values ?? []).map((row) => {
    const exerciseDisplayName = buildExerciseDisplayName({
      movement: String(row[3]),
      equipment: String(row[4]),
      load_type: String(row[5]),
      bench_angle: row[6] ? String(row[6]) : null,
      body_position: row[7] ? String(row[7]) : null,
      cable_height: row[8] ? String(row[8]) : null,
      variant_note: row[9] ? String(row[9]) : null,
      display_name: row[10] ? String(row[10]) : null,
    });
    const version = Number(row[11] ?? 1);
    const setupLabelRaw = row[12] ? String(row[12]) : null;
    const setupLabel = setupLabelRaw ? `v${version} · ${setupLabelRaw}` : `v${version}`;
    const effortType = String(row[19] ?? 'RIR');
    const effortVal =
      row[20] !== null && row[20] !== undefined ? Number(row[20]) : null;
    const effortText =
      effortVal !== null ? `${effortType} ${formatDecimalDe(effortVal, 1)}` : '';

    return {
      workoutDate: String(row[0]),
      workoutTitle: String(row[1]),
      blockName: row[2] ? String(row[2]) : '-',
      exerciseDisplayName,
      setupLabel,
      sideLabel: SIDE_LABELS[String(row[13])] ?? String(row[13]),
      setTypeLabel: SET_TYPE_LABELS[String(row[14])] ?? String(row[14]),
      loadKg: Number(row[15] ?? 0),
      addedWeightKg: Number(row[16] ?? 0),
      repsFull: Number(row[17] ?? 0),
      repsPartials: Number(row[18] ?? 0),
      effortText,
      tempo: row[21] ? String(row[21]) : '',
      restSeconds:
        row[22] !== null && row[22] !== undefined ? Number(row[22]) : null,
      intensityTechnique: row[23] ? String(row[23]) : '',
    };
  });
}

/**
 * Baut den Daily-Tracker-Export (.xlsx mit Reitern „Täglich“ und „Wochen“ + CSV).
 */
export function buildDailyTrackerExportArtifacts(params: {
  logs: ReadonlyArray<DailyLogRecord>;
  settings: ExportSettings;
}): {
  xlsxBytes: Uint8Array;
  dailyCsv: string;
  weeklyCsv: string;
  visibleColumns: DailyExportColumnKey[];
  weeks: ProgramWeekReport[];
} {
  const visiblePrefs = params.settings.columns.filter((c) => c.visible);
  const activeKeys: DailyExportColumnKey[] =
    visiblePrefs.length > 0
      ? visiblePrefs.map((c) => c.key)
      : ['log_date'];

  const defs = activeKeys.map((k) =>
    getColumnDefinition(k, params.settings.glucoseUnit)
  );
  const headers = defs.map((d) => d.header);
  const widths = defs.map((d) => d.width);

  // Reiter 1: „Täglich“ (flache Liste, eine Zeile pro Tag)
  const dailyXlsxRows: XlsxRowSpec[] = [{ values: headers, style: 'header' }];
  const dailyCsvRows: string[][] = [];

  for (const log of params.logs) {
    const cells = activeKeys.map((k) =>
      getDailyCellValue(log, k, params.settings.dateFormat)
    );
    dailyXlsxRows.push({
      values: cells.map((c) => c.xlsxValue),
      style: 'normal',
    });
    dailyCsvRows.push(cells.map((c) => c.csvText));
  }

  // Reiter 2: „Wochen“ (Wochenblöcke Fr–Do + Zeile DURCHSCHNITT)
  const weeks = groupLogsIntoProgramWeeks(
    params.logs,
    params.settings.programStartDate
  );
  const weeklyXlsxRows: XlsxRowSpec[] = [{ values: headers, style: 'header' }];
  const weeklyCsvRows: string[][] = [];

  weeks.forEach((week, idx) => {
    const label =
      week.window.weekNumber >= 1
        ? `WOCHE ${week.window.weekNumber} (${formatIsoDateDe(
            week.window.startDateIso
          )} – ${formatIsoDateDe(week.window.endDateIso)})`
        : `VOR START (${formatIsoDateDe(
            week.window.startDateIso
          )} – ${formatIsoDateDe(week.window.endDateIso)})`;

    if (idx > 0) {
      weeklyXlsxRows.push({ values: [''], style: 'normal' });
    }
    weeklyXlsxRows.push({ values: [label], style: 'section' });
    weeklyCsvRows.push([label, ...Array(Math.max(0, headers.length - 1)).fill('')]);

    for (const day of week.days) {
      const cells = activeKeys.map((k) =>
        getDailyCellValue(day, k, params.settings.dateFormat)
      );
      weeklyXlsxRows.push({
        values: cells.map((c) => c.xlsxValue),
        style: 'normal',
      });
      weeklyCsvRows.push(cells.map((c) => c.csvText));
    }

    const summaryCells = activeKeys.map((k) =>
      getWeeklySummaryCellValue(week.summary, k)
    );
    weeklyXlsxRows.push({
      values: summaryCells.map((c) => c.xlsxValue),
      style: 'summary',
    });
    weeklyCsvRows.push(summaryCells.map((c) => c.csvText));
  });

  const xlsxBytes = buildXlsxWorkbook([
    { name: 'Täglich', columnWidths: widths, rows: dailyXlsxRows },
    { name: 'Wochen', columnWidths: widths, rows: weeklyXlsxRows },
  ]);

  const dailyCsv = buildGermanCsv(headers, dailyCsvRows);
  const weeklyCsv = buildGermanCsv(headers, weeklyCsvRows);

  return {
    xlsxBytes,
    dailyCsv,
    weeklyCsv,
    visibleColumns: activeKeys,
    weeks,
  };
}

export const TRAINING_EXPORT_HEADERS: ReadonlyArray<{
  label: string;
  width: number;
}> = [
  { label: 'Datum', width: 14 },
  { label: 'Trainingstag', width: 18 },
  { label: 'Block', width: 12 },
  { label: 'Übung', width: 32 },
  { label: 'Setup-Version', width: 22 },
  { label: 'Seite', width: 12 },
  { label: 'Satztyp', width: 14 },
  { label: 'Gewicht (kg)', width: 14 },
  { label: 'Zusatzgewicht (kg)', width: 18 },
  { label: 'Wdh.', width: 10 },
  { label: 'Partials', width: 10 },
  { label: 'RIR/RPE', width: 12 },
  { label: 'Tempo', width: 12 },
  { label: 'Pause (s)', width: 12 },
  { label: 'Technik', width: 20 },
];

/**
 * Zweiter Export „Training“ (SPEC 3.10): eine Zeile pro Satz (.xlsx & .csv).
 */
export function buildTrainingExportArtifacts(
  rows: ReadonlyArray<TrainingSetExportRow>,
  dateFormat: ExportDateFormat
): { xlsxBytes: Uint8Array; csv: string } {
  const headers = TRAINING_EXPORT_HEADERS.map((h) => h.label);
  const widths = TRAINING_EXPORT_HEADERS.map((h) => h.width);

  const xlsxRows: XlsxRowSpec[] = [{ values: headers, style: 'header' }];
  const csvRows: string[][] = [];

  for (const r of rows) {
    const dateStr = formatExportDate(r.workoutDate, dateFormat);
    xlsxRows.push({
      style: 'normal',
      values: [
        dateStr,
        r.workoutTitle,
        r.blockName,
        r.exerciseDisplayName,
        r.setupLabel,
        r.sideLabel,
        r.setTypeLabel,
        r.loadKg,
        r.addedWeightKg,
        r.repsFull,
        r.repsPartials,
        r.effortText,
        r.tempo,
        r.restSeconds ?? '',
        r.intensityTechnique,
      ],
    });
    csvRows.push([
      dateStr,
      r.workoutTitle,
      r.blockName,
      r.exerciseDisplayName,
      r.setupLabel,
      r.sideLabel,
      r.setTypeLabel,
      formatDecimalDe(r.loadKg, 1),
      r.addedWeightKg > 0 ? formatDecimalDe(r.addedWeightKg, 1) : '0',
      String(r.repsFull),
      String(r.repsPartials),
      r.effortText,
      r.tempo,
      r.restSeconds !== null ? String(r.restSeconds) : '',
      r.intensityTechnique,
    ]);
  }

  const xlsxBytes = buildXlsxWorkbook([
    { name: 'Training', columnWidths: widths, rows: xlsxRows },
  ]);
  const csv = buildGermanCsv(headers, csvRows);
  return { xlsxBytes, csv };
}

/**
 * Erzeugt Beispieldaten für die ausdrücklich gewünschte Beispieldatei (SPEC Schritt 6),
 * ohne die echte SQLite-Datenbank des Nutzers zu verändern.
 */
export function createSampleExportDataset(): {
  logs: DailyLogRecord[];
  trainingSets: TrainingSetExportRow[];
} {
  const baseDay = (
    date: string,
    patch: Partial<DailyLogRecord>
  ): DailyLogRecord => ({
    ...createEmptyDailyLog(date),
    ...patch,
  });

  const logs: DailyLogRecord[] = [
    baseDay('2026-05-15', {
      bodyweightKg: 104.4,
      weighInTime: '06:38',
      hungerScore: 2,
      cravingsText: null,
      offPlanMealsText: null,
      digestionIssuesText: null,
      steps: 15964,
      cardioMinutes: 20,
      sleepDurationMinutes: 496,
      sleepQualityScore: 4,
      bedtime: '22:17',
      waketime: '06:36',
      energyScore: 4,
      moodScore: 4,
      stressScore: 2,
      recoveryScore: 4,
      soreness: 'Nein',
      restingHrBpm: 55,
      hrvMs: 42.4,
      bpSystolic: 122,
      bpDiastolic: 72,
      bloodGlucose: 4.9,
      workouts: [
        {
          id: 1,
          title: 'PULL A',
          strengthPerformanceRating: 4,
          workoutNotes: 'Progress',
          finishedAt: '2026-05-15T18:10:00',
        },
      ],
    }),
    baseDay('2026-05-16', {
      bodyweightKg: 104.1,
      weighInTime: '07:05',
      hungerScore: 3,
      cravingsText: 'Leicht abends',
      offPlanMealsText: null,
      digestionIssuesText: null,
      steps: 13420,
      cardioMinutes: 30,
      sleepDurationMinutes: 438,
      sleepQualityScore: 3,
      bedtime: '00:05',
      waketime: '07:25',
      energyScore: 4,
      moodScore: 4,
      stressScore: 2,
      recoveryScore: 3,
      soreness: 'Ja',
      restingHrBpm: 56,
      hrvMs: 46.1,
      bpSystolic: 120,
      bpDiastolic: 70,
      bloodGlucose: 4.8,
      workouts: [
        {
          id: 2,
          title: 'PUSH A',
          strengthPerformanceRating: 5,
          workoutNotes: 'Progress',
          finishedAt: '2026-05-16T11:40:00',
        },
      ],
    }),
    baseDay('2026-05-18', {
      bodyweightKg: 103.9,
      weighInTime: '06:42',
      hungerScore: 2,
      steps: 14810,
      cardioMinutes: 25,
      sleepDurationMinutes: 472,
      sleepQualityScore: 4,
      bedtime: '22:45',
      waketime: '06:40',
      energyScore: 5,
      moodScore: 5,
      stressScore: 1,
      recoveryScore: 4,
      soreness: 'Nein',
      restingHrBpm: 54,
      hrvMs: 51.0,
      bpSystolic: 118,
      bpDiastolic: 71,
      bloodGlucose: 4.7,
      workouts: [
        {
          id: 3,
          title: 'LEGS A',
          strengthPerformanceRating: 4,
          workoutNotes: 'Stabil',
          finishedAt: '2026-05-18T17:50:00',
        },
      ],
    }),
  ];

  const trainingSets: TrainingSetExportRow[] = [
    {
      workoutDate: '2026-05-16',
      workoutTitle: 'PUSH A',
      blockName: 'Push A',
      exerciseDisplayName: 'Schrägbankdrücken – Maschine – Stack/Pin',
      setupLabel: 'v1 · Sitz 4 · Griff neutral',
      sideLabel: 'Beidseitig',
      setTypeLabel: 'Top-Set',
      loadKg: 85,
      addedWeightKg: 0,
      repsFull: 8,
      repsPartials: 2,
      effortText: 'RIR 1',
      tempo: '3-1-1-0',
      restSeconds: 180,
      intensityTechnique: '',
    },
    {
      workoutDate: '2026-05-16',
      workoutTitle: 'PUSH A',
      blockName: 'Push A',
      exerciseDisplayName: 'Schrägbankdrücken – Maschine – Stack/Pin',
      setupLabel: 'v1 · Sitz 4 · Griff neutral',
      sideLabel: 'Beidseitig',
      setTypeLabel: 'Backoff',
      loadKg: 72.5,
      addedWeightKg: 0,
      repsFull: 10,
      repsPartials: 0,
      effortText: 'RIR 0,5',
      tempo: '3-1-1-0',
      restSeconds: 150,
      intensityTechnique: '',
    },
    {
      workoutDate: '2026-05-16',
      workoutTitle: 'PUSH A',
      blockName: 'Push A',
      exerciseDisplayName: 'Seitheben am Kabel einarmig',
      setupLabel: 'v1 · Hüfthöhe',
      sideLabel: 'Links',
      setTypeLabel: 'Arbeitssatz',
      loadKg: 10,
      addedWeightKg: 0,
      repsFull: 12,
      repsPartials: 3,
      effortText: 'RIR 0',
      tempo: '',
      restSeconds: 90,
      intensityTechnique: 'Lengthened Partials',
    },
  ];

  return { logs, trainingSets };
}

export async function getExportStats(): Promise<ExportStatsSummary> {
  const db = await getLocalSqliteDb();
  const settings = readExportSettingsSync(db);
  const logs = readAllDailyLogsForExportSync(db);
  const weeks = groupLogsIntoProgramWeeks(logs, settings.programStartDate);
  const sets = readTrainingSetsForExportSync(db);
  return {
    dailyLogsCount: logs.length,
    weeksCount: weeks.length,
    trainingSetsCount: sets.length,
    visibleColumnsCount: settings.columns.filter((c) => c.visible).length,
  };
}

export async function generateLiveExports(useSampleIfEmpty = false): Promise<{
  isSampleData: boolean;
  dailyXlsx: Uint8Array;
  dailyCsv: string;
  weeklyCsv: string;
  trainingXlsx: Uint8Array;
  trainingCsv: string;
  settings: ExportSettings;
  dailyRowCount: number;
  weekBlockCount: number;
  trainingSetCount: number;
}> {
  const db = await getLocalSqliteDb();
  const settings = readExportSettingsSync(db);
  let logs = readAllDailyLogsForExportSync(db);
  let sets = readTrainingSetsForExportSync(db);
  let isSampleData = false;

  if (useSampleIfEmpty && logs.length === 0 && sets.length === 0) {
    const sample = createSampleExportDataset();
    logs = sample.logs;
    sets = sample.trainingSets;
    isSampleData = true;
  }

  const dailyBuilt = buildDailyTrackerExportArtifacts({ logs, settings });
  const trainingBuilt = buildTrainingExportArtifacts(sets, settings.dateFormat);

  return {
    isSampleData,
    dailyXlsx: dailyBuilt.xlsxBytes,
    dailyCsv: dailyBuilt.dailyCsv,
    weeklyCsv: dailyBuilt.weeklyCsv,
    trainingXlsx: trainingBuilt.xlsxBytes,
    trainingCsv: trainingBuilt.csv,
    settings,
    dailyRowCount: logs.length,
    weekBlockCount: dailyBuilt.weeks.length,
    trainingSetCount: sets.length,
  };
}
