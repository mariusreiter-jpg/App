import { getLocalSqliteDb } from '../db/sqliteDatabase';

export type BiofeedbackMetricKey =
  | 'bodyweight'
  | 'calories'
  | 'hrv'
  | 'sleep'
  | 'steps'
  | 'resting_hr';

export interface DailyTrendPoint {
  logDate: string;
  bodyweightKg: number | null;
  caloriesKcal: number | null;
  hrvMs: number | null;
  sleepDurationMinutes: number | null;
  steps: number | null;
  restingHrBpm: number | null;
}

export interface LoggedSetupSummary {
  setupId: number;
  exerciseId: number;
  exerciseName: string;
  setupLabel: string | null;
  machineName: string | null;
  sessionCount: number;
  lastDate: string;
  bestWeightKg: number;
}

export interface ExerciseProgressPoint {
  workoutId: number;
  workoutDate: string;
  workoutTitle: string;
  topLoadKg: number;
  topReps: number;
  estimated1RmKg: number;
  workingSetsCount: number;
  volumeKg: number;
}

export interface WorkoutVolumeOption {
  workoutId: number;
  workoutDate: string;
  title: string;
  hardSets: number;
  totalTonnageKg: number;
}

export interface MuscleVolumeEntry {
  muscleGroupId: number;
  muscleGroupName: string;
  hardSets: number;
  tonnageKg: number;
  sharePercent: number;
}

export type MuscleVolumeFilter =
  | { mode: 'workout'; workoutId: number }
  | { mode: 'days'; days: number };

export interface MuscleVolumeReport {
  totalHardSets: number;
  totalTonnageKg: number;
  sessionCount: number;
  items: MuscleVolumeEntry[];
}

