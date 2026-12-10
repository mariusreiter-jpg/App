import type { Database } from 'sql.js';

/**
 * Erststart-Seeder (1:1 gespiegelt aus android/.../data/db/DatabaseSeeder.kt).
 * Idempotent und transaktional:
 * 1. app_settings mit Standardwerten (RIR, mmol/L, sheet-Datumsformat)
 * 2. 11 Muskelgruppen (SPEC 3.5)
 * 3. Übungskatalog Brust (30 Übungen aus Anhang A) + 25 Plan-Übungen aus Anhang B = 55 Übungen
 * 4. Programm „Diät“ (Start 15.05.2026) mit 6 Blöcken, 33 Block-Übungen & 6 editierbaren Beispiel-Trainingstagen
 */

const DEFAULT_FIELD_CONFIG_JSON = JSON.stringify({
  manufacture_year: false,
  cam_setting: true,
  seat_height: true,
  grip_type: true,
  grip_height: false,
  grip_width: false,
  cable_specs: true,
  tempo: false,
  rest_seconds: true,
  intensity_technique: false,
  auto_rotation_enabled: false,
});

const DEFAULT_CARDIO_TYPES_JSON = JSON.stringify([
  'BIKING',
  'BIKING_STATIONARY',
  'ELLIPTICAL',
  'RUNNING',
  'WALKING',
  'ROWING_MACHINE',
  'STAIR_CLIMBING',
]);

const DEFAULT_EXPORT_COLUMNS_JSON = JSON.stringify([
  'log_date',
  'bodyweight_kg',
  'weigh_in_time',
  'hunger_score',
  'cravings_text',
  'off_plan_meals_text',
  'digestion_issues_text',
  'steps',
  'cardio_minutes',
  'workout_title',
  'strength_performance_rating',
  'workout_notes',
  'sleep_duration_minutes',
  'sleep_quality_score',
  'bedtime',
  'waketime',
  'energy_score',
  'mood_score',
  'stress_score',
  'recovery_score',
  'soreness',
  'resting_hr_bpm',
  'hrv_ms',
  'blood_pressure',
  'blood_glucose',
]);

const DEFAULT_DESIGN_OVERRIDES_JSON = JSON.stringify({
  theme: 'referenz_volt_carbon',
  heute_density: 'compact',
  workout_input: 'wheel',
});

const TOP_BACKOFF_SCHEME = JSON.stringify([
  { set_type: 'top_set', rep_min: 6, rep_max: 8 },
  { set_type: 'backoff', rep_min: 8, rep_max: 10 },
]);

interface ExerciseSeedRow {
  movement: string;
  muscleGroup: string;
  equipment:
    | 'kurzhantel'
    | 'langhantel'
    | 'maschine'
    | 'kabelzug'
    | 'multipresse'
    | 'koerpergewicht';
  loadType: 'frei' | 'plate_loaded' | 'stack_loaded' | 'kabel';
  benchAngle?: 'flach' | 'schraeg' | 'negativ' | null;
  bodyPosition?: 'sitzend' | 'stehend' | 'liegend' | null;
  cableHeight?: 'oben' | 'mitte' | 'unten' | null;
  variantNote?: string | null;
  displayName?: string | null;
}

const MUSCLE_GROUPS: ReadonlyArray<string> = [
  'Brust',
  'Rücken',
  'Schultern',
  'Bizeps',
  'Trizeps',
  'Quadrizeps',
  'Beinbeuger',
  'Gesäß',
  'Waden',
  'Adduktoren',
  'Bauch',
];

