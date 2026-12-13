import type { Database } from 'sql.js';
import {
  getLocalSqliteDb,
  persistLocalSqliteDb,
} from '../db/sqliteDatabase';
import { buildExerciseDisplayName } from '../db/seed';
import type {
  EffortType,
  EquipmentType,
  ExerciseLoadType,
} from '../catalog/types';
import {
  type ActiveProgramPlan,
  type CreateTrainingSplitInput,
  type PreviousSessionSummary,
  type ProgramRecord,
  type RotationDayRecord,
  type SetSide,
  type SetType,
  type SplitSummaryRecord,
  type TemplateItemRecord,
  type WorkoutRecord,
  type WorkoutSetInput,
  type WorkoutSetRecord,
  type WorkoutTemplateRecord,
  isWorkingSetType,
  parseSetScheme,
} from './types';

function getLastInsertId(db: Database): number {
  const res = db.exec('SELECT last_insert_rowid()');
  return Number(res[0]?.values[0]?.[0] ?? 0);
}

/** Aktuelles lokales Datum YYYY-MM-DD (Europe/Berlin). */
export function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalNowIso(): string {
  const now = new Date();
  const date = getLocalTodayIso();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `${date}T${hh}:${mm}:${ss}`;
}

/** ===== TRAININGSPLAN & TRAININGSTAGE (SPEC 3.6) ===== */

export async function getActiveProgramPlan(): Promise<ActiveProgramPlan> {
  const db = await getLocalSqliteDb();

  let progRes = db.exec(
    'SELECT id, name, start_date, is_active, notes FROM programs WHERE is_active = 1 ORDER BY id ASC LIMIT 1'
  );
  if (!progRes[0]?.values[0]) {
    progRes = db.exec(
      'SELECT id, name, start_date, is_active, notes FROM programs ORDER BY id ASC LIMIT 1'
    );
  }

  let program: ProgramRecord;
  if (!progRes[0]?.values[0]) {
    const today = getLocalTodayIso();
    db.run(
      'INSERT INTO programs (name, start_date, is_active, notes) VALUES (?, ?, 1, NULL)',
      ['Mein Trainingsplan', today]
    );
    const id = getLastInsertId(db);
    await persistLocalSqliteDb();
    program = {
      id,
      name: 'Mein Trainingsplan',
      startDate: today,
      isActive: true,
      notes: null,
    };
  } else {
    const row = progRes[0].values[0];
    program = {
      id: Number(row[0]),
      name: String(row[1]),
      startDate: String(row[2]),
      isActive: Number(row[3]) === 1,
      notes: row[4] ? String(row[4]) : null,
    };
  }

  // Alle Blöcke (workout_templates)
  const tmplRes = db.exec(
    'SELECT id, program_id, name, sort_order FROM workout_templates WHERE program_id = ? ORDER BY sort_order ASC, id ASC',
    [program.id]
  );

  // Alle Block-Übungen (template_items) inkl. Übungsnamen
  const itemsRes = db.exec(
    `
    SELECT
      ti.id,
      ti.template_id,
      wt.name AS template_name,
      ti.item_order,
      ti.exercise_id,
      e.movement,
      e.equipment,
      e.load_type,
      e.bench_angle,
      e.body_position,
      e.cable_height,
      e.variant_note,
      e.display_name,
      mg.name AS muscle_group_name,
      ti.default_setup_id,
      ti.target_sets,
      ti.rep_min,
      ti.rep_max,
      ti.set_scheme_json,
      ti.rest_min_seconds,
      ti.rest_max_seconds,
      ti.cues,
      ti.video_url
    FROM template_items ti
    JOIN workout_templates wt ON wt.id = ti.template_id
    JOIN exercises e ON e.id = ti.exercise_id
    JOIN muscle_groups mg ON mg.id = e.primary_muscle_group_id
    WHERE wt.program_id = ?
    ORDER BY wt.sort_order ASC, ti.item_order ASC, ti.id ASC
  `,
    [program.id]
  );

  const itemsByTemplate = new Map<number, TemplateItemRecord[]>();
  for (const row of itemsRes[0]?.values ?? []) {
    const templateId = Number(row[1]);
    const displayName = buildExerciseDisplayName({
      movement: String(row[5]),
      equipment: String(row[6]),
      load_type: String(row[7]),
      bench_angle: row[8] ? String(row[8]) : null,
      body_position: row[9] ? String(row[9]) : null,
      cable_height: row[10] ? String(row[10]) : null,
      variant_note: row[11] ? String(row[11]) : null,
      display_name: row[12] ? String(row[12]) : null,
    });
    const record: TemplateItemRecord = {
      id: Number(row[0]),
      templateId,
      templateName: String(row[2]),
      itemOrder: Number(row[3]),
      exerciseId: Number(row[4]),
      exerciseDisplayName: displayName,
      muscleGroupName: String(row[13]),
      equipment: String(row[6]) as EquipmentType,
      loadType: String(row[7]) as ExerciseLoadType,
      defaultSetupId:
        row[14] !== null && row[14] !== undefined ? Number(row[14]) : null,
      targetSets: Number(row[15]),
      repMin:
        row[16] !== null && row[16] !== undefined ? Number(row[16]) : null,
      repMax:
        row[17] !== null && row[17] !== undefined ? Number(row[17]) : null,
      setScheme: parseSetScheme(row[18] ? String(row[18]) : null),
      restMinSeconds:
        row[19] !== null && row[19] !== undefined ? Number(row[19]) : null,
      restMaxSeconds:
        row[20] !== null && row[20] !== undefined ? Number(row[20]) : null,
      cues: row[21] ? String(row[21]) : null,
      videoUrl: row[22] ? String(row[22]) : null,
    };
    const arr = itemsByTemplate.get(templateId) ?? [];
    arr.push(record);
    itemsByTemplate.set(templateId, arr);
  }

  const templates: WorkoutTemplateRecord[] = (tmplRes[0]?.values ?? []).map(
    (row) => {
      const id = Number(row[0]);
      return {
        id,
        programId: Number(row[1]),
        name: String(row[2]),
        sortOrder: Number(row[3]),
        items: itemsByTemplate.get(id) ?? [],
      };
    }
  );
  const templateMap = new Map(templates.map((t) => [t.id, t]));

  // Alle Trainingstage (rotation_days) inkl. frei zugeordneter Blöcke
  const daysRes = db.exec(
    'SELECT id, program_id, day_index, label, is_rest_day FROM rotation_days WHERE program_id = ? ORDER BY day_index ASC, id ASC',
    [program.id]
  );

  const linkRes = db.exec(
    `
    SELECT rdt.rotation_day_id, rdt.template_id, rdt.sort_order
    FROM rotation_day_templates rdt
    JOIN rotation_days rd ON rd.id = rdt.rotation_day_id
    WHERE rd.program_id = ?
    ORDER BY rdt.rotation_day_id ASC, rdt.sort_order ASC
  `,
    [program.id]
  );

  const linksByDay = new Map<number, number[]>();
  for (const row of linkRes[0]?.values ?? []) {
    const dayId = Number(row[0]);
    const tmplId = Number(row[1]);
    const arr = linksByDay.get(dayId) ?? [];
    arr.push(tmplId);
    linksByDay.set(dayId, arr);
  }

  const rotationDays: RotationDayRecord[] = (daysRes[0]?.values ?? []).map(
    (row) => {
      const id = Number(row[0]);
      const templateIds = linksByDay.get(id) ?? [];
      return {
        id,
        programId: Number(row[1]),
        dayIndex: Number(row[2]),
        label: String(row[3]),
        isRestDay: Number(row[4]) === 1,
        templateIds,
        templates: templateIds
          .map((tid) => templateMap.get(tid))
          .filter((t): t is WorkoutTemplateRecord => Boolean(t)),
      };
    }
  );

  return { program, templates, rotationDays };
}

