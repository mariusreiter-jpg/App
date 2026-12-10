/**
 * Lokales SQLite-Datenbankschema (1:1 aus docs/SPEC.md Abschnitt 4).
 * Gespiegelt mit den Android-Room-Entities unter android/.../data/db/.
 *
 * Migrationsstrategie:
 * - Versioniert über PRAGMA user_version (CURRENT_SCHEMA_VERSION = 2)
 * - Strikt KEINE Destructive Migration (keine DROP TABLE / Datenlöschung bei Versionswechsel)
 * - Fremdschlüssel dauerhaft aktiv (PRAGMA foreign_keys = ON)
 */

export const CURRENT_SCHEMA_VERSION = 2;

export type TableDomainGroup =
  | 'system'
  | 'bereich_a'
  | 'bereich_b'
  | 'bruecke_ab'
  | 'bereich_c';

export interface TableMeta {
  name: string;
  label: string;
  group: TableDomainGroup;
  expectedSeedNote: string;
}

export const TABLE_GROUPS: ReadonlyArray<{
  id: TableDomainGroup;
  title: string;
}> = [
  { id: 'system', title: 'System & Konfiguration' },
  { id: 'bereich_a', title: 'Bereich A · Training' },
  { id: 'bereich_b', title: 'Bereich B · Daily Tracker' },
  { id: 'bruecke_ab', title: 'Brücke A ↔ B · Workouts' },
  { id: 'bereich_c', title: 'Bereich C · Import' },
];

export const TABLE_CATALOG: ReadonlyArray<TableMeta> = [
  {
    name: 'app_settings',
    label: 'App-Einstellungen',
    group: 'system',
    expectedSeedNote: 'Standardwerte (RIR, mmol/L, Felder)',
  },
  {
    name: 'muscle_groups',
    label: 'Muskelgruppen',
    group: 'bereich_a',
    expectedSeedNote: '11 Muskelgruppen (SPEC 3.5)',
  },
  {
    name: 'exercises',
    label: 'Übungskatalog',
    group: 'bereich_a',
    expectedSeedNote: '30 Brust (Anhang A) + 25 Plan (Anhang B)',
  },
  {
    name: 'machines',
    label: 'Maschinen',
    group: 'bereich_a',
    expectedSeedNote: 'Nutzer legt eigene Studio-Geräte an',
  },
  {
    name: 'exercise_setups',
    label: 'Übungs-Setups (versioniert)',
    group: 'bereich_a',
    expectedSeedNote: 'Nutzer legt Setups frei an',
  },
  {
    name: 'programs',
    label: 'Trainingsprogramme',
    group: 'bereich_a',
    expectedSeedNote: 'Programm „Diät“ (Start 15.05.2026)',
  },
  {
    name: 'workout_templates',
    label: 'Trainingsblöcke',
    group: 'bereich_a',
    expectedSeedNote: '6 Blöcke (Push/Pull/Beine A & B)',
  },
  {
    name: 'template_items',
    label: 'Block-Übungen',
    group: 'bereich_a',
    expectedSeedNote: '33 Einträge aus Anhang B',
  },
  {
    name: 'rotation_days',
    label: 'Trainingstage (frei änderbar)',
    group: 'bereich_a',
    expectedSeedNote: '6 Beispiel-Tage (PULL/PUSH/LEGS A & B)',
  },
  {
    name: 'rotation_day_templates',
    label: 'Tag ↔ Block-Zuordnung',
    group: 'bereich_a',
    expectedSeedNote: '6 Start-Zuordnungen',
  },
  {
    name: 'daily_logs',
    label: 'Tagesprotokolle',
    group: 'bereich_b',
    expectedSeedNote: 'Startet leer (Schritt 3)',
  },
  {
    name: 'workouts',
    label: 'Absolvierte Workouts',
    group: 'bruecke_ab',
    expectedSeedNote: 'Startet leer (Schritt 4)',
  },
  {
    name: 'workout_sets',
    label: 'Geloggte Sätze',
    group: 'bruecke_ab',
    expectedSeedNote: 'Startet leer (Schritt 4)',
  },
  {
    name: 'import_batches',
    label: 'Import-Protokolle',
    group: 'bereich_c',
    expectedSeedNote: 'Startet leer (Schritt 5)',
  },
  {
    name: 'hrv_samples',
    label: 'HRV-Rohdaten (Xiaomi)',
    group: 'bereich_c',
    expectedSeedNote: 'Startet leer (Schritt 5)',
  },
];