const CHEST_CATALOG_SEED: ReadonlyArray<ExerciseSeedRow> = [
  { movement: 'Schrägbankdrücken', muscleGroup: 'Brust', equipment: 'kurzhantel', loadType: 'frei', benchAngle: 'schraeg', bodyPosition: 'liegend' },
  { movement: 'Flachbankdrücken', muscleGroup: 'Brust', equipment: 'kurzhantel', loadType: 'frei', benchAngle: 'flach', bodyPosition: 'liegend' },
  { movement: 'Negativbankdrücken', muscleGroup: 'Brust', equipment: 'kurzhantel', loadType: 'frei', benchAngle: 'negativ', bodyPosition: 'liegend' },
  { movement: 'Schrägbankdrücken', muscleGroup: 'Brust', equipment: 'langhantel', loadType: 'frei', benchAngle: 'schraeg', bodyPosition: 'liegend' },
  { movement: 'Flachbankdrücken', muscleGroup: 'Brust', equipment: 'langhantel', loadType: 'frei', benchAngle: 'flach', bodyPosition: 'liegend' },
  { movement: 'Negativbankdrücken', muscleGroup: 'Brust', equipment: 'langhantel', loadType: 'frei', benchAngle: 'negativ', bodyPosition: 'liegend' },
  { movement: 'Flachbankdrücken', muscleGroup: 'Brust', equipment: 'maschine', loadType: 'plate_loaded', benchAngle: 'flach' },
  { movement: 'Schrägbankdrücken', muscleGroup: 'Brust', equipment: 'maschine', loadType: 'plate_loaded', benchAngle: 'schraeg' },
  { movement: 'Negativbankdrücken', muscleGroup: 'Brust', equipment: 'maschine', loadType: 'plate_loaded', benchAngle: 'negativ' },
  { movement: 'Flachbankdrücken', muscleGroup: 'Brust', equipment: 'maschine', loadType: 'stack_loaded', benchAngle: 'flach' },
  { movement: 'Schrägbankdrücken', muscleGroup: 'Brust', equipment: 'maschine', loadType: 'stack_loaded', benchAngle: 'schraeg' },
  { movement: 'Negativbankdrücken', muscleGroup: 'Brust', equipment: 'maschine', loadType: 'stack_loaded', benchAngle: 'negativ' },
  { movement: 'Butterfly', muscleGroup: 'Brust', equipment: 'kabelzug', loadType: 'kabel', bodyPosition: 'sitzend', cableHeight: 'oben' },
  { movement: 'Butterfly', muscleGroup: 'Brust', equipment: 'kabelzug', loadType: 'kabel', bodyPosition: 'sitzend', cableHeight: 'mitte' },
  { movement: 'Butterfly', muscleGroup: 'Brust', equipment: 'kabelzug', loadType: 'kabel', bodyPosition: 'sitzend', cableHeight: 'unten' },
  { movement: 'Butterfly', muscleGroup: 'Brust', equipment: 'kabelzug', loadType: 'kabel', bodyPosition: 'stehend', cableHeight: 'oben' },
  { movement: 'Butterfly', muscleGroup: 'Brust', equipment: 'kabelzug', loadType: 'kabel', bodyPosition: 'stehend', cableHeight: 'mitte' },
  { movement: 'Butterfly', muscleGroup: 'Brust', equipment: 'kabelzug', loadType: 'kabel', bodyPosition: 'stehend', cableHeight: 'unten' },
  { movement: 'Butterfly', muscleGroup: 'Brust', equipment: 'maschine', loadType: 'stack_loaded' },
  { movement: 'Butterfly', muscleGroup: 'Brust', equipment: 'maschine', loadType: 'plate_loaded' },
  { movement: 'Incline Fly', muscleGroup: 'Brust', equipment: 'maschine', loadType: 'stack_loaded' },
  { movement: 'Incline Fly', muscleGroup: 'Brust', equipment: 'maschine', loadType: 'plate_loaded' },
  { movement: 'Decline Fly', muscleGroup: 'Brust', equipment: 'maschine', loadType: 'stack_loaded' },
  { movement: 'Decline Fly', muscleGroup: 'Brust', equipment: 'maschine', loadType: 'plate_loaded' },
  { movement: 'Butterfly', muscleGroup: 'Brust', equipment: 'kurzhantel', loadType: 'frei', benchAngle: 'schraeg', bodyPosition: 'liegend', variantNote: 'Unten' },
  { movement: 'Butterfly', muscleGroup: 'Brust', equipment: 'kurzhantel', loadType: 'frei', benchAngle: 'flach', bodyPosition: 'liegend', variantNote: 'Unten' },
  { movement: 'Butterfly', muscleGroup: 'Brust', equipment: 'kurzhantel', loadType: 'frei', benchAngle: 'negativ', bodyPosition: 'liegend', variantNote: 'Unten' },
  { movement: 'Butterfly', muscleGroup: 'Brust', equipment: 'kurzhantel', loadType: 'frei', benchAngle: 'schraeg', bodyPosition: 'liegend' },
  { movement: 'Butterfly', muscleGroup: 'Brust', equipment: 'kurzhantel', loadType: 'frei', benchAngle: 'flach', bodyPosition: 'liegend' },
  { movement: 'Butterfly', muscleGroup: 'Brust', equipment: 'kurzhantel', loadType: 'frei', benchAngle: 'negativ', bodyPosition: 'liegend' },
];

