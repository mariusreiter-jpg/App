package de.marius.tracker.data.db.dao

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Update
import de.marius.tracker.data.db.entity.AppSettingsEntity
import de.marius.tracker.data.db.entity.DailyLogEntity
import de.marius.tracker.data.db.entity.ExerciseEntity
import de.marius.tracker.data.db.entity.ExerciseSetupEntity
import de.marius.tracker.data.db.entity.HrvSampleEntity
import de.marius.tracker.data.db.entity.ImportBatchEntity
import de.marius.tracker.data.db.entity.MachineEntity
import de.marius.tracker.data.db.entity.MuscleGroupEntity
import de.marius.tracker.data.db.entity.ProgramEntity
import de.marius.tracker.data.db.entity.RotationDayEntity
import de.marius.tracker.data.db.entity.RotationDayTemplateEntity
import de.marius.tracker.data.db.entity.TemplateItemEntity
import de.marius.tracker.data.db.entity.WorkoutEntity
import de.marius.tracker.data.db.entity.WorkoutSetEntity
import de.marius.tracker.data.db.entity.WorkoutTemplateEntity
import kotlinx.coroutines.flow.Flow

data class TableRowCount(
    val tableName: String,
    val rowCount: Int
)

@Dao
interface SettingsDao {
    @Query("SELECT * FROM app_settings WHERE id = 1")
    fun observeSettings(): Flow<AppSettingsEntity?>

    @Query("SELECT * FROM app_settings WHERE id = 1")
    suspend fun getSettings(): AppSettingsEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertSettings(settings: AppSettingsEntity)

    @Query("UPDATE app_settings SET default_effort_type = :effortType WHERE id = 1")
    suspend fun updateDefaultEffortType(effortType: String)

    @Query("UPDATE app_settings SET field_config_json = :fieldConfigJson WHERE id = 1")
    suspend fun updateFieldConfigJson(fieldConfigJson: String)

    @Query("UPDATE app_settings SET cardio_exercise_types_json = :cardioTypesJson WHERE id = 1")
    suspend fun updateCardioExerciseTypesJson(cardioTypesJson: String)
}

/** Bereich A: Training (Katalog, Maschinen, Setups, Pläne, Workouts & Sätze) */
@Dao
interface TrainingDao {
    @Query("SELECT * FROM muscle_groups ORDER BY sort_order ASC, name ASC")
    fun observeMuscleGroups(): Flow<List<MuscleGroupEntity>>

    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insertMuscleGroup(group: MuscleGroupEntity): Long

    @Query("SELECT * FROM muscle_groups WHERE name = :name LIMIT 1")
    suspend fun findMuscleGroupByName(name: String): MuscleGroupEntity?

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insertExercise(exercise: ExerciseEntity): Long

    @Update
    suspend fun updateExercise(exercise: ExerciseEntity)

    @Query("UPDATE exercises SET is_archived = :isArchived WHERE id = :exerciseId")
    suspend fun setExerciseArchived(exerciseId: Long, isArchived: Int)

    @Query("SELECT * FROM exercises WHERE is_archived = 0 ORDER BY id ASC")
    fun observeActiveExercises(): Flow<List<ExerciseEntity>>

    @Query("SELECT * FROM exercises ORDER BY id ASC")
    fun observeAllExercises(): Flow<List<ExerciseEntity>>

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insertMachine(machine: MachineEntity): Long

    @Update
    suspend fun updateMachine(machine: MachineEntity)

    @Query("DELETE FROM machines WHERE id = :machineId")
    suspend fun deleteMachine(machineId: Long)

    @Query("SELECT * FROM machines ORDER BY name ASC, id ASC")
    fun observeMachines(): Flow<List<MachineEntity>>

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insertSetup(setup: ExerciseSetupEntity): Long

    @Query("SELECT * FROM exercise_setups WHERE id = :setupId LIMIT 1")
    suspend fun getSetupById(setupId: Long): ExerciseSetupEntity?

    @Query(
        "SELECT * FROM exercise_setups WHERE exercise_id = :exerciseId " +
            "ORDER BY COALESCE(root_setup_id, id) ASC, version DESC, id DESC"
    )
    fun observeSetupsForExercise(exerciseId: Long): Flow<List<ExerciseSetupEntity>>

    @Query(
        "UPDATE exercise_setups SET is_active = 0 " +
            "WHERE id = :rootId OR root_setup_id = :rootId"
    )
    suspend fun deactivateSetupChain(rootId: Long)

    @Query(
        "SELECT * FROM exercise_setups WHERE exercise_id = :exerciseId AND is_active = 1 " +
            "ORDER BY id ASC LIMIT 1"
    )
    suspend fun getFirstActiveSetupForExercise(exerciseId: Long): ExerciseSetupEntity?

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insertProgram(program: ProgramEntity): Long

    @Query("SELECT * FROM programs WHERE is_active = 1 LIMIT 1")
    suspend fun getActiveProgram(): ProgramEntity?

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insertWorkoutTemplate(template: WorkoutTemplateEntity): Long

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insertTemplateItem(item: TemplateItemEntity): Long

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insertRotationDay(day: RotationDayEntity): Long

