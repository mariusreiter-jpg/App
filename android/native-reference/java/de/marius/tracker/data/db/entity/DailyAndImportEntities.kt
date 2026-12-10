package de.marius.tracker.data.db.entity

import androidx.room.ColumnInfo
import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey
import de.marius.tracker.data.db.SchemaValidators

// ===== BEREICH B: DAILY TRACKER =====

@Entity(
    tableName = "daily_logs",
    indices = [Index(value = ["log_date"], unique = true)]
)
data class DailyLogEntity(
    @PrimaryKey(autoGenerate = true)
    @ColumnInfo(name = "id")
    val id: Long = 0,

    @ColumnInfo(name = "log_date")
    val logDate: String,

    @ColumnInfo(name = "bodyweight_kg")
    val bodyweightKg: Double? = null,

    @ColumnInfo(name = "weigh_in_time")
    val weighInTime: String? = null,

    @ColumnInfo(name = "hunger_score")
    val hungerScore: Int? = null,

    @ColumnInfo(name = "cravings_text")
    val cravingsText: String? = null,

    @ColumnInfo(name = "off_plan_meals_text")
    val offPlanMealsText: String? = null,

    @ColumnInfo(name = "digestion_issues_text")
    val digestionIssuesText: String? = null,

    @ColumnInfo(name = "steps")
    val steps: Int? = null,

    @ColumnInfo(name = "cardio_minutes")
    val cardioMinutes: Int? = null,

    @ColumnInfo(name = "sleep_duration_minutes")
    val sleepDurationMinutes: Int? = null,

    @ColumnInfo(name = "sleep_quality_score")
    val sleepQualityScore: Int? = null,

    @ColumnInfo(name = "bedtime")
    val bedtime: String? = null,

    @ColumnInfo(name = "waketime")
    val waketime: String? = null,

    @ColumnInfo(name = "energy_score")
    val energyScore: Int? = null,

    @ColumnInfo(name = "mood_score")
    val moodScore: Int? = null,

    @ColumnInfo(name = "stress_score")
    val stressScore: Int? = null,

    @ColumnInfo(name = "recovery_score")
    val recoveryScore: Int? = null,

    @ColumnInfo(name = "soreness")
    val soreness: String? = null,

    @ColumnInfo(name = "resting_hr_bpm")
    val restingHrBpm: Int? = null,

    @ColumnInfo(name = "hrv_ms")
    val hrvMs: Double? = null,

    @ColumnInfo(name = "bp_systolic")
    val bpSystolic: Int? = null,

    @ColumnInfo(name = "bp_diastolic")
    val bpDiastolic: Int? = null,

    @ColumnInfo(name = "blood_glucose")
    val bloodGlucose: Double? = null,

    @ColumnInfo(name = "field_sources_json")
    val fieldSourcesJson: String? = null,

    @ColumnInfo(name = "hc_last_synced_at")
    val hcLastSyncedAt: String? = null
) {
    init {
        SchemaValidators.requireNullableScore(hungerScore, "hunger_score")
        SchemaValidators.requireNullableScore(sleepQualityScore, "sleep_quality_score")
        SchemaValidators.requireNullableScore(energyScore, "energy_score")
        SchemaValidators.requireNullableScore(moodScore, "mood_score")
        SchemaValidators.requireNullableScore(stressScore, "stress_score")
        SchemaValidators.requireNullableScore(recoveryScore, "recovery_score")
        SchemaValidators.requireNullableIn(soreness, SchemaValidators.SORENESS_VALUES, "soreness")
    }
}

// ===== BRÜCKE A <-> B =====

@Entity(
    tableName = "workouts",
    foreignKeys = [
        ForeignKey(
            entity = DailyLogEntity::class,
            parentColumns = ["id"],
            childColumns = ["daily_log_id"],
            onDelete = ForeignKey.CASCADE
        ),
        ForeignKey(
            entity = RotationDayEntity::class,
            parentColumns = ["id"],
            childColumns = ["rotation_day_id"],
            onDelete = ForeignKey.SET_NULL
        )
    ],
    indices = [
        Index(value = ["daily_log_id"]),
        Index(value = ["rotation_day_id"]),
        Index(value = ["workout_date"], name = "idx_workouts_date")
    ]
)
data class WorkoutEntity(
    @PrimaryKey(autoGenerate = true)
    @ColumnInfo(name = "id")
    val id: Long = 0,

    @ColumnInfo(name = "daily_log_id")
    val dailyLogId: Long,

    @ColumnInfo(name = "rotation_day_id")
    val rotationDayId: Long? = null,

    @ColumnInfo(name = "workout_date")
    val workoutDate: String,

    @ColumnInfo(name = "title")
    val title: String,

    @ColumnInfo(name = "strength_performance_rating")
    val strengthPerformanceRating: Int? = null,

    @ColumnInfo(name = "workout_notes")
    val workoutNotes: String? = null,

    @ColumnInfo(name = "started_at")
    val startedAt: String? = null,

    @ColumnInfo(name = "finished_at")
    val finishedAt: String? = null
) {
    init {
        SchemaValidators.requireNullableScore(strengthPerformanceRating, "strength_performance_rating")
    }
}