function getLastInsertId(db: Database): number {
  const res = db.exec('SELECT last_insert_rowid()');
  return Number(res[0]?.values[0]?.[0] ?? 0);
}

function getScalarCount(db: Database, sql: string): number {
  const res = db.exec(sql);
  return Number(res[0]?.values[0]?.[0] ?? 0);
}

/**
 * Erzeugt aus den strukturierten Merkmalen einen lesbaren deutschen Anzeigenamen (SPEC 3.5),
 * wenn display_name NULL ist.
 */
export function buildExerciseDisplayName(row: {
  movement: string;
  equipment: string;
  load_type: string;
  bench_angle: string | null;
  body_position: string | null;
  cable_height: string | null;
  variant_note: string | null;
  display_name: string | null;
}): string {
  if (row.display_name && row.display_name.trim().length > 0) {
    return row.display_name;
  }

  const equipmentLabels: Record<string, string> = {
    kurzhantel: 'Kurzhantel',
    langhantel: 'Langhantel',
    maschine: 'Maschine',
    kabelzug: 'Kabelzug',
    multipresse: 'Multipresse',
    koerpergewicht: 'Körpergewicht',
  };

  const loadLabels: Record<string, string> = {
    plate_loaded: 'Plate Loaded',
    stack_loaded: 'Stack/Pin',
  };

  const angleLabels: Record<string, string> = {
    flach: 'flach',
    schraeg: 'schräg',
    negativ: 'negativ',
  };

  const posLabels: Record<string, string> = {
    sitzend: 'sitzend',
    stehend: 'stehend',
    liegend: 'liegend',
  };

  const parts: string[] = [row.movement];
  const eq = equipmentLabels[row.equipment] ?? row.equipment;
  parts.push(eq);

  if (row.equipment === 'maschine' && loadLabels[row.load_type]) {
    parts.push(loadLabels[row.load_type]);
  }
  if (row.body_position && row.equipment === 'kabelzug') {
    parts.push(posLabels[row.body_position] ?? row.body_position);
  }
  if (row.cable_height) {
    parts.push(row.cable_height);
  }
  if (
    row.bench_angle &&
    !row.movement.toLowerCase().includes('bankdrücken') &&
    !row.movement.toLowerCase().includes('incline') &&
    !row.movement.toLowerCase().includes('decline')
  ) {
    parts.push(angleLabels[row.bench_angle] ?? row.bench_angle);
  }
  if (row.variant_note) {
    parts.push(row.variant_note);
  }
  return parts.join(' · ');
}