    @Query("UPDATE rotation_days SET label = :label WHERE id = :dayId")
    suspend fun updateRotationDayLabel(dayId: Long, label: String)

    @Query("DELETE FROM rotation_day_templates WHERE rotation_day_id = :dayId")
    suspend fun clearRotationDayTemplates(dayId: Long)

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insertRotationDayTemplate(crossRef: RotationDayTemplateEntity)

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insertWorkout(workout: WorkoutEntity): Long

    @Query(
        "UPDATE workouts SET title = :title, strength_performance_rating = :rating, " +
            "workout_notes = :notes, finished_at = :finishedAt WHERE id = :workoutId"
    )
    suspend fun finishWorkout(
        workoutId: Long,
        title: String,
        rating: Int?,
        notes: String?,
        finishedAt: String
    )

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insertWorkoutSet(set: WorkoutSetEntity): Long
}

/** Bereich B: Daily Tracker */
@Dao
interface DailyTrackerDao {
    @Query("SELECT * FROM daily_logs WHERE log_date = :logDate LIMIT 1")
    fun observeDailyLog(logDate: String): Flow<DailyLogEntity?>

    @Query("SELECT * FROM daily_logs WHERE log_date = :logDate LIMIT 1")
    suspend fun getDailyLogByDate(logDate: String): DailyLogEntity?

    @Query("SELECT * FROM daily_logs ORDER BY log_date DESC")
    fun observeAllDailyLogs(): Flow<List<DailyLogEntity>>

    @Query("SELECT * FROM daily_logs ORDER BY log_date DESC")
    suspend fun getAllDailyLogs(): List<DailyLogEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertDailyLog(log: DailyLogEntity): Long
}

/** Bereich C: Import (Xiaomi-CSV & Health-Connect-Protokoll) */
@Dao
interface ImportDao {
    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insertImportBatch(batch: ImportBatchEntity): Long

    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insertHrvSample(sample: HrvSampleEntity): Long

    @Query("SELECT * FROM import_batches ORDER BY imported_at DESC")
    fun observeImportBatches(): Flow<List<ImportBatchEntity>>
}

/** Diagnose-DAO für den Debug-Screen in den Einstellungen (Einträge je Tabelle) */
@Dao
interface DatabaseDiagnosticsDao {
    @Query("SELECT COUNT(*) FROM app_settings")
    suspend fun countAppSettings(): Int

    @Query("SELECT COUNT(*) FROM muscle_groups")
    suspend fun countMuscleGroups(): Int

    @Query("SELECT COUNT(*) FROM exercises")
    suspend fun countExercises(): Int

    @Query("SELECT COUNT(*) FROM machines")
    suspend fun countMachines(): Int

    @Query("SELECT COUNT(*) FROM exercise_setups")
    suspend fun countExerciseSetups(): Int

    @Query("SELECT COUNT(*) FROM programs")
    suspend fun countPrograms(): Int

    @Query("SELECT COUNT(*) FROM workout_templates")
    suspend fun countWorkoutTemplates(): Int

    @Query("SELECT COUNT(*) FROM template_items")
    suspend fun countTemplateItems(): Int

    @Query("SELECT COUNT(*) FROM rotation_days")
    suspend fun countRotationDays(): Int

    @Query("SELECT COUNT(*) FROM rotation_day_templates")
    suspend fun countRotationDayTemplates(): Int

    @Query("SELECT COUNT(*) FROM daily_logs")
    suspend fun countDailyLogs(): Int

    @Query("SELECT COUNT(*) FROM workouts")
    suspend fun countWorkouts(): Int

    @Query("SELECT COUNT(*) FROM workout_sets")
    suspend fun countWorkoutSets(): Int

    @Query("SELECT COUNT(*) FROM import_batches")
    suspend fun countImportBatches(): Int

    @Query("SELECT COUNT(*) FROM hrv_samples")
    suspend fun countHrvSamples(): Int

    suspend fun getAllTableCounts(): List<TableRowCount> = listOf(
        TableRowCount("app_settings", countAppSettings()),
        TableRowCount("muscle_groups", countMuscleGroups()),
        TableRowCount("exercises", countExercises()),
        TableRowCount("machines", countMachines()),
        TableRowCount("exercise_setups", countExerciseSetups()),
        TableRowCount("programs", countPrograms()),
        TableRowCount("workout_templates", countWorkoutTemplates()),
        TableRowCount("template_items", countTemplateItems()),
        TableRowCount("rotation_days", countRotationDays()),
        TableRowCount("rotation_day_templates", countRotationDayTemplates()),
        TableRowCount("daily_logs", countDailyLogs()),
        TableRowCount("workouts", countWorkouts()),
        TableRowCount("workout_sets", countWorkoutSets()),
        TableRowCount("import_batches", countImportBatches()),
        TableRowCount("hrv_samples", countHrvSamples())
    )
}