export async function createRotationDay(
  programId: number,
  label: string,
  templateIds: number[]
): Promise<number> {
  const cleanLabel = label.trim();
  if (!cleanLabel) {
    throw new Error('Bitte einen Namen für den Trainingstag angeben.');
  }
  const db = await getLocalSqliteDb();
  db.run('BEGIN TRANSACTION');
  try {
    const maxRes = db.exec(
      'SELECT COALESCE(MAX(day_index), 0) FROM rotation_days WHERE program_id = ?',
      [programId]
    );
    const nextIndex = Number(maxRes[0]?.values[0]?.[0] ?? 0) + 1;

    db.run(
      'INSERT INTO rotation_days (program_id, day_index, label, is_rest_day) VALUES (?, ?, ?, 0)',
      [programId, nextIndex, cleanLabel]
    );
    const dayId = getLastInsertId(db);

    const uniqueIds = Array.from(new Set(templateIds));
    uniqueIds.forEach((tmplId, idx) => {
      db.run(
        'INSERT INTO rotation_day_templates (rotation_day_id, template_id, sort_order) VALUES (?, ?, ?)',
        [dayId, tmplId, idx + 1]
      );
    });

    db.run('COMMIT');
    await persistLocalSqliteDb();
    return dayId;
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
}

export async function updateRotationDay(
  dayId: number,
  label: string,
  templateIds: number[]
): Promise<void> {
  const cleanLabel = label.trim();
  if (!cleanLabel) {
    throw new Error('Bitte einen Namen für den Trainingstag angeben.');
  }
  const db = await getLocalSqliteDb();
  db.run('BEGIN TRANSACTION');
  try {
    db.run('UPDATE rotation_days SET label = ? WHERE id = ?', [
      cleanLabel,
      dayId,
    ]);
    db.run('DELETE FROM rotation_day_templates WHERE rotation_day_id = ?', [
      dayId,
    ]);
    const uniqueIds = Array.from(new Set(templateIds));
    uniqueIds.forEach((tmplId, idx) => {
      db.run(
        'INSERT INTO rotation_day_templates (rotation_day_id, template_id, sort_order) VALUES (?, ?, ?)',
        [dayId, tmplId, idx + 1]
      );
    });
    db.run('COMMIT');
    await persistLocalSqliteDb();
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
}

export async function deleteRotationDay(dayId: number): Promise<void> {
  const db = await getLocalSqliteDb();
  db.run('UPDATE workouts SET rotation_day_id = NULL WHERE rotation_day_id = ?', [
    dayId,
  ]);
  db.run('DELETE FROM rotation_days WHERE id = ?', [dayId]);
  await persistLocalSqliteDb();
}

export async function reorderRotationDays(
  programId: number,
  orderedDayIds: number[]
): Promise<void> {
  if (orderedDayIds.length === 0) return;
  const db = await getLocalSqliteDb();
  db.run('BEGIN TRANSACTION');
  try {
    // Phase 1: negative temporäre Indizes, um UNIQUE(program_id, day_index) sauber zu umgehen
    orderedDayIds.forEach((dayId, idx) => {
      db.run(
        'UPDATE rotation_days SET day_index = ? WHERE id = ? AND program_id = ?',
        [-(idx + 1), dayId, programId]
      );
    });
    // Phase 2: endgültige Reihenfolge 1..N setzen
    orderedDayIds.forEach((dayId, idx) => {
      db.run(
        'UPDATE rotation_days SET day_index = ? WHERE id = ? AND program_id = ?',
        [idx + 1, dayId, programId]
      );
    });
    db.run('COMMIT');
    await persistLocalSqliteDb();
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
}

export interface EditableTemplateExerciseInput {
  templateItemId?: number | null;
  exerciseId: number;
  targetSets: number;
  repMin: number | null;
  repMax: number | null;
}

export async function updateTemplateExercises(
  templateId: number,
  items: EditableTemplateExerciseInput[]
): Promise<void> {
  const db = await getLocalSqliteDb();
  db.run('BEGIN TRANSACTION');
  try {
    const existingRes = db.exec(
      `SELECT id, exercise_id, target_sets, rep_min, rep_max, set_scheme_json
       FROM template_items
       WHERE template_id = ?`,
      [templateId]
    );

    const existingMap = new Map<
      number,
      {
        exerciseId: number;
        targetSets: number;
        repMin: number | null;
        repMax: number | null;
        setSchemeJson: string | null;
      }
    >();
    for (const r of existingRes[0]?.values ?? []) {
      existingMap.set(Number(r[0]), {
        exerciseId: Number(r[1]),
        targetSets: Number(r[2]),
        repMin: r[3] !== null && r[3] !== undefined ? Number(r[3]) : null,
        repMax: r[4] !== null && r[4] !== undefined ? Number(r[4]) : null,
        setSchemeJson: r[5] ? String(r[5]) : null,
      });
    }

    const keptIds = new Set<number>();
    items.forEach((item, idx) => {
      const order = idx + 1;
      const safeSets = Math.max(1, Math.min(12, Math.round(item.targetSets)));
      const safeMin =
        item.repMin !== null && Number.isFinite(item.repMin) && item.repMin > 0
          ? Math.round(item.repMin)
          : null;
      const safeMax =
        item.repMax !== null && Number.isFinite(item.repMax) && item.repMax > 0
          ? Math.round(item.repMax)
          : null;

      if (item.templateItemId && existingMap.has(item.templateItemId)) {
        const prev = existingMap.get(item.templateItemId)!;
        keptIds.add(item.templateItemId);

        const exerciseChanged = prev.exerciseId !== item.exerciseId;
        const targetsChanged =
          exerciseChanged ||
          prev.targetSets !== safeSets ||
          prev.repMin !== safeMin ||
          prev.repMax !== safeMax;

        db.run(
          `UPDATE template_items
           SET item_order = ?,
               exercise_id = ?,
               default_setup_id = CASE WHEN ? = 1 THEN NULL ELSE default_setup_id END,
               target_sets = ?,
               rep_min = ?,
               rep_max = ?,
               set_scheme_json = ?
           WHERE id = ? AND template_id = ?`,
          [
            order,
            item.exerciseId,
            exerciseChanged ? 1 : 0,
            safeSets,
            safeMin,
            safeMax,
            targetsChanged ? null : prev.setSchemeJson,
            item.templateItemId,
            templateId,
          ]
        );
      } else {
        db.run(
          `INSERT INTO template_items (
            template_id, item_order, exercise_id, default_setup_id,
            target_sets, rep_min, rep_max, set_scheme_json,
            rest_min_seconds, rest_max_seconds, cues, video_url
          ) VALUES (?, ?, ?, NULL, ?, ?, ?, NULL, NULL, NULL, NULL, NULL)`,
          [templateId, order, item.exerciseId, safeSets, safeMin, safeMax]
        );
      }
    });

    for (const existingId of existingMap.keys()) {
      if (!keptIds.has(existingId)) {
        db.run(
          'UPDATE workout_sets SET template_item_id = NULL WHERE template_item_id = ?',
          [existingId]
        );
        db.run('DELETE FROM template_items WHERE id = ? AND template_id = ?', [
          existingId,
          templateId,
        ]);
      }
    }

    db.run('COMMIT');
    await persistLocalSqliteDb();
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
}

export async function updateTemplateItemVideoUrl(
  templateItemId: number,
  videoUrl: string | null
): Promise<void> {
  const db = await getLocalSqliteDb();
  const cleaned = videoUrl && videoUrl.trim().length > 0 ? videoUrl.trim() : null;
  db.run('UPDATE template_items SET video_url = ? WHERE id = ?', [
    cleaned,
    templateItemId,
  ]);
  await persistLocalSqliteDb();
}

/** ===== TRAININGSSPLIT-KATALOG (MEHRERE SPLITS SPEICHERN & WECHSELN) ===== */

export async function getProgramPlanById(
  programId: number
): Promise<ActiveProgramPlan | null> {
  const db = await getLocalSqliteDb();
  const progRes = db.exec(
    'SELECT id, name, start_date, is_active, notes FROM programs WHERE id = ? LIMIT 1',
    [programId]
  );
  const row = progRes[0]?.values[0];
  if (!row) return null;

  const program: ProgramRecord = {
    id: Number(row[0]),
    name: String(row[1]),
    startDate: String(row[2]),
    isActive: Number(row[3]) === 1,
    notes: row[4] ? String(row[4]) : null,
  };

  const tmplRes = db.exec(
    'SELECT id, program_id, name, sort_order FROM workout_templates WHERE program_id = ? ORDER BY sort_order ASC, id ASC',
    [program.id]
  );

  const itemsRes = db.exec(
    `
    SELECT
      ti.id,
      ti.template_id,
      wt.name AS template_name,
      ti.item_order,
      ti.exercise_id,
      e.movement,
      e.equipment,
      e.load_type,
      e.bench_angle,
      e.body_position,
      e.cable_height,
      e.variant_note,
      e.display_name,
      mg.name AS muscle_group_name,
      ti.default_setup_id,
      ti.target_sets,
      ti.rep_min,
      ti.rep_max,
      ti.set_scheme_json,
      ti.rest_min_seconds,
      ti.rest_max_seconds,
      ti.cues,
      ti.video_url
    FROM template_items ti
    JOIN workout_templates wt ON wt.id = ti.template_id
    JOIN exercises e ON e.id = ti.exercise_id
    JOIN muscle_groups mg ON mg.id = e.primary_muscle_group_id
    WHERE wt.program_id = ?
    ORDER BY wt.sort_order ASC, ti.item_order ASC, ti.id ASC
  `,
    [program.id]
  );

  const itemsByTemplate = new Map<number, TemplateItemRecord[]>();
  for (const r of itemsRes[0]?.values ?? []) {
    const templateId = Number(r[1]);
    const displayName = buildExerciseDisplayName({
      movement: String(r[5]),
      equipment: String(r[6]),
      load_type: String(r[7]),
      bench_angle: r[8] ? String(r[8]) : null,
      body_position: r[9] ? String(r[9]) : null,
      cable_height: r[10] ? String(r[10]) : null,
      variant_note: r[11] ? String(r[11]) : null,
      display_name: r[12] ? String(r[12]) : null,
    });
    const record: TemplateItemRecord = {
      id: Number(r[0]),
      templateId,
      templateName: String(r[2]),
      itemOrder: Number(r[3]),
      exerciseId: Number(r[4]),
      exerciseDisplayName: displayName,
      muscleGroupName: String(r[13]),
      equipment: String(r[6]) as EquipmentType,
      loadType: String(r[7]) as ExerciseLoadType,
      defaultSetupId:
        r[14] !== null && r[14] !== undefined ? Number(r[14]) : null,
      targetSets: Number(r[15]),
      repMin: r[16] !== null && r[16] !== undefined ? Number(r[16]) : null,
      repMax: r[17] !== null && r[17] !== undefined ? Number(r[17]) : null,
      setScheme: parseSetScheme(r[18] ? String(r[18]) : null),
      restMinSeconds:
        r[19] !== null && r[19] !== undefined ? Number(r[19]) : null,
      restMaxSeconds:
        r[20] !== null && r[20] !== undefined ? Number(r[20]) : null,
      cues: r[21] ? String(r[21]) : null,
      videoUrl: r[22] ? String(r[22]) : null,
    };
    const arr = itemsByTemplate.get(templateId) ?? [];
    arr.push(record);
    itemsByTemplate.set(templateId, arr);
  }

  const templates: WorkoutTemplateRecord[] = (tmplRes[0]?.values ?? []).map(
    (r) => {
      const id = Number(r[0]);
      return {
        id,
        programId: Number(r[1]),
        name: String(r[2]),
        sortOrder: Number(r[3]),
        items: itemsByTemplate.get(id) ?? [],
      };
    }
  );
  const templateMap = new Map(templates.map((t) => [t.id, t]));

  const daysRes = db.exec(
    'SELECT id, program_id, day_index, label, is_rest_day FROM rotation_days WHERE program_id = ? ORDER BY day_index ASC, id ASC',
    [program.id]
  );

  const linkRes = db.exec(
    `
    SELECT rdt.rotation_day_id, rdt.template_id, rdt.sort_order
    FROM rotation_day_templates rdt
    JOIN rotation_days rd ON rd.id = rdt.rotation_day_id
    WHERE rd.program_id = ?
    ORDER BY rdt.rotation_day_id ASC, rdt.sort_order ASC
  `,
    [program.id]
  );

  const linksByDay = new Map<number, number[]>();
  for (const r of linkRes[0]?.values ?? []) {
    const dayId = Number(r[0]);
    const tmplId = Number(r[1]);
    const arr = linksByDay.get(dayId) ?? [];
    arr.push(tmplId);
    linksByDay.set(dayId, arr);
  }

  const rotationDays: RotationDayRecord[] = (daysRes[0]?.values ?? []).map(
    (r) => {
      const id = Number(r[0]);
      const templateIds = linksByDay.get(id) ?? [];
      return {
        id,
        programId: Number(r[1]),
        dayIndex: Number(r[2]),
        label: String(r[3]),
        isRestDay: Number(r[4]) === 1,
        templateIds,
        templates: templateIds
          .map((tid) => templateMap.get(tid))
          .filter((t): t is WorkoutTemplateRecord => Boolean(t)),
      };
    }
  );

  return { program, templates, rotationDays };
}

export async function listAllTrainingSplits(): Promise<SplitSummaryRecord[]> {
  const db = await getLocalSqliteDb();
  const progsRes = db.exec(
    'SELECT id, name, start_date, is_active, notes FROM programs ORDER BY is_active DESC, id ASC'
  );
  const rows = progsRes[0]?.values ?? [];
  const results: SplitSummaryRecord[] = [];

  for (const row of rows) {
    const programId = Number(row[0]);
    const program: ProgramRecord = {
      id: programId,
      name: String(row[1]),
      startDate: String(row[2]),
      isActive: Number(row[3]) === 1,
      notes: row[4] ? String(row[4]) : null,
    };

    const daysRes = db.exec(
      'SELECT label FROM rotation_days WHERE program_id = ? ORDER BY day_index ASC, id ASC',
      [programId]
    );
    const dayLabels = (daysRes[0]?.values ?? []).map((r) => String(r[0]));

    const statsRes = db.exec(
      `
      SELECT
        COUNT(ti.id) AS exercise_count,
        COALESCE(SUM(ti.target_sets), 0) AS total_sets
      FROM rotation_days rd
      JOIN rotation_day_templates rdt ON rdt.rotation_day_id = rd.id
      JOIN template_items ti ON ti.template_id = rdt.template_id
      WHERE rd.program_id = ?
    `,
      [programId]
    );
    const statRow = statsRes[0]?.values[0];
    results.push({
      program,
      dayCount: dayLabels.length,
      dayLabels,
      exerciseCount: Number(statRow?.[0] ?? 0),
      totalTargetSets: Number(statRow?.[1] ?? 0),
    });
  }

  return results;
}

export async function activateTrainingSplit(programId: number): Promise<void> {
  const db = await getLocalSqliteDb();
  db.run('BEGIN TRANSACTION');
  try {
    db.run('UPDATE programs SET is_active = 0');
    db.run('UPDATE programs SET is_active = 1 WHERE id = ?', [programId]);
    db.run('COMMIT');
    await persistLocalSqliteDb();
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
}

export async function createFullTrainingSplit(
  input: CreateTrainingSplitInput
): Promise<number> {
  const cleanName = input.name.trim();
  if (!cleanName) {
    throw new Error('Bitte einen Namen für den Trainingssplit angeben.');
  }
  const validDays = input.days.filter((d) => d.label.trim().length > 0);
  if (validDays.length === 0) {
    throw new Error('Bitte mindestens einen Trainingstag anlegen.');
  }

  const db = await getLocalSqliteDb();
  const today = getLocalTodayIso();
  const cleanNotes =
    input.notes && input.notes.trim().length > 0 ? input.notes.trim() : null;

  db.run('BEGIN TRANSACTION');
  try {
    if (input.activateImmediately) {
      db.run('UPDATE programs SET is_active = 0');
    }

    db.run(
      'INSERT INTO programs (name, start_date, is_active, notes) VALUES (?, ?, ?, ?)',
      [cleanName, today, input.activateImmediately ? 1 : 0, cleanNotes]
    );
    const programId = getLastInsertId(db);

    validDays.forEach((day, dayIdx) => {
      const cleanDayLabel = day.label.trim();
      db.run(
        'INSERT INTO workout_templates (program_id, name, sort_order) VALUES (?, ?, ?)',
        [programId, cleanDayLabel, dayIdx + 1]
      );
      const templateId = getLastInsertId(db);

      day.exercises.forEach((ex, exIdx) => {
        db.run(
          `INSERT INTO template_items (
            template_id, item_order, exercise_id, default_setup_id,
            target_sets, rep_min, rep_max, set_scheme_json,
            rest_min_seconds, rest_max_seconds, cues, video_url
          ) VALUES (?, ?, ?, NULL, ?, ?, ?, NULL, NULL, NULL, NULL, NULL)`,
          [
            templateId,
            exIdx + 1,
            ex.exerciseId,
            Math.max(1, Math.min(12, Math.round(ex.targetSets))),
            ex.repMin,
            ex.repMax,
          ]
        );
      });

      db.run(
        'INSERT INTO rotation_days (program_id, day_index, label, is_rest_day) VALUES (?, ?, ?, 0)',
        [programId, dayIdx + 1, cleanDayLabel]
      );
      const rotationDayId = getLastInsertId(db);

      db.run(
        'INSERT INTO rotation_day_templates (rotation_day_id, template_id, sort_order) VALUES (?, ?, 1)',
        [rotationDayId, templateId]
      );
    });

    db.run('COMMIT');
    await persistLocalSqliteDb();
    return programId;
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
}

export async function updateFullTrainingSplit(
  programId: number,
  input: CreateTrainingSplitInput
): Promise<void> {
  const cleanName = input.name.trim();
  if (!cleanName) {
    throw new Error('Bitte einen Namen für den Trainingssplit angeben.');
  }
  const validDays = input.days.filter((d) => d.label.trim().length > 0);
  if (validDays.length === 0) {
    throw new Error('Bitte mindestens einen Trainingstag anlegen.');
  }

  const db = await getLocalSqliteDb();
  const cleanNotes =
    input.notes && input.notes.trim().length > 0 ? input.notes.trim() : null;

  db.run('BEGIN TRANSACTION');
  try {
    db.run('UPDATE programs SET name = ?, notes = ? WHERE id = ?', [
      cleanName,
      cleanNotes,
      programId,
    ]);

    if (input.activateImmediately) {
      db.run('UPDATE programs SET is_active = 0');
      db.run('UPDATE programs SET is_active = 1 WHERE id = ?', [programId]);
    }

    // Historische Workouts & Sätze bleiben 100 % erhalten (Fremdschlüssel sauber entkoppeln)
    db.run(
      `UPDATE workouts
       SET rotation_day_id = NULL
       WHERE rotation_day_id IN (SELECT id FROM rotation_days WHERE program_id = ?)`,
      [programId]
    );
    db.run(
      `UPDATE workout_sets
       SET template_item_id = NULL
       WHERE template_item_id IN (
         SELECT ti.id FROM template_items ti
         JOIN workout_templates wt ON wt.id = ti.template_id
         WHERE wt.program_id = ?
       )`,
      [programId]
    );

    db.run('DELETE FROM rotation_days WHERE program_id = ?', [programId]);
    db.run('DELETE FROM workout_templates WHERE program_id = ?', [programId]);

    validDays.forEach((day, dayIdx) => {
      const cleanDayLabel = day.label.trim();
      db.run(
        'INSERT INTO workout_templates (program_id, name, sort_order) VALUES (?, ?, ?)',
        [programId, cleanDayLabel, dayIdx + 1]
      );
      const templateId = getLastInsertId(db);

      day.exercises.forEach((ex, exIdx) => {
        db.run(
          `INSERT INTO template_items (
            template_id, item_order, exercise_id, default_setup_id,
            target_sets, rep_min, rep_max, set_scheme_json,
            rest_min_seconds, rest_max_seconds, cues, video_url
          ) VALUES (?, ?, ?, NULL, ?, ?, ?, NULL, NULL, NULL, NULL, NULL)`,
          [
            templateId,
            exIdx + 1,
            ex.exerciseId,
            Math.max(1, Math.min(12, Math.round(ex.targetSets))),
            ex.repMin,
            ex.repMax,
          ]
        );
      });

      db.run(
        'INSERT INTO rotation_days (program_id, day_index, label, is_rest_day) VALUES (?, ?, ?, 0)',
        [programId, dayIdx + 1, cleanDayLabel]
      );
      const rotationDayId = getLastInsertId(db);

      db.run(
        'INSERT INTO rotation_day_templates (rotation_day_id, template_id, sort_order) VALUES (?, ?, 1)',
        [rotationDayId, templateId]
      );
    });

    db.run('COMMIT');
    await persistLocalSqliteDb();
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
}

export async function duplicateTrainingSplit(
  sourceProgramId: number
): Promise<number> {
  const source = await getProgramPlanById(sourceProgramId);
  if (!source) {
    throw new Error('Quell-Split wurde nicht gefunden.');
  }

  return createFullTrainingSplit({
    name: `${source.program.name} (Kopie)`,
    notes: source.program.notes,
    activateImmediately: false,
    days: source.rotationDays.map((day) => ({
      label: day.label,
      exercises: day.templates.flatMap((t) =>
        t.items.map((item) => ({
          exerciseId: item.exerciseId,
          targetSets: item.targetSets,
          repMin: item.repMin,
          repMax: item.repMax,
        }))
      ),
    })),
  });
}

export async function deleteTrainingSplit(programId: number): Promise<void> {
  const db = await getLocalSqliteDb();
  const countRes = db.exec('SELECT COUNT(*) FROM programs');
  const total = Number(countRes[0]?.values[0]?.[0] ?? 0);
  if (total <= 1) {
    throw new Error('Mindestens ein Trainingssplit muss erhalten bleiben.');
  }

  db.run('BEGIN TRANSACTION');
  try {
    db.run(
      `UPDATE workouts
       SET rotation_day_id = NULL
       WHERE rotation_day_id IN (SELECT id FROM rotation_days WHERE program_id = ?)`,
      [programId]
    );
    db.run(
      `UPDATE workout_sets
       SET template_item_id = NULL
       WHERE template_item_id IN (
         SELECT ti.id FROM template_items ti
         JOIN workout_templates wt ON wt.id = ti.template_id
         WHERE wt.program_id = ?
       )`,
      [programId]
    );
    db.run('DELETE FROM programs WHERE id = ?', [programId]);

    // Falls der aktive Split gelöscht wurde, ersten verbleibenden aktivieren
    const activeRes = db.exec('SELECT id FROM programs WHERE is_active = 1 LIMIT 1');
    if (!activeRes[0]?.values[0]) {
      db.run(
        'UPDATE programs SET is_active = 1 WHERE id = (SELECT id FROM programs ORDER BY id ASC LIMIT 1)'
      );
    }

    db.run('COMMIT');
    await persistLocalSqliteDb();
  } catch (err) {
    db.run('ROLLBACK');
    throw err;
  }
}

/** ===== BRÜCKE A ↔ B: DAILY LOG & WORKOUTS ===== */

/**
 * Stellt sicher, dass für das Trainingsdatum eine daily_logs-Zeile existiert
 * (SPEC Abschnitt 2 & Schritt 4: Workout wird über daily_log_id dem Tag zugeordnet).
 */
export async function ensureDailyLogForDate(logDateIso: string): Promise<number> {
  const db = await getLocalSqliteDb();
  const existing = db.exec(
    'SELECT id FROM daily_logs WHERE log_date = ? LIMIT 1',
    [logDateIso]
  );
  if (existing[0]?.values[0]) {
    return Number(existing[0].values[0][0]);
  }
  db.run('INSERT INTO daily_logs (log_date) VALUES (?)', [logDateIso]);
  const newId = getLastInsertId(db);
  await persistLocalSqliteDb();
  return newId;
}

export async function startWorkoutSession(params: {
  rotationDayId: number | null;
  title: string;
  workoutDateIso?: string;
}): Promise<WorkoutRecord> {
  const db = await getLocalSqliteDb();
  const workoutDate = params.workoutDateIso ?? getLocalTodayIso();
  const startedAt = getLocalNowIso();
  const cleanTitle = params.title.trim() || 'Freies Training';

  const dailyLogId = await ensureDailyLogForDate(workoutDate);

  db.run(
    `INSERT INTO workouts (
      daily_log_id, rotation_day_id, workout_date, title, started_at
    ) VALUES (?, ?, ?, ?, ?)`,
    [dailyLogId, params.rotationDayId, workoutDate, cleanTitle, startedAt]
  );
  const workoutId = getLastInsertId(db);
  await persistLocalSqliteDb();

  return {
    id: workoutId,
    dailyLogId,
    rotationDayId: params.rotationDayId,
    workoutDate,
    title: cleanTitle,
    strengthPerformanceRating: null,
    workoutNotes: null,
    startedAt,
    finishedAt: null,
  };
}

export async function renameWorkoutSession(
  workoutId: number,
  nextTitle: string
): Promise<void> {
  const cleaned = nextTitle.trim();
  if (!cleaned) return;
  const db = await getLocalSqliteDb();
  db.run('UPDATE workouts SET title = ? WHERE id = ?', [cleaned, workoutId]);
  await persistLocalSqliteDb();
}

export async function finishWorkoutSession(params: {
  workoutId: number;
  title: string;
  rating: number | null;
  notes: string | null;
}): Promise<void> {
  if (
    params.rating !== null &&
    (!Number.isInteger(params.rating) || params.rating < 1 || params.rating > 5)
  ) {
    throw new Error('Bewertung muss zwischen 1 und 5 liegen.');
  }
  const db = await getLocalSqliteDb();
  const finishedAt = getLocalNowIso();
  const cleanedNotes =
    params.notes && params.notes.trim().length > 0 ? params.notes.trim() : null;

  db.run(
    `UPDATE workouts
     SET title = ?,
         strength_performance_rating = ?,
         workout_notes = ?,
         finished_at = ?
     WHERE id = ?`,
    [
      params.title.trim() || 'Training',
      params.rating,
      cleanedNotes,
      finishedAt,
      params.workoutId,
    ]
  );
  await persistLocalSqliteDb();
}

export async function discardEmptyWorkout(workoutId: number): Promise<void> {
  const db = await getLocalSqliteDb();
  db.run('DELETE FROM workouts WHERE id = ?', [workoutId]);
  await persistLocalSqliteDb();
}

/**
 * Stellt sicher, dass für eine Übung mindestens ein aktives Setup (v1) existiert,
 * damit workout_sets.setup_id immer gültig verknüpft ist (PRAGMA foreign_keys = ON).
 */
export async function ensureActiveSetupForExercise(
  exerciseId: number,
  preferredSetupId?: number | null
): Promise<number> {
  const db = await getLocalSqliteDb();

  if (preferredSetupId) {
    const pref = db.exec(
      'SELECT id FROM exercise_setups WHERE id = ? AND is_active = 1 LIMIT 1',
      [preferredSetupId]
    );
    if (pref[0]?.values[0]) {
      return Number(pref[0].values[0][0]);
    }
  }

  const existing = db.exec(
    'SELECT id FROM exercise_setups WHERE exercise_id = ? AND is_active = 1 ORDER BY id ASC LIMIT 1',
    [exerciseId]
  );
  if (existing[0]?.values[0]) {
    return Number(existing[0].values[0][0]);
  }

  db.run(
    `INSERT INTO exercise_setups (
      exercise_id, setup_label, execution_type, version, is_active
    ) VALUES (?, ?, 'bilateral', 1, 1)`,
    [exerciseId, 'Standard-Setup']
  );
  const newId = getLastInsertId(db);
  await persistLocalSqliteDb();
  return newId;
}

/** ===== SATZ-LOGGING (workout_sets) ===== */

function mapSetRow(row: unknown[]): WorkoutSetRecord {
  return {
    id: Number(row[0]),
    workoutId: Number(row[1]),
    setupId: Number(row[2]),
    templateItemId:
      row[3] !== null && row[3] !== undefined ? Number(row[3]) : null,
    setOrder: Number(row[4]),
    side: String(row[5]) as SetSide,
    setType: String(row[6]) as SetType,
    loadKg: Number(row[7]),
    addedWeightKg: Number(row[8]),
    repsFull: Number(row[9]),
    repsPartials: Number(row[10]),
    effortType: String(row[11]) as EffortType,
    effortValue:
      row[12] !== null && row[12] !== undefined ? Number(row[12]) : null,
    tempo: row[13] ? String(row[13]) : null,
    restSeconds:
      row[14] !== null && row[14] !== undefined ? Number(row[14]) : null,
    intensityTechnique: row[15] ? String(row[15]) : null,
  };
}

export async function saveWorkoutSet(
  input: WorkoutSetInput
): Promise<WorkoutSetRecord> {
  const db = await getLocalSqliteDb();

  if (input.id) {
    db.run(
      `UPDATE workout_sets
       SET setup_id = ?,
           template_item_id = ?,
           set_order = ?,
           side = ?,
           set_type = ?,
           load_kg = ?,
           added_weight_kg = ?,
           reps_full = ?,
           reps_partials = ?,
           effort_type = ?,
           effort_value = ?,
           tempo = ?,
           rest_seconds = ?,
           intensity_technique = ?
       WHERE id = ?`,
      [
        input.setupId,
        input.templateItemId,
        input.setOrder,
        input.side,
        input.setType,
        input.loadKg,
        input.addedWeightKg,
        input.repsFull,
        input.repsPartials,
        input.effortType,
        input.effortValue,
        input.tempo,
        input.restSeconds,
        input.intensityTechnique,
        input.id,
      ]
    );
    await persistLocalSqliteDb();
    return { ...input, id: input.id };
  }

  db.run(
    `INSERT INTO workout_sets (
      workout_id, setup_id, template_item_id, set_order, side, set_type,
      load_kg, added_weight_kg, reps_full, reps_partials, effort_type,
      effort_value, tempo, rest_seconds, intensity_technique
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.workoutId,
      input.setupId,
      input.templateItemId,
      input.setOrder,
      input.side,
      input.setType,
      input.loadKg,
      input.addedWeightKg,
      input.repsFull,
      input.repsPartials,
      input.effortType,
      input.effortValue,
      input.tempo,
      input.restSeconds,
      input.intensityTechnique,
    ]
  );
  const newId = getLastInsertId(db);
  await persistLocalSqliteDb();
  return { ...input, id: newId };
}

export async function deleteWorkoutSet(setId: number): Promise<void> {
  const db = await getLocalSqliteDb();
  db.run('DELETE FROM workout_sets WHERE id = ?', [setId]);
  await persistLocalSqliteDb();
}

/**
 * Lädt die letzten 2 abgeschlossenen Einheiten derselben Übung / desselben Setups
 * (SPEC 3.6: entspricht Woche 1 / Woche 2 im Sheet).
 */
export async function getLastTwoSessionsForExercise(params: {
  exerciseId: number;
  setupRootId?: number | null;
  excludeWorkoutId?: number | null;
}): Promise<PreviousSessionSummary[]> {
  const db = await getLocalSqliteDb();
  const excludeId = params.excludeWorkoutId ?? -1;

  // Zuerst gezielt nach derselben Setup-Kette suchen (falls vorhanden), sonst übungsweit
  let workoutRows: unknown[][] = [];
  if (params.setupRootId) {
    const bySetup = db.exec(
      `
      SELECT DISTINCT w.id, w.workout_date, w.title, es.version, es.setup_label
      FROM workout_sets ws
      JOIN workouts w ON w.id = ws.workout_id
      JOIN exercise_setups es ON es.id = ws.setup_id
      WHERE COALESCE(es.root_setup_id, es.id) = ?
        AND w.finished_at IS NOT NULL
        AND w.id != ?
      ORDER BY w.workout_date DESC, w.id DESC
      LIMIT 2
    `,
      [params.setupRootId, excludeId]
    );
    workoutRows = bySetup[0]?.values ?? [];
  }

  if (workoutRows.length === 0) {
    const byExercise = db.exec(
      `
      SELECT DISTINCT w.id, w.workout_date, w.title, es.version, es.setup_label
      FROM workout_sets ws
      JOIN workouts w ON w.id = ws.workout_id
      JOIN exercise_setups es ON es.id = ws.setup_id
      WHERE es.exercise_id = ?
        AND w.finished_at IS NOT NULL
        AND w.id != ?
      ORDER BY w.workout_date DESC, w.id DESC
      LIMIT 2
    `,
      [params.exerciseId, excludeId]
    );
    workoutRows = byExercise[0]?.values ?? [];
  }

  const summaries: PreviousSessionSummary[] = [];
  for (const wRow of workoutRows) {
    const wid = Number(wRow[0]);
    const setsRes = db.exec(
      `
      SELECT
        ws.id, ws.workout_id, ws.setup_id, ws.template_item_id, ws.set_order,
        ws.side, ws.set_type, ws.load_kg, ws.added_weight_kg, ws.reps_full,
        ws.reps_partials, ws.effort_type, ws.effort_value, ws.tempo,
        ws.rest_seconds, ws.intensity_technique
      FROM workout_sets ws
      JOIN exercise_setups es ON es.id = ws.setup_id
      WHERE ws.workout_id = ? AND es.exercise_id = ?
      ORDER BY ws.set_order ASC, ws.id ASC
    `,
      [wid, params.exerciseId]
    );
    const sets = (setsRes[0]?.values ?? []).map((r) => mapSetRow(r));
    summaries.push({
      workoutId: wid,
      workoutDate: String(wRow[1]),
      workoutTitle: String(wRow[2]),
      setupVersion: Number(wRow[3] ?? 1),
      setupLabel: wRow[4] ? String(wRow[4]) : null,
      sets,
    });
  }

  return summaries;
}

export async function getRecentCompletedWorkouts(
  limit = 6
): Promise<WorkoutRecord[]> {
  const db = await getLocalSqliteDb();
  const res = db.exec(
    `
    SELECT
      w.id,
      w.daily_log_id,
      w.rotation_day_id,
      w.workout_date,
      w.title,
      w.strength_performance_rating,
      w.workout_notes,
      w.started_at,
      w.finished_at
    FROM workouts w
    WHERE w.finished_at IS NOT NULL
    ORDER BY w.workout_date DESC, w.id DESC
    LIMIT ?
  `,
    [limit]
  );

  const records: WorkoutRecord[] = [];
  for (const row of res[0]?.values ?? []) {
    const id = Number(row[0]);
    const setsRes = db.exec(
      'SELECT set_type, load_kg, added_weight_kg, reps_full FROM workout_sets WHERE workout_id = ?',
      [id]
    );
    let setCount = 0;
    let workingSetCount = 0;
    let totalVolumeKg = 0;
    for (const sr of setsRes[0]?.values ?? []) {
      setCount += 1;
      const st = String(sr[0]) as SetType;
      if (isWorkingSetType(st)) workingSetCount += 1;
      totalVolumeKg += (Number(sr[1]) + Number(sr[2])) * Number(sr[3]);
    }
    records.push({
      id,
      dailyLogId: Number(row[1]),
      rotationDayId:
        row[2] !== null && row[2] !== undefined ? Number(row[2]) : null,
      workoutDate: String(row[3]),
      title: String(row[4]),
      strengthPerformanceRating:
        row[5] !== null && row[5] !== undefined ? Number(row[5]) : null,
      workoutNotes: row[6] ? String(row[6]) : null,
      startedAt: row[7] ? String(row[7]) : null,
      finishedAt: row[8] ? String(row[8]) : null,
      setCount,
      workingSetCount,
      totalVolumeKg,
    });
  }
  return records;
}