@Entity(
    tableName = "workout_sets",
    foreignKeys = [
        ForeignKey(
            entity = WorkoutEntity::class,
            parentColumns = ["id"],
            childColumns = ["workout_id"],
            onDelete = ForeignKey.CASCADE
        ),
        ForeignKey(
            entity = ExerciseSetupEntity::class,
            parentColumns = ["id"],
            childColumns = ["setup_id"],
            onDelete = ForeignKey.RESTRICT
        ),
        ForeignKey(
            entity = TemplateItemEntity::class,
            parentColumns = ["id"],
            childColumns = ["template_item_id"],
            onDelete = ForeignKey.SET_NULL
        )
    ],
    indices = [
        Index(value = ["workout_id"]),
        Index(value = ["setup_id"], name = "idx_sets_setup"),
        Index(value = ["template_item_id"])
    ]
)
data class WorkoutSetEntity(
    @PrimaryKey(autoGenerate = true)
    @ColumnInfo(name = "id")
    val id: Long = 0,

    @ColumnInfo(name = "workout_id")
    val workoutId: Long,

    @ColumnInfo(name = "setup_id")
    val setupId: Long,

    @ColumnInfo(name = "template_item_id")
    val templateItemId: Long? = null,

    @ColumnInfo(name = "set_order")
    val setOrder: Int,

    @ColumnInfo(name = "side", defaultValue = "'both'")
    val side: String = "both",

    @ColumnInfo(name = "set_type", defaultValue = "'working'")
    val setType: String = "working",

    @ColumnInfo(name = "load_kg", defaultValue = "0")
    val loadKg: Double = 0.0,

    @ColumnInfo(name = "added_weight_kg", defaultValue = "0")
    val addedWeightKg: Double = 0.0,

    @ColumnInfo(name = "reps_full")
    val repsFull: Int,

    @ColumnInfo(name = "reps_partials", defaultValue = "0")
    val repsPartials: Int = 0,

    @ColumnInfo(name = "effort_type", defaultValue = "'RIR'")
    val effortType: String = "RIR",

    @ColumnInfo(name = "effort_value")
    val effortValue: Double? = null,

    @ColumnInfo(name = "tempo")
    val tempo: String? = null,

    @ColumnInfo(name = "rest_seconds")
    val restSeconds: Int? = null,

    @ColumnInfo(name = "intensity_technique")
    val intensityTechnique: String? = null
) {
    init {
        SchemaValidators.requireIn(side, SchemaValidators.SET_SIDES, "side")
        SchemaValidators.requireIn(setType, SchemaValidators.SET_TYPES, "set_type")
        SchemaValidators.requireIn(effortType, SchemaValidators.EFFORT_TYPES, "effort_type")
    }
}

// ===== BEREICH C: IMPORT =====

@Entity(tableName = "import_batches")
data class ImportBatchEntity(
    @PrimaryKey(autoGenerate = true)
    @ColumnInfo(name = "id")
    val id: Long = 0,

    @ColumnInfo(name = "source")
    val source: String,

    @ColumnInfo(name = "file_name")
    val fileName: String? = null,

    @ColumnInfo(name = "imported_at", defaultValue = "CURRENT_TIMESTAMP")
    val importedAt: String? = null,

    @ColumnInfo(name = "date_from")
    val dateFrom: String? = null,

    @ColumnInfo(name = "date_to")
    val dateTo: String? = null,

    @ColumnInfo(name = "rows_total", defaultValue = "0")
    val rowsTotal: Int = 0,

    @ColumnInfo(name = "rows_used", defaultValue = "0")
    val rowsUsed: Int = 0,

    @ColumnInfo(name = "rows_rejected", defaultValue = "0")
    val rowsRejected: Int = 0,

    @ColumnInfo(name = "report_json")
    val reportJson: String? = null
) {
    init {
        SchemaValidators.requireIn(source, SchemaValidators.IMPORT_SOURCES, "source")
    }
}

@Entity(
    tableName = "hrv_samples",
    foreignKeys = [
        ForeignKey(
            entity = ImportBatchEntity::class,
            parentColumns = ["id"],
            childColumns = ["batch_id"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [
        Index(value = ["batch_id"]),
        Index(value = ["log_date"], name = "idx_hrv_date"),
        Index(value = ["measured_at", "source_key"], unique = true)
    ]
)
data class HrvSampleEntity(
    @PrimaryKey(autoGenerate = true)
    @ColumnInfo(name = "id")
    val id: Long = 0,

    @ColumnInfo(name = "batch_id")
    val batchId: Long,

    @ColumnInfo(name = "measured_at")
    val measuredAt: String,

    @ColumnInfo(name = "log_date")
    val logDate: String,

    @ColumnInfo(name = "source_key")
    val sourceKey: String,

    @ColumnInfo(name = "hrv_ms")
    val hrvMs: Double
)