/**
 * Vollständiges DDL aus docs/SPEC.md Abschnitt 4 (Version 1).
 */
export const SCHEMA_V1_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS app_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    athlete_name TEXT DEFAULT '',
    default_effort_type TEXT NOT NULL DEFAULT 'RIR' CHECK (default_effort_type IN ('RIR', 'RPE')),
    field_config_json TEXT NOT NULL,
    export_columns_json TEXT DEFAULT NULL,
    cardio_exercise_types_json TEXT DEFAULT NULL,
    design_overrides_json TEXT DEFAULT NULL,
    glucose_unit TEXT NOT NULL DEFAULT 'mmol/L' CHECK (glucose_unit IN ('mmol/L', 'mg/dL')),
    export_date_format TEXT NOT NULL DEFAULT 'sheet' CHECK (export_date_format IN ('sheet', 'de'))
);

CREATE TABLE IF NOT EXISTS muscle_groups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS exercises (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    movement TEXT NOT NULL,
    primary_muscle_group_id INTEGER NOT NULL REFERENCES muscle_groups(id),
    equipment TEXT NOT NULL CHECK (equipment IN ('kurzhantel','langhantel','maschine','kabelzug','multipresse','koerpergewicht')),
    load_type TEXT NOT NULL CHECK (load_type IN ('frei','plate_loaded','stack_loaded','kabel')),
    bench_angle TEXT DEFAULT NULL CHECK (bench_angle IN ('flach','schraeg','negativ') OR bench_angle IS NULL),
    body_position TEXT DEFAULT NULL CHECK (body_position IN ('sitzend','stehend','liegend') OR body_position IS NULL),
    cable_height TEXT DEFAULT NULL CHECK (cable_height IN ('oben','mitte','unten') OR cable_height IS NULL),
    variant_note TEXT DEFAULT NULL,
    display_name TEXT DEFAULT NULL,
    is_archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS machines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    manufacturer TEXT DEFAULT NULL,
    manufacture_year INTEGER DEFAULT NULL,
    load_type TEXT DEFAULT NULL CHECK (load_type IN ('plate_loaded','stack_loaded','kabel') OR load_type IS NULL),
    plate_entry_mode TEXT DEFAULT NULL CHECK (plate_entry_mode IN ('total','per_side') OR plate_entry_mode IS NULL),
    has_adjustable_cam INTEGER DEFAULT 0,
    field_overrides TEXT DEFAULT NULL,
    notes TEXT DEFAULT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS exercise_setups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    exercise_id INTEGER NOT NULL REFERENCES exercises(id),
    machine_id INTEGER REFERENCES machines(id) ON DELETE SET NULL,
    setup_label TEXT DEFAULT NULL,
    execution_type TEXT NOT NULL DEFAULT 'bilateral' CHECK (execution_type IN ('bilateral', 'unilateral')),
    unilateral_limb TEXT DEFAULT NULL CHECK (unilateral_limb IN ('arm', 'leg', 'custom') OR unilateral_limb IS NULL),
    custom_left_label TEXT DEFAULT NULL,
    custom_right_label TEXT DEFAULT NULL,
    effort_type_override TEXT DEFAULT NULL CHECK (effort_type_override IN ('RIR', 'RPE') OR effort_type_override IS NULL),
    field_overrides TEXT DEFAULT NULL,
    cam_setting TEXT DEFAULT NULL,
    seat_height TEXT DEFAULT NULL,
    grip_type TEXT DEFAULT NULL,
    grip_height TEXT DEFAULT NULL,
    grip_width TEXT DEFAULT NULL,
    cable_specs TEXT DEFAULT NULL,
    root_setup_id INTEGER DEFAULT NULL REFERENCES exercise_setups(id),
    version INTEGER NOT NULL DEFAULT 1,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS programs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    start_date TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    notes TEXT DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS workout_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    program_id INTEGER NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS template_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    template_id INTEGER NOT NULL REFERENCES workout_templates(id) ON DELETE CASCADE,
    item_order INTEGER NOT NULL,
    exercise_id INTEGER NOT NULL REFERENCES exercises(id),
    default_setup_id INTEGER DEFAULT NULL REFERENCES exercise_setups(id),
    target_sets INTEGER NOT NULL DEFAULT 2,
    rep_min INTEGER DEFAULT NULL,
    rep_max INTEGER DEFAULT NULL,
    set_scheme_json TEXT DEFAULT NULL,
    rest_min_seconds INTEGER DEFAULT NULL,
    rest_max_seconds INTEGER DEFAULT NULL,
    cues TEXT DEFAULT NULL,
    video_url TEXT DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS rotation_days (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    program_id INTEGER NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
    day_index INTEGER NOT NULL,
    label TEXT NOT NULL,
    is_rest_day INTEGER NOT NULL DEFAULT 0,
    UNIQUE (program_id, day_index)
);

CREATE TABLE IF NOT EXISTS rotation_day_templates (
    rotation_day_id INTEGER NOT NULL REFERENCES rotation_days(id) ON DELETE CASCADE,
    template_id INTEGER NOT NULL REFERENCES workout_templates(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (rotation_day_id, template_id)
);

CREATE TABLE IF NOT EXISTS daily_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    log_date TEXT NOT NULL UNIQUE,
    bodyweight_kg REAL DEFAULT NULL,
    weigh_in_time TEXT DEFAULT NULL,
    hunger_score INTEGER DEFAULT NULL CHECK (hunger_score BETWEEN 1 AND 5 OR hunger_score IS NULL),
    cravings_text TEXT DEFAULT NULL,
    off_plan_meals_text TEXT DEFAULT NULL,
    digestion_issues_text TEXT DEFAULT NULL,
    steps INTEGER DEFAULT NULL,
    cardio_minutes INTEGER DEFAULT NULL,
    sleep_duration_minutes INTEGER DEFAULT NULL,
    sleep_quality_score INTEGER DEFAULT NULL CHECK (sleep_quality_score BETWEEN 1 AND 5 OR sleep_quality_score IS NULL),
    bedtime TEXT DEFAULT NULL,
    waketime TEXT DEFAULT NULL,
    energy_score INTEGER DEFAULT NULL CHECK (energy_score BETWEEN 1 AND 5 OR energy_score IS NULL),
    mood_score INTEGER DEFAULT NULL CHECK (mood_score BETWEEN 1 AND 5 OR mood_score IS NULL),
    stress_score INTEGER DEFAULT NULL CHECK (stress_score BETWEEN 1 AND 5 OR stress_score IS NULL),
    recovery_score INTEGER DEFAULT NULL CHECK (recovery_score BETWEEN 1 AND 5 OR recovery_score IS NULL),
    soreness TEXT DEFAULT NULL CHECK (soreness IN ('Ja', 'Nein') OR soreness IS NULL),
    resting_hr_bpm INTEGER DEFAULT NULL,
    hrv_ms REAL DEFAULT NULL,
    bp_systolic INTEGER DEFAULT NULL,
    bp_diastolic INTEGER DEFAULT NULL,
    blood_glucose REAL DEFAULT NULL,
    field_sources_json TEXT DEFAULT NULL,
    hc_last_synced_at TEXT DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS workouts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    daily_log_id INTEGER NOT NULL REFERENCES daily_logs(id) ON DELETE CASCADE,
    rotation_day_id INTEGER DEFAULT NULL REFERENCES rotation_days(id) ON DELETE SET NULL,
    workout_date TEXT NOT NULL,
    title TEXT NOT NULL,
    strength_performance_rating INTEGER DEFAULT NULL CHECK (strength_performance_rating BETWEEN 1 AND 5 OR strength_performance_rating IS NULL),
    workout_notes TEXT DEFAULT NULL,
    started_at TEXT DEFAULT NULL,
    finished_at TEXT DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS workout_sets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    workout_id INTEGER NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
    setup_id INTEGER NOT NULL REFERENCES exercise_setups(id),
    template_item_id INTEGER DEFAULT NULL REFERENCES template_items(id) ON DELETE SET NULL,
    set_order INTEGER NOT NULL,
    side TEXT NOT NULL DEFAULT 'both' CHECK (side IN ('both', 'left', 'right')),
    set_type TEXT NOT NULL DEFAULT 'working' CHECK (set_type IN ('warmup', 'feeder', 'working', 'top_set', 'backoff')),
    load_kg REAL NOT NULL DEFAULT 0,
    added_weight_kg REAL NOT NULL DEFAULT 0,
    reps_full INTEGER NOT NULL,
    reps_partials INTEGER NOT NULL DEFAULT 0,
    effort_type TEXT NOT NULL DEFAULT 'RIR' CHECK (effort_type IN ('RIR', 'RPE')),
    effort_value REAL DEFAULT NULL,
    tempo TEXT DEFAULT NULL,
    rest_seconds INTEGER DEFAULT NULL,
    intensity_technique TEXT DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS import_batches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source TEXT NOT NULL CHECK (source IN ('xiaomi_csv', 'health_connect')),
    file_name TEXT DEFAULT NULL,
    imported_at TEXT DEFAULT CURRENT_TIMESTAMP,
    date_from TEXT DEFAULT NULL,
    date_to TEXT DEFAULT NULL,
    rows_total INTEGER DEFAULT 0,
    rows_used INTEGER DEFAULT 0,
    rows_rejected INTEGER DEFAULT 0,
    report_json TEXT DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS hrv_samples (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_id INTEGER NOT NULL REFERENCES import_batches(id) ON DELETE CASCADE,
    measured_at TEXT NOT NULL,
    log_date TEXT NOT NULL,
    source_key TEXT NOT NULL,
    hrv_ms REAL NOT NULL,
    UNIQUE (measured_at, source_key)
);

CREATE INDEX IF NOT EXISTS idx_sets_setup ON workout_sets(setup_id);
CREATE INDEX IF NOT EXISTS idx_workouts_date ON workouts(workout_date);
CREATE INDEX IF NOT EXISTS idx_hrv_date ON hrv_samples(log_date);
`;

/**
 * Migration 1 -> 2 (nicht-destruktiv): Gegessene Tageskalorien & Makronährstoffe
 * (manuell oder über Health Connect NutritionRecord aus YAZIO, FDDB, Cronometer u. a.).
 */
export const SCHEMA_V2_MIGRATION_SQL = `
ALTER TABLE daily_logs ADD COLUMN calories_kcal INTEGER DEFAULT NULL;
ALTER TABLE daily_logs ADD COLUMN protein_g REAL DEFAULT NULL;
ALTER TABLE daily_logs ADD COLUMN carbs_g REAL DEFAULT NULL;
ALTER TABLE daily_logs ADD COLUMN fat_g REAL DEFAULT NULL;
`;

export const SCHEMA_LATEST_SQL = `${SCHEMA_V1_SQL}\n${SCHEMA_V2_MIGRATION_SQL}`;

export interface SqliteMigration {
  fromVersion: number;
  toVersion: number;
  description: string;
  sql: string;
}

/**
 * Explizite nicht-destruktive Migrations-Kette (gespiegelt aus DatabaseMigrations.kt).
 * Neue Schema-Änderungen werden hier als deterministische ALTER/CREATE-Schritte ergänzt.
 */
export const DATABASE_MIGRATIONS: ReadonlyArray<SqliteMigration> = [
  {
    fromVersion: 0,
    toVersion: 1,
    description:
      'Initiales Schema (15 Tabellen, 3 Indizes, CHECK-Regeln, Fremdschlüssel)',
    sql: SCHEMA_V1_SQL,
  },
  {
    fromVersion: 1,
    toVersion: 2,
    description:
      'Ernährung in daily_logs (gegessene Kalorien, Eiweiß, Kohlenhydrate & Fett)',
    sql: SCHEMA_V2_MIGRATION_SQL,
  },
];