function getLocalIsoDateDaysAgo(daysAgo: number): string {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  now.setDate(now.getDate() - Math.max(0, daysAgo));
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function getDailyTrendPoints(
  limitDays: number | null
): Promise<DailyTrendPoint[]> {
  const db = await getLocalSqliteDb();
  const limitClause =
    limitDays !== null && limitDays > 0 ? `LIMIT ${Math.floor(limitDays)}` : '';

  const res = db.exec(`
    SELECT
      log_date,
      bodyweight_kg,
      calories_kcal,
      hrv_ms,
      sleep_duration_minutes,
      steps,
      resting_hr_bpm
    FROM daily_logs
    WHERE bodyweight_kg IS NOT NULL
       OR calories_kcal IS NOT NULL
       OR hrv_ms IS NOT NULL
       OR sleep_duration_minutes IS NOT NULL
       OR steps IS NOT NULL
       OR resting_hr_bpm IS NOT NULL
    ORDER BY log_date DESC
    ${limitClause}
  `);

  if (res.length === 0) return [];

  const rows: DailyTrendPoint[] = res[0].values.map((row) => ({
    logDate: String(row[0]),
    bodyweightKg: row[1] !== null ? Number(row[1]) : null,
    caloriesKcal: row[2] !== null ? Number(row[2]) : null,
    hrvMs: row[3] !== null ? Number(row[3]) : null,
    sleepDurationMinutes: row[4] !== null ? Number(row[4]) : null,
    steps: row[5] !== null ? Number(row[5]) : null,
    restingHrBpm: row[6] !== null ? Number(row[6]) : null,
  }));

  // Chronologisch aufsteigend für Diagramme
  return rows.reverse();
}

export async function getRecentWorkoutsForVolumeFilter(
  limit = 20
): Promise<WorkoutVolumeOption[]> {
  const db = await getLocalSqliteDb();
  const stmt = db.prepare(`
    SELECT
      w.id AS workout_id,
      w.workout_date,
      w.title,
      COUNT(ws.id) AS hard_sets,
      COALESCE(SUM((ws.load_kg + ws.added_weight_kg) * ws.reps_full), 0) AS total_tonnage_kg
    FROM workouts w
    INNER JOIN workout_sets ws ON ws.workout_id = w.id
    WHERE ws.set_type IN ('working', 'top_set', 'backoff')
    GROUP BY w.id
    ORDER BY w.workout_date DESC, w.id DESC
    LIMIT ?
  `);

  const rows: WorkoutVolumeOption[] = [];
  try {
    stmt.bind([Math.max(1, Math.floor(limit))]);
    while (stmt.step()) {
      const row = stmt.get();
      rows.push({
        workoutId: Number(row[0]),
        workoutDate: String(row[1]),
        title: String(row[2]),
        hardSets: Number(row[3] ?? 0),
        totalTonnageKg: Number(Number(row[4] ?? 0).toFixed(1)),
      });
    }
  } finally {
    stmt.free();
  }
  return rows;
}

export async function getMuscleGroupVolumeReport(
  filter: MuscleVolumeFilter
): Promise<MuscleVolumeReport> {
  const db = await getLocalSqliteDb();
  const isWorkoutMode = filter.mode === 'workout';
  const whereExtra = isWorkoutMode
    ? 'AND w.id = ?'
    : 'AND w.workout_date >= ?';
  const bindValue = isWorkoutMode
    ? filter.workoutId
    : getLocalIsoDateDaysAgo(Math.max(0, filter.days - 1));

  const stmt = db.prepare(`
    SELECT
      mg.id AS muscle_group_id,
      mg.name AS muscle_group_name,
      COUNT(ws.id) AS hard_sets,
      COALESCE(SUM((ws.load_kg + ws.added_weight_kg) * ws.reps_full), 0) AS tonnage_kg
    FROM workout_sets ws
    INNER JOIN workouts w ON w.id = ws.workout_id
    INNER JOIN exercise_setups es ON es.id = ws.setup_id
    INNER JOIN exercises e ON e.id = es.exercise_id
    INNER JOIN muscle_groups mg ON mg.id = e.primary_muscle_group_id
    WHERE ws.set_type IN ('working', 'top_set', 'backoff')
      ${whereExtra}
    GROUP BY mg.id, mg.name
    ORDER BY hard_sets DESC, tonnage_kg DESC, mg.name ASC
  `);

  const rawItems: Array<{
    muscleGroupId: number;
    muscleGroupName: string;
    hardSets: number;
    tonnageKg: number;
  }> = [];

  try {
    stmt.bind([bindValue]);
    while (stmt.step()) {
      const row = stmt.get();
      rawItems.push({
        muscleGroupId: Number(row[0]),
        muscleGroupName: String(row[1]),
        hardSets: Number(row[2] ?? 0),
        tonnageKg: Number(Number(row[3] ?? 0).toFixed(1)),
      });
    }
  } finally {
    stmt.free();
  }

  let sessionCount = 0;
  const countStmt = db.prepare(`
    SELECT COUNT(DISTINCT w.id)
    FROM workout_sets ws
    INNER JOIN workouts w ON w.id = ws.workout_id
    WHERE ws.set_type IN ('working', 'top_set', 'backoff')
      ${whereExtra}
  `);
  try {
    countStmt.bind([bindValue]);
    if (countStmt.step()) {
      sessionCount = Number(countStmt.get()[0] ?? 0);
    }
  } finally {
    countStmt.free();
  }

  const totalHardSets = rawItems.reduce((sum, it) => sum + it.hardSets, 0);
  const totalTonnageKg = Number(
    rawItems.reduce((sum, it) => sum + it.tonnageKg, 0).toFixed(1)
  );

  const items: MuscleVolumeEntry[] = rawItems.map((it) => ({
    ...it,
    sharePercent:
      totalHardSets > 0 ? Math.round((it.hardSets / totalHardSets) * 100) : 0,
  }));

  return {
    totalHardSets,
    totalTonnageKg,
    sessionCount,
    items,
  };
}

export async function getLoggedExerciseSetups(): Promise<LoggedSetupSummary[]> {
  const db = await getLocalSqliteDb();
  const res = db.exec(`
    SELECT
      es.id AS setup_id,
      e.id AS exercise_id,
      COALESCE(e.display_name, e.movement) AS exercise_name,
      es.setup_label,
      m.name AS machine_name,
      COUNT(DISTINCT w.id) AS session_count,
      MAX(w.workout_date) AS last_date,
      MAX(ws.load_kg + ws.added_weight_kg) AS best_weight_kg
    FROM workout_sets ws
    INNER JOIN workouts w ON w.id = ws.workout_id
    INNER JOIN exercise_setups es ON es.id = ws.setup_id
    INNER JOIN exercises e ON e.id = es.exercise_id
    LEFT JOIN machines m ON m.id = es.machine_id
    WHERE ws.set_type IN ('working', 'top_set', 'backoff')
    GROUP BY es.id
    ORDER BY last_date DESC, session_count DESC
  `);

  if (res.length === 0) return [];

  return res[0].values.map((row) => ({
    setupId: Number(row[0]),
    exerciseId: Number(row[1]),
    exerciseName: String(row[2]),
    setupLabel: row[3] !== null ? String(row[3]) : null,
    machineName: row[4] !== null ? String(row[4]) : null,
    sessionCount: Number(row[5]),
    lastDate: String(row[6]),
    bestWeightKg: Number(row[7] ?? 0),
  }));
}

export async function getExerciseProgression(
  setupId: number
): Promise<ExerciseProgressPoint[]> {
  const db = await getLocalSqliteDb();
  const stmt = db.prepare(`
    SELECT
      w.id AS workout_id,
      w.workout_date,
      w.title,
      ws.load_kg,
      ws.added_weight_kg,
      ws.reps_full
    FROM workout_sets ws
    INNER JOIN workouts w ON w.id = ws.workout_id
    WHERE ws.setup_id = ?
      AND ws.set_type IN ('working', 'top_set', 'backoff')
    ORDER BY w.workout_date ASC, w.id ASC, ws.set_order ASC
  `);

  const byWorkout = new Map<
    number,
    {
      workoutId: number;
      workoutDate: string;
      workoutTitle: string;
      topLoadKg: number;
      topReps: number;
      best1Rm: number;
      sets: number;
      volumeKg: number;
    }
  >();

  try {
    stmt.bind([setupId]);
    while (stmt.step()) {
      const row = stmt.get();
      const workoutId = Number(row[0]);
      const workoutDate = String(row[1]);
      const workoutTitle = String(row[2]);
      const totalLoad = Number(row[3] ?? 0) + Number(row[4] ?? 0);
      const reps = Math.max(0, Number(row[5] ?? 0));
      const e1rm =
        reps > 0 ? Number((totalLoad * (1 + reps / 30)).toFixed(1)) : totalLoad;

      const existing = byWorkout.get(workoutId);
      if (!existing) {
        byWorkout.set(workoutId, {
          workoutId,
          workoutDate,
          workoutTitle,
          topLoadKg: totalLoad,
          topReps: reps,
          best1Rm: e1rm,
          sets: 1,
          volumeKg: Number((totalLoad * reps).toFixed(1)),
        });
      } else {
        existing.sets += 1;
        existing.volumeKg = Number(
          (existing.volumeKg + totalLoad * reps).toFixed(1)
        );
        if (
          totalLoad > existing.topLoadKg ||
          (totalLoad === existing.topLoadKg && reps > existing.topReps)
        ) {
          existing.topLoadKg = totalLoad;
          existing.topReps = reps;
        }
        if (e1rm > existing.best1Rm) {
          existing.best1Rm = e1rm;
        }
      }
    }
  } finally {
    stmt.free();
  }

  return Array.from(byWorkout.values()).map((entry) => ({
    workoutId: entry.workoutId,
    workoutDate: entry.workoutDate,
    workoutTitle: entry.workoutTitle,
    topLoadKg: entry.topLoadKg,
    topReps: entry.topReps,
    estimated1RmKg: entry.best1Rm,
    workingSetsCount: entry.sets,
    volumeKg: entry.volumeKg,
  }));
}