export function seedDatabaseIfEmpty(db: Database): boolean {
  let didSeed = false;

  db.run('BEGIN TRANSACTION');
  try {
    // 1. app_settings
    if (getScalarCount(db, 'SELECT COUNT(*) FROM app_settings') === 0) {
      db.run(
        `INSERT INTO app_settings (
          id, athlete_name, default_effort_type, field_config_json,
          export_columns_json, cardio_exercise_types_json, design_overrides_json,
          glucose_unit, export_date_format
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          1,
          '',
          'RIR',
          DEFAULT_FIELD_CONFIG_JSON,
          DEFAULT_EXPORT_COLUMNS_JSON,
          DEFAULT_CARDIO_TYPES_JSON,
          DEFAULT_DESIGN_OVERRIDES_JSON,
          'mmol/L',
          'sheet',
        ]
      );
      didSeed = true;
    }

    // 2. Muskelgruppen + Katalog + Programm „Diät“ (nur wenn leer)
    if (getScalarCount(db, 'SELECT COUNT(*) FROM muscle_groups') === 0) {
      const mgIds = new Map<string, number>();
      MUSCLE_GROUPS.forEach((name, idx) => {
        db.run(
          'INSERT INTO muscle_groups (name, sort_order) VALUES (?, ?)',
          [name, idx + 1]
        );
        mgIds.set(name, getLastInsertId(db));
      });

      const insertExercise = (row: ExerciseSeedRow): number => {
        const mgId = mgIds.get(row.muscleGroup);
        if (!mgId) {
          throw new Error(`Unbekannte Muskelgruppe im Seed: ${row.muscleGroup}`);
        }
        db.run(
          `INSERT INTO exercises (
            movement, primary_muscle_group_id, equipment, load_type,
            bench_angle, body_position, cable_height, variant_note, display_name
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            row.movement,
            mgId,
            row.equipment,
            row.loadType,
            row.benchAngle ?? null,
            row.bodyPosition ?? null,
            row.cableHeight ?? null,
            row.variantNote ?? null,
            row.displayName ?? null,
          ]
        );
        return getLastInsertId(db);
      };

      // Anhang A: alle 30 Brust-Übungen
      const chestIds = CHEST_CATALOG_SEED.map(insertExercise);
      const schraegeBrustpresseId = chestIds[10]; // #11 Schrägbankdrücken Maschine Stack/Pin
      const butterflyMaschineId = chestIds[18];   // #19 Butterfly Maschine Stack/Pin
      const flachbankMaschineId = chestIds[9];    // #10 Flachbankdrücken Maschine Stack/Pin

      // Anhang B: 25 referenzierte Plan-Übungen der übrigen Muskelgruppen
      const seithebenKabelId = insertExercise({ muscleGroup: 'Schultern', movement: 'Seitheben', equipment: 'kabelzug', loadType: 'kabel', bodyPosition: 'stehend', displayName: 'Seitheben am Kabel einarmig' });
      const dipsMaschineId = insertExercise({ muscleGroup: 'Trizeps', movement: 'Dips', equipment: 'maschine', loadType: 'stack_loaded', bodyPosition: 'sitzend', displayName: 'Dips Maschine' });
      const trizepsKabelEinarmigId = insertExercise({ muscleGroup: 'Trizeps', movement: 'Trizepsdrücken', equipment: 'kabelzug', loadType: 'kabel', bodyPosition: 'stehend', displayName: 'Trizepsdrücken am Kabel einarmig' });
      const crunchesKabelId = insertExercise({ muscleGroup: 'Bauch', movement: 'Crunches', equipment: 'kabelzug', loadType: 'kabel', displayName: 'Crunches am Kabel' });
      const preacherCurlsId = insertExercise({ muscleGroup: 'Bizeps', movement: 'Preacher Curls', equipment: 'maschine', loadType: 'stack_loaded', bodyPosition: 'sitzend', displayName: 'Preacher Curls' });
      const klimmzuegeId = insertExercise({ muscleGroup: 'Rücken', movement: 'Klimmzüge', equipment: 'koerpergewicht', loadType: 'frei', displayName: 'Klimmzüge in Klimmzugstation' });
      const illiacLatId = insertExercise({ muscleGroup: 'Rücken', movement: 'Illiac Lat Pulldown', equipment: 'kabelzug', loadType: 'kabel', bodyPosition: 'sitzend', displayName: 'Illiac Lat Pulldown' });
      const tBarRudernId = insertExercise({ muscleGroup: 'Rücken', movement: 'T-Bar Rudern', equipment: 'maschine', loadType: 'plate_loaded', displayName: 'T Bar Rudern' });
      const reversePecDeckId = insertExercise({ muscleGroup: 'Schultern', movement: 'Reverse Pec Deck', equipment: 'maschine', loadType: 'stack_loaded', bodyPosition: 'sitzend', displayName: 'Reverse Pec Deck' });
      const wadenBeinpresseId = insertExercise({ muscleGroup: 'Waden', movement: 'Wadenheben', equipment: 'maschine', loadType: 'plate_loaded', displayName: 'Wadenheben Beinpresse' });
      const beinbeugerLiegendId = insertExercise({ muscleGroup: 'Beinbeuger', movement: 'Beinbeuger', equipment: 'maschine', loadType: 'stack_loaded', bodyPosition: 'liegend', displayName: 'Beinbeuger liegend' });
      const adduktorId = insertExercise({ muscleGroup: 'Adduktoren', movement: 'Adduktor', equipment: 'maschine', loadType: 'stack_loaded', bodyPosition: 'sitzend', displayName: 'Adduktor' });
      const beinstreckerId = insertExercise({ muscleGroup: 'Quadrizeps', movement: 'Beinstrecker', equipment: 'maschine', loadType: 'stack_loaded', bodyPosition: 'sitzend', displayName: 'Beinstrecker' });
      const hackenschmidtId = insertExercise({ muscleGroup: 'Quadrizeps', movement: 'Hackenschmidt', equipment: 'maschine', loadType: 'plate_loaded', displayName: 'Hackenschmidt' });
      const hipThrustId = insertExercise({ muscleGroup: 'Gesäß', movement: 'Hip Thrust', equipment: 'maschine', loadType: 'plate_loaded', displayName: 'Hip Thrust' });
      const seithebenMaschineId = insertExercise({ muscleGroup: 'Schultern', movement: 'Seitheben', equipment: 'maschine', loadType: 'stack_loaded', bodyPosition: 'sitzend', displayName: 'Seitheben Maschine' });
      const schulterMultipresseId = insertExercise({ muscleGroup: 'Schultern', movement: 'Schulterdrücken', equipment: 'multipresse', loadType: 'plate_loaded', bodyPosition: 'sitzend', displayName: 'Schulterdrücken Multipresse' });
      const trizepsDaisyId = insertExercise({ muscleGroup: 'Trizeps', movement: 'Trizepsdrücken', equipment: 'kabelzug', loadType: 'kabel', bodyPosition: 'sitzend', displayName: 'Trizepsdrücken am Kabel sitzend mit DaisyChains' });
      const crunchesMaschineId = insertExercise({ muscleGroup: 'Bauch', movement: 'Crunches', equipment: 'maschine', loadType: 'stack_loaded', bodyPosition: 'sitzend', displayName: 'Crunches Maschine' });
      const curlsKabel2Id = insertExercise({ muscleGroup: 'Bizeps', movement: 'Curls', equipment: 'kabelzug', loadType: 'kabel', bodyPosition: 'stehend', displayName: 'Curls am Kabel 2' });
      const draxLatEinarmigId = insertExercise({ muscleGroup: 'Rücken', movement: 'Latpulldown einarmig', equipment: 'maschine', loadType: 'plate_loaded', bodyPosition: 'sitzend', displayName: 'Drax Latpulldown einarmig' });
      const einarmigRudernId = insertExercise({ muscleGroup: 'Rücken', movement: 'Einarmig Rudern', equipment: 'maschine', loadType: 'plate_loaded', bodyPosition: 'sitzend', displayName: 'Einarmig Rudern Maschine' });
      const breitesRudernId = insertExercise({ muscleGroup: 'Rücken', movement: 'Breites Rudern', equipment: 'maschine', loadType: 'plate_loaded', bodyPosition: 'sitzend', displayName: 'Breites Rudern Maschine' });
      const gestrKreuzhebenId = insertExercise({ muscleGroup: 'Beinbeuger', movement: 'Gestrecktes Kreuzheben', equipment: 'langhantel', loadType: 'frei', bodyPosition: 'stehend', displayName: 'Gestrecktes Kreuzheben' });
      const beinpresseId = insertExercise({ muscleGroup: 'Quadrizeps', movement: 'Beinpresse', equipment: 'maschine', loadType: 'plate_loaded', bodyPosition: 'sitzend', displayName: 'Beinpresse' });

      // 3. Programm „Diät“ (Start 15.05.2026)
      db.run(
        'INSERT INTO programs (name, start_date, is_active, notes) VALUES (?, ?, ?, ?)',
        [
          'Diät',
          '2026-05-15',
          1,
          'Start-Trainingsplan laut Anhang B (jederzeit frei anpassbar)',
        ]
      );
      const programId = getLastInsertId(db);

      const insertTemplate = (name: string, sortOrder: number): number => {
        db.run(
          'INSERT INTO workout_templates (program_id, name, sort_order) VALUES (?, ?, ?)',
          [programId, name, sortOrder]
        );
        return getLastInsertId(db);
      };

      const pushAId = insertTemplate('Push A', 1);
      const pullAId = insertTemplate('Pull A', 2);
      const beineAId = insertTemplate('Beine A', 3);
      const pushBId = insertTemplate('Push B', 4);
      const pullBId = insertTemplate('Pull B', 5);
      const beineBId = insertTemplate('Beine B', 6);

      // 6 frei umbenennbare Beispiel-Trainingstage
      const dayPairs: Array<[number, string, number]> = [
        [1, 'PULL A', pullAId],
        [2, 'PUSH A', pushAId],
        [3, 'LEGS A', beineAId],
        [4, 'PULL B', pullBId],
        [5, 'PUSH B', pushBId],
        [6, 'LEGS B', beineBId],
      ];

      for (const [dayIndex, label, templateId] of dayPairs) {
        db.run(
          'INSERT INTO rotation_days (program_id, day_index, label, is_rest_day) VALUES (?, ?, ?, ?)',
          [programId, dayIndex, label, 0]
        );
        const dayId = getLastInsertId(db);
        db.run(
          'INSERT INTO rotation_day_templates (rotation_day_id, template_id, sort_order) VALUES (?, ?, ?)',
          [dayId, templateId, 1]
        );
      }

      // 33 Template-Items aus Anhang B
      interface ItemSeed {
        templateId: number;
        order: number;
        exerciseId: number;
        sets: number;
        repMin: number;
        repMax: number;
        setSchemeJson?: string | null;
        restMin?: number | null;
        restMax?: number | null;
        cues?: string | null;
      }

      const items: ItemSeed[] = [
        // Push A (6)
        { templateId: pushAId, order: 1, exerciseId: seithebenKabelId, sets: 3, repMin: 10, repMax: 12, restMin: 60, restMax: 120, cues: 'Kabel auf Hüfthöhe einstellen' },
        { templateId: pushAId, order: 2, exerciseId: schraegeBrustpresseId, sets: 2, repMin: 8, repMax: 10, restMin: 120, restMax: 180, cues: 'Oberarm zur Körpermitte führen // Kein Hohlkreuz // Brustbein aufrecht halten' },
        { templateId: pushAId, order: 3, exerciseId: butterflyMaschineId, sets: 2, repMin: 10, repMax: 12, restMin: 60, restMax: 120, cues: 'Oberarm in die Brust drücken, Arme in der Kontraktion ausstrecken' },
        { templateId: pushAId, order: 4, exerciseId: dipsMaschineId, sets: 2, repMin: 8, repMax: 10, restMin: 120, restMax: 180 },
        { templateId: pushAId, order: 5, exerciseId: trizepsKabelEinarmigId, sets: 2, repMin: 10, repMax: 12, restMin: 60, restMax: 120, cues: 'Oberarm neutral neben dem Körper // nur Unterarm bewegt sich' },
        { templateId: pushAId, order: 6, exerciseId: crunchesKabelId, sets: 2, repMin: 10, repMax: 12, restMin: 60, restMax: 120, cues: 'Bauch fest anspannen & einziehen // Beugung in der LWS, nicht im Hüftgelenk' },
        // Pull A (5)
        { templateId: pullAId, order: 1, exerciseId: preacherCurlsId, sets: 2, repMin: 8, repMax: 10, restMin: 60, restMax: 120, cues: 'Ellenbogen auf Höhe des Drehgelenks der Maschine' },
        { templateId: pullAId, order: 2, exerciseId: klimmzuegeId, sets: 2, repMin: 8, repMax: 10, restMin: 120, restMax: 180 },
        { templateId: pullAId, order: 3, exerciseId: illiacLatId, sets: 2, repMin: 8, repMax: 10, restMin: 120, restMax: 180, cues: 'Schulterblätter fixiert in neutraler Position // Ellenbogen Richtung Hüfte' },
        { templateId: pullAId, order: 4, exerciseId: tBarRudernId, sets: 2, repMin: 8, repMax: 10, restMin: 120, restMax: 180, cues: 'Voller Stretch & Kontraktion // Arme 60-90° abspreizen // Fest am Polster' },
        { templateId: pullAId, order: 5, exerciseId: reversePecDeckId, sets: 2, repMin: 10, repMax: 12, restMin: 60, restMax: 120, cues: 'Faust in die Wand drücken, Schulter runter, wie Brustschwimmen nach außen' },
        // Beine A (6)
        { templateId: beineAId, order: 1, exerciseId: wadenBeinpresseId, sets: 2, repMin: 6, repMax: 8, restMin: 60, restMax: 120 },
        { templateId: beineAId, order: 2, exerciseId: beinbeugerLiegendId, sets: 2, repMin: 10, repMax: 12, restMin: 120, restMax: 180 },
        { templateId: beineAId, order: 3, exerciseId: adduktorId, sets: 1, repMin: 10, repMax: 12 },
        { templateId: beineAId, order: 4, exerciseId: beinstreckerId, sets: 2, repMin: 10, repMax: 12, restMin: 60, restMax: 120 },
        { templateId: beineAId, order: 5, exerciseId: hackenschmidtId, sets: 2, repMin: 6, repMax: 10, restMin: 180, restMax: 240, cues: 'Schulterbreiter Stand // Füße leicht nach außen // so tief wie möglich, Fersen bleiben auf der Plattform' },
        { templateId: beineAId, order: 6, exerciseId: hipThrustId, sets: 2, repMin: 8, repMax: 10, restMin: 120, restMax: 180 },
        // Push B (6)
        { templateId: pushBId, order: 1, exerciseId: seithebenMaschineId, sets: 2, repMin: 8, repMax: 10, restMin: 60, restMax: 120, cues: 'Ellenbogen bis Schulterhöhe heben' },
        { templateId: pushBId, order: 2, exerciseId: flachbankMaschineId, sets: 2, repMin: 6, repMax: 10, setSchemeJson: TOP_BACKOFF_SCHEME, restMin: 180, restMax: 240, cues: 'Drax Vertical Presse Neutral · Oberarm zur Körpermitte // Kein Hohlkreuz // Brustbein aufrecht' },
        { templateId: pushBId, order: 3, exerciseId: schulterMultipresseId, sets: 2, repMin: 8, repMax: 10, restMin: 120, restMax: 180, cues: 'Bank NICHT auf 90° einstellen, Ellenbogen unter der Stange' },
        { templateId: pushBId, order: 4, exerciseId: butterflyMaschineId, sets: 1, repMin: 8, repMax: 10, cues: 'Oberarm in die Brust drücken, Arme in der Kontraktion ausstrecken' },
        { templateId: pushBId, order: 5, exerciseId: trizepsDaisyId, sets: 2, repMin: 10, repMax: 12, restMin: 60, restMax: 120 },
        { templateId: pushBId, order: 6, exerciseId: crunchesMaschineId, sets: 2, repMin: 10, repMax: 12, restMin: 60, restMax: 120 },
        // Pull B (5)
        { templateId: pullBId, order: 1, exerciseId: curlsKabel2Id, sets: 2, repMin: 8, repMax: 10, restMin: 60, restMax: 120, cues: 'Rücken zum Kabel' },
        { templateId: pullBId, order: 2, exerciseId: draxLatEinarmigId, sets: 2, repMin: 8, repMax: 10, restMin: 120, restMax: 180, cues: 'Schulterblätter fixiert in neutraler Position // Ellenbogen Richtung Hüfte' },
        { templateId: pullBId, order: 3, exerciseId: einarmigRudernId, sets: 2, repMin: 8, repMax: 10, restMin: 120, restMax: 180, cues: 'Eng am Körper, kein Hohlkreuz, Ellenbogen nicht hinter den Körper' },
        { templateId: pullBId, order: 4, exerciseId: breitesRudernId, sets: 2, repMin: 8, repMax: 10, restMin: 120, restMax: 180, cues: 'Voller Stretch & Kontraktion // Arme 60-90° abspreizen // Fest am Polster' },
        { templateId: pullBId, order: 5, exerciseId: reversePecDeckId, sets: 1, repMin: 10, repMax: 12, cues: 'wie Pull A' },
        // Beine B (5)
        { templateId: beineBId, order: 1, exerciseId: wadenBeinpresseId, sets: 2, repMin: 6, repMax: 10, setSchemeJson: TOP_BACKOFF_SCHEME, restMin: 60, restMax: 120 },
        { templateId: beineBId, order: 2, exerciseId: beinbeugerLiegendId, sets: 2, repMin: 8, repMax: 10, restMin: 120, restMax: 180 },
        { templateId: beineBId, order: 3, exerciseId: gestrKreuzhebenId, sets: 2, repMin: 8, repMax: 10, restMin: 120, restMax: 180, cues: 'Knie sind durchgestreckt' },
        { templateId: beineBId, order: 4, exerciseId: beinstreckerId, sets: 2, repMin: 10, repMax: 12, restMin: 60, restMax: 120 },
        { templateId: beineBId, order: 5, exerciseId: beinpresseId, sets: 2, repMin: 10, repMax: 12, restMin: 180, restMax: 240, cues: 'Schulterbreiter Stand // Füße leicht nach außen // so tief wie möglich, Fersen bleiben auf der Plattform' },
      ];

      for (const item of items) {
        db.run(
          `INSERT INTO template_items (
            template_id, item_order, exercise_id, default_setup_id,
            target_sets, rep_min, rep_max, set_scheme_json,
            rest_min_seconds, rest_max_seconds, cues, video_url
          ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, NULL)`,
          [
            item.templateId,
            item.order,
            item.exerciseId,
            item.sets,
            item.repMin,
            item.repMax,
            item.setSchemeJson ?? null,
            item.restMin ?? null,
            item.restMax ?? null,
            item.cues ?? null,
          ]
        );
      }

      didSeed = true;
    }

    db.run('COMMIT');
    return didSeed;
  } catch (error) {
    db.run('ROLLBACK');
    throw error;
  }
}
