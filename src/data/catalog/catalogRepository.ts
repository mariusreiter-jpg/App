import type { Database } from 'sql.js';
import {
  getLocalSqliteDb,
  persistLocalSqliteDb,
} from '../db/sqliteDatabase';
import { buildExerciseDisplayName } from '../db/seed';
import {
  type BenchAngle,
  type BodyPosition,
  type CableHeight,
  type CatalogSettings,
  type EffortType,
  type EquipmentType,
  type ExecutionType,
  type ExerciseInput,
  type ExerciseLoadType,
  type ExerciseRecord,
  type ExerciseSetupInput,
  type ExerciseSetupRecord,
  type GlobalFieldConfig,
  type MachineInput,
  type MachineLoadType,
  type MachineRecord,
  type MuscleGroup,
  type PlateEntryMode,
  type SetupVersionGroup,
  type UnilateralLimb,
  parseFieldOverrides,
  parseGlobalFieldConfig,
  serializeFieldOverrides,
} from './types';

function getLastInsertId(db: Database): number {
  const res = db.exec('SELECT last_insert_rowid()');
  return Number(res[0]?.values[0]?.[0] ?? 0);
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** ===== EINSTELLUNGEN (SPEC 3.1) ===== */

export async function getCatalogSettings(): Promise<CatalogSettings> {
  const db = await getLocalSqliteDb();
  const res = db.exec(
    'SELECT default_effort_type, field_config_json FROM app_settings WHERE id = 1'
  );
  const row = res[0]?.values[0];
  const defaultEffortType: EffortType =
    row && String(row[0]) === 'RPE' ? 'RPE' : 'RIR';
  const fieldConfig = parseGlobalFieldConfig(row ? String(row[1]) : null);
  return { defaultEffortType, fieldConfig };
}

export async function updateGlobalEffortType(
  effortType: EffortType
): Promise<CatalogSettings> {
  if (effortType !== 'RIR' && effortType !== 'RPE') {
    throw new Error('Ungültige Standard-Metrik (erlaubt: RIR oder RPE).');
  }
  const db = await getLocalSqliteDb();
  db.run('UPDATE app_settings SET default_effort_type = ? WHERE id = 1', [
    effortType,
  ]);
  await persistLocalSqliteDb();
  return getCatalogSettings();
}

export async function updateGlobalFieldConfig(
  nextConfig: GlobalFieldConfig
): Promise<CatalogSettings> {
  const db = await getLocalSqliteDb();
  db.run('UPDATE app_settings SET field_config_json = ? WHERE id = 1', [
    JSON.stringify(nextConfig),
  ]);
  await persistLocalSqliteDb();
  return getCatalogSettings();
}

/** ===== MUSKELGRUPPEN & ÜBUNGSKATALOG (SPEC 3.5) ===== */

export async function listMuscleGroups(): Promise<MuscleGroup[]> {
  const db = await getLocalSqliteDb();
  const res = db.exec(
    'SELECT id, name, sort_order FROM muscle_groups ORDER BY sort_order ASC, name ASC'
  );
  return (res[0]?.values ?? []).map((row) => ({
    id: Number(row[0]),
    name: String(row[1]),
    sortOrder: Number(row[2]),
  }));
}

/**
 * Legt eine eigene Muskelgruppe (z. B. Adduktoren, Abduktoren, Nacken, Unterarme) lokal an.
 * Existiert der Name bereits (case-insensitive), wird die bestehende Gruppe zurückgegeben.
 */
export async function createMuscleGroup(name: string): Promise<MuscleGroup> {
  const trimmed = name.trim();
  if (!trimmed) {
    throw new Error('Bitte einen Namen für die Muskelgruppe angeben.');
  }
  const db = await getLocalSqliteDb();

  const existingRes = db.exec(
    'SELECT id, name, sort_order FROM muscle_groups WHERE LOWER(name) = LOWER(?) LIMIT 1',
    [trimmed]
  );
  const existing = existingRes[0]?.values[0];
  if (existing) {
    return {
      id: Number(existing[0]),
      name: String(existing[1]),
      sortOrder: Number(existing[2]),
    };
  }

  const maxRes = db.exec(
    'SELECT COALESCE(MAX(sort_order), 0) FROM muscle_groups'
  );
  const nextOrder = Number(maxRes[0]?.values[0]?.[0] ?? 0) + 1;

  db.run('INSERT INTO muscle_groups (name, sort_order) VALUES (?, ?)', [
    trimmed,
    nextOrder,
  ]);
  const newId = getLastInsertId(db);
  await persistLocalSqliteDb();
  return { id: newId, name: trimmed, sortOrder: nextOrder };
}

export async function deleteMuscleGroupIfUnused(id: number): Promise<void> {
  const db = await getLocalSqliteDb();
  const countRes = db.exec(
    'SELECT COUNT(*) FROM exercises WHERE primary_muscle_group_id = ?',
    [id]
  );
  const usedCount = Number(countRes[0]?.values[0]?.[0] ?? 0);
  if (usedCount > 0) {
    throw new Error(
      `Diese Muskelgruppe wird noch von ${usedCount} Übung${usedCount === 1 ? '' : 'en'} verwendet.`
    );
  }
  db.run('DELETE FROM muscle_groups WHERE id = ?', [id]);
  await persistLocalSqliteDb();
}

export async function listExercises(
  includeArchived = false
): Promise<ExerciseRecord[]> {
  const db = await getLocalSqliteDb();
  const whereClause = includeArchived ? '' : 'WHERE e.is_archived = 0';
  const res = db.exec(`
    SELECT
      e.id,
      e.movement,
      e.primary_muscle_group_id,
      mg.name AS muscle_group_name,
      e.equipment,
      e.load_type,
      e.bench_angle,
      e.body_position,
      e.cable_height,
      e.variant_note,
      e.display_name,
      e.is_archived,
      e.created_at,
      (
        SELECT COUNT(*)
        FROM exercise_setups es
        WHERE es.exercise_id = e.id AND es.is_active = 1
      ) AS active_setup_count
    FROM exercises e
    JOIN muscle_groups mg ON mg.id = e.primary_muscle_group_id
    ${whereClause}
    ORDER BY mg.sort_order ASC, e.movement ASC, e.id ASC
  `);

  return (res[0]?.values ?? []).map((row) => {
    const movement = String(row[1]);
    const equipment = String(row[4]) as EquipmentType;
    const loadType = String(row[5]) as ExerciseLoadType;
    const benchAngle = row[6] ? (String(row[6]) as BenchAngle) : null;
    const bodyPosition = row[7] ? (String(row[7]) as BodyPosition) : null;
    const cableHeight = row[8] ? (String(row[8]) as CableHeight) : null;
    const variantNote = row[9] ? String(row[9]) : null;
    const displayName = row[10] ? String(row[10]) : null;

    const autoDisplayName = buildExerciseDisplayName({
      movement,
      equipment,
      load_type: loadType,
      bench_angle: benchAngle,
      body_position: bodyPosition,
      cable_height: cableHeight,
      variant_note: variantNote,
      display_name: null,
    });

    return {
      id: Number(row[0]),
      movement,
      primaryMuscleGroupId: Number(row[2]),
      muscleGroupName: String(row[3]),
      equipment,
      loadType,
      benchAngle,
      bodyPosition,
      cableHeight,
      variantNote,
      displayName,
      autoDisplayName,
      resolvedDisplayName: displayName ?? autoDisplayName,
      isArchived: Number(row[11]) === 1,
      createdAt: String(row[12] ?? ''),
      activeSetupCount: Number(row[13] ?? 0),
    };
  });
}

export async function createExercise(input: ExerciseInput): Promise<number> {
  const movement = input.movement.trim();
  if (!movement) {
    throw new Error('Bitte eine Bewegung angeben.');
  }
  const db = await getLocalSqliteDb();
  db.run(
    `INSERT INTO exercises (
      movement, primary_muscle_group_id, equipment, load_type,
      bench_angle, body_position, cable_height, variant_note, display_name
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      movement,
      input.primaryMuscleGroupId,
      input.equipment,
      input.loadType,
      input.benchAngle,
      input.bodyPosition,
      input.cableHeight,
      normalizeOptionalText(input.variantNote),
      normalizeOptionalText(input.displayName),
    ]
  );
  const newId = getLastInsertId(db);
  await persistLocalSqliteDb();
  return newId;
}

export async function updateExercise(
  id: number,
  input: ExerciseInput
): Promise<void> {
  const movement = input.movement.trim();
  if (!movement) {
    throw new Error('Bitte eine Bewegung angeben.');
  }
  const db = await getLocalSqliteDb();
  db.run(
    `UPDATE exercises
     SET movement = ?,
         primary_muscle_group_id = ?,
         equipment = ?,
         load_type = ?,
         bench_angle = ?,
         body_position = ?,
         cable_height = ?,
         variant_note = ?,
         display_name = ?
     WHERE id = ?`,
    [
      movement,
      input.primaryMuscleGroupId,
      input.equipment,
      input.loadType,
      input.benchAngle,
      input.bodyPosition,
      input.cableHeight,
      normalizeOptionalText(input.variantNote),
      normalizeOptionalText(input.displayName),
      id,
    ]
  );
  await persistLocalSqliteDb();
}

export async function setExerciseArchived(
  id: number,
  archived: boolean
): Promise<void> {
  const db = await getLocalSqliteDb();
  db.run('UPDATE exercises SET is_archived = ? WHERE id = ?', [
    archived ? 1 : 0,
    id,
  ]);
  await persistLocalSqliteDb();
}

/** ===== MASCHINEN (SPEC 3.1, 3.2, 3.5) ===== */

export async function listMachines(): Promise<MachineRecord[]> {
  const db = await getLocalSqliteDb();
  const res = db.exec(`
    SELECT
      id, name, manufacturer, manufacture_year, load_type,
      plate_entry_mode, has_adjustable_cam, field_overrides, notes, created_at
    FROM machines
    ORDER BY name ASC, id ASC
  `);

  return (res[0]?.values ?? []).map((row) => ({
    id: Number(row[0]),
    name: String(row[1]),
    manufacturer: row[2] ? String(row[2]) : null,
    manufactureYear: row[3] !== null && row[3] !== undefined ? Number(row[3]) : null,
    loadType: row[4] ? (String(row[4]) as MachineLoadType) : null,
    plateEntryMode: row[5] ? (String(row[5]) as PlateEntryMode) : null,
    hasAdjustableCam: Number(row[6] ?? 0) === 1,
    fieldOverrides: parseFieldOverrides(row[7] ? String(row[7]) : null),
    notes: row[8] ? String(row[8]) : null,
    createdAt: String(row[9] ?? ''),
  }));
}

export async function createMachine(input: MachineInput): Promise<number> {
  const name = input.name.trim();
  if (!name) {
    throw new Error('Bitte einen Maschinennamen angeben.');
  }
  const plateMode: PlateEntryMode | null =
    input.loadType === 'plate_loaded' ? (input.plateEntryMode ?? 'total') : null;

  const db = await getLocalSqliteDb();
  db.run(
    `INSERT INTO machines (
      name, manufacturer, manufacture_year, load_type,
      plate_entry_mode, has_adjustable_cam, field_overrides, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      name,
      normalizeOptionalText(input.manufacturer),
      input.manufactureYear,
      input.loadType,
      plateMode,
      input.hasAdjustableCam ? 1 : 0,
      serializeFieldOverrides(input.fieldOverrides),
      normalizeOptionalText(input.notes),
    ]
  );
  const newId = getLastInsertId(db);
  await persistLocalSqliteDb();
  return newId;
}

export async function updateMachine(
  id: number,
  input: MachineInput
): Promise<void> {
  const name = input.name.trim();
  if (!name) {
    throw new Error('Bitte einen Maschinennamen angeben.');
  }
  const plateMode: PlateEntryMode | null =
    input.loadType === 'plate_loaded' ? (input.plateEntryMode ?? 'total') : null;

  const db = await getLocalSqliteDb();
  db.run(
    `UPDATE machines
     SET name = ?,
         manufacturer = ?,
         manufacture_year = ?,
         load_type = ?,
         plate_entry_mode = ?,
         has_adjustable_cam = ?,
         field_overrides = ?,
         notes = ?
     WHERE id = ?`,
    [
      name,
      normalizeOptionalText(input.manufacturer),
      input.manufactureYear,
      input.loadType,
      plateMode,
      input.hasAdjustableCam ? 1 : 0,
      serializeFieldOverrides(input.fieldOverrides),
      normalizeOptionalText(input.notes),
      id,
    ]
  );
  await persistLocalSqliteDb();
}

export async function deleteMachine(id: number): Promise<void> {
  const db = await getLocalSqliteDb();
  // ON DELETE SET NULL löst Referenzen in exercise_setups sauber auf
  db.run('DELETE FROM machines WHERE id = ?', [id]);
  await persistLocalSqliteDb();
}

/** ===== ÜBUNGS-SETUPS & VERSIONIERUNG (SPEC 3.1, 3.2, 3.3, 3.4) ===== */

function mapSetupRow(row: unknown[]): ExerciseSetupRecord {
  return {
    id: Number(row[0]),
    exerciseId: Number(row[1]),
    machineId: row[2] !== null && row[2] !== undefined ? Number(row[2]) : null,
    machineName: row[3] ? String(row[3]) : null,
    setupLabel: row[4] ? String(row[4]) : null,
    executionType: String(row[5]) as ExecutionType,
    unilateralLimb: row[6] ? (String(row[6]) as UnilateralLimb) : null,
    customLeftLabel: row[7] ? String(row[7]) : null,
    customRightLabel: row[8] ? String(row[8]) : null,
    effortTypeOverride: row[9] ? (String(row[9]) as EffortType) : null,
    fieldOverrides: parseFieldOverrides(row[10] ? String(row[10]) : null),
    camSetting: row[11] ? String(row[11]) : null,
    seatHeight: row[12] ? String(row[12]) : null,
    gripType: row[13] ? String(row[13]) : null,
    gripHeight: row[14] ? String(row[14]) : null,
    gripWidth: row[15] ? String(row[15]) : null,
    cableSpecs: row[16] ? String(row[16]) : null,
    rootSetupId:
      row[17] !== null && row[17] !== undefined ? Number(row[17]) : null,
    version: Number(row[18]),
    isActive: Number(row[19]) === 1,
    createdAt: String(row[20] ?? ''),
  };
}

export async function listSetupGroupsForExercise(
  exerciseId: number
): Promise<SetupVersionGroup[]> {
  const db = await getLocalSqliteDb();
  const res = db.exec(
    `
    SELECT
      es.id,
      es.exercise_id,
      es.machine_id,
      m.name AS machine_name,
      es.setup_label,
      es.execution_type,
      es.unilateral_limb,
      es.custom_left_label,
      es.custom_right_label,
      es.effort_type_override,
      es.field_overrides,
      es.cam_setting,
      es.seat_height,
      es.grip_type,
      es.grip_height,
      es.grip_width,
      es.cable_specs,
      es.root_setup_id,
      es.version,
      es.is_active,
      es.created_at
    FROM exercise_setups es
    LEFT JOIN machines m ON m.id = es.machine_id
    WHERE es.exercise_id = ?
    ORDER BY COALESCE(es.root_setup_id, es.id) ASC, es.version DESC, es.id DESC
  `,
    [exerciseId]
  );

  const all = (res[0]?.values ?? []).map((row) => mapSetupRow(row));
  const grouped = new Map<number, ExerciseSetupRecord[]>();

  for (const item of all) {
    const rootId = item.rootSetupId ?? item.id;
    const list = grouped.get(rootId) ?? [];
    list.push(item);
    grouped.set(rootId, list);
  }

  const groups: SetupVersionGroup[] = [];
  for (const [rootId, versions] of grouped.entries()) {
    const sorted = [...versions].sort((a, b) => b.version - a.version);
    const active = sorted.find((v) => v.isActive) ?? sorted[0];
    groups.push({ rootId, active, versions: sorted });
  }

  return groups;
}

export async function createSetup(input: ExerciseSetupInput): Promise<number> {
  const db = await getLocalSqliteDb();
  const unilateralLimb =
    input.executionType === 'unilateral' ? (input.unilateralLimb ?? 'arm') : null;
  const customLeft =
    input.executionType === 'unilateral' && unilateralLimb === 'custom'
      ? normalizeOptionalText(input.customLeftLabel)
      : null;
  const customRight =
    input.executionType === 'unilateral' && unilateralLimb === 'custom'
      ? normalizeOptionalText(input.customRightLabel)
      : null;

  db.run(
    `INSERT INTO exercise_setups (
      exercise_id, machine_id, setup_label, execution_type, unilateral_limb,
      custom_left_label, custom_right_label, effort_type_override, field_overrides,
      cam_setting, seat_height, grip_type, grip_height, grip_width, cable_specs,
      root_setup_id, version, is_active
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 1, 1)`,
    [
      input.exerciseId,
      input.machineId,
      normalizeOptionalText(input.setupLabel),
      input.executionType,
      unilateralLimb,
      customLeft,
      customRight,
      input.effortTypeOverride,
      serializeFieldOverrides(input.fieldOverrides),
      normalizeOptionalText(input.camSetting),
      normalizeOptionalText(input.seatHeight),
      normalizeOptionalText(input.gripType),
      normalizeOptionalText(input.gripHeight),
      normalizeOptionalText(input.gripWidth),
      normalizeOptionalText(input.cableSpecs),
    ]
  );

  const newId = getLastInsertId(db);
  await persistLocalSqliteDb();
  return newId;
}

/**
 * SPEC 3.3 Setup-Versionierung:
 * Änderung an einem Setup überschreibt NIEMALS die alte Zeile!
 * Alte Zeile -> is_active = 0; neue Zeile -> version + 1, is_active = 1, root_setup_id beibehalten.
 */
export async function updateSetupAsNewVersion(
  activeSetupId: number,
  input: ExerciseSetupInput
): Promise<{ newSetupId: number; newVersion: number }> {
  const db = await getLocalSqliteDb();

  db.run('BEGIN TRANSACTION');
  try {
    const existingRes = db.exec(
      'SELECT id, root_setup_id, version FROM exercise_setups WHERE id = ? LIMIT 1',
      [activeSetupId]
    );
    const existing = existingRes[0]?.values[0];
    if (!existing) {
      throw new Error('Das zu bearbeitende Setup wurde nicht gefunden.');
    }

    const oldId = Number(existing[0]);
    const rootId =
      existing[1] !== null && existing[1] !== undefined
        ? Number(existing[1])
        : oldId;
    const nextVersion = Number(existing[2]) + 1;

    // 1. Alte aktive Version deaktivieren (Daten bleiben erhalten)
    db.run(
      'UPDATE exercise_setups SET is_active = 0 WHERE id = ? OR root_setup_id = ?',
      [rootId, rootId]
    );

    const unilateralLimb =
      input.executionType === 'unilateral'
        ? (input.unilateralLimb ?? 'arm')
        : null;
    const customLeft =
      input.executionType === 'unilateral' && unilateralLimb === 'custom'
        ? normalizeOptionalText(input.customLeftLabel)
        : null;
    const customRight =
      input.executionType === 'unilateral' && unilateralLimb === 'custom'
        ? normalizeOptionalText(input.customRightLabel)
        : null;

    // 2. Neue Version (version + 1) als aktiv einfügen
    db.run(
      `INSERT INTO exercise_setups (
        exercise_id, machine_id, setup_label, execution_type, unilateral_limb,
        custom_left_label, custom_right_label, effort_type_override, field_overrides,
        cam_setting, seat_height, grip_type, grip_height, grip_width, cable_specs,
        root_setup_id, version, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        input.exerciseId,
        input.machineId,
        normalizeOptionalText(input.setupLabel),
        input.executionType,
        unilateralLimb,
        customLeft,
        customRight,
        input.effortTypeOverride,
        serializeFieldOverrides(input.fieldOverrides),
        normalizeOptionalText(input.camSetting),
        normalizeOptionalText(input.seatHeight),
        normalizeOptionalText(input.gripType),
        normalizeOptionalText(input.gripHeight),
        normalizeOptionalText(input.gripWidth),
        normalizeOptionalText(input.cableSpecs),
        rootId,
        nextVersion,
      ]
    );

    const newSetupId = getLastInsertId(db);
    db.run('COMMIT');
    await persistLocalSqliteDb();
    return { newSetupId, newVersion: nextVersion };
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
}
