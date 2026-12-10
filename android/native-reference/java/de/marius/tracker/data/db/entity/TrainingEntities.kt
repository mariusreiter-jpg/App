package de.marius.tracker.data.db.entity

import androidx.room.ColumnInfo
import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey
import de.marius.tracker.data.db.SchemaValidators

// ===== BEREICH A: TRAINING =====

@Entity(
    tableName = "muscle_groups",
    indices = [Index(value = ["name"], unique = true)]
)
data class MuscleGroupEntity(
    @PrimaryKey(autoGenerate = true)
    @ColumnInfo(name = "id")
    val id: Long = 0,

    @ColumnInfo(name = "name")
    val name: String,

    @ColumnInfo(name = "sort_order", defaultValue = "0")
    val sortOrder: Int = 0
)

@Entity(
    tableName = "exercises",
    foreignKeys = [
        ForeignKey(
            entity = MuscleGroupEntity::class,
            parentColumns = ["id"],
            childColumns = ["primary_muscle_group_id"],
            onDelete = ForeignKey.RESTRICT
        )
    ],
    indices = [Index(value = ["primary_muscle_group_id"])]
)
data class ExerciseEntity(
    @PrimaryKey(autoGenerate = true)
    @ColumnInfo(name = "id")
    val id: Long = 0,

    @ColumnInfo(name = "movement")
    val movement: String,

    @ColumnInfo(name = "primary_muscle_group_id")
    val primaryMuscleGroupId: Long,

    @ColumnInfo(name = "equipment")
    val equipment: String,

    @ColumnInfo(name = "load_type")
    val loadType: String,

    @ColumnInfo(name = "bench_angle")
    val benchAngle: String? = null,

    @ColumnInfo(name = "body_position")
    val bodyPosition: String? = null,

    @ColumnInfo(name = "cable_height")
    val cableHeight: String? = null,

    @ColumnInfo(name = "variant_note")
    val variantNote: String? = null,

    @ColumnInfo(name = "display_name")
    val displayName: String? = null,

    @ColumnInfo(name = "is_archived", defaultValue = "0")
    val isArchived: Int = 0,

    @ColumnInfo(name = "created_at", defaultValue = "CURRENT_TIMESTAMP")
    val createdAt: String? = null
) {
    init {
        SchemaValidators.requireIn(equipment, SchemaValidators.EQUIPMENT_TYPES, "equipment")
        SchemaValidators.requireIn(loadType, SchemaValidators.LOAD_TYPES, "load_type")
        SchemaValidators.requireNullableIn(benchAngle, SchemaValidators.BENCH_ANGLES, "bench_angle")
        SchemaValidators.requireNullableIn(bodyPosition, SchemaValidators.BODY_POSITIONS, "body_position")
        SchemaValidators.requireNullableIn(cableHeight, SchemaValidators.CABLE_HEIGHTS, "cable_height")
    }
}

@Entity(tableName = "machines")
data class MachineEntity(
    @PrimaryKey(autoGenerate = true)
    @ColumnInfo(name = "id")
    val id: Long = 0,

    @ColumnInfo(name = "name")
    val name: String,

    @ColumnInfo(name = "manufacturer")
    val manufacturer: String? = null,

    @ColumnInfo(name = "manufacture_year")
    val manufactureYear: Int? = null,

    @ColumnInfo(name = "load_type")
    val loadType: String? = null,

    @ColumnInfo(name = "plate_entry_mode")
    val plateEntryMode: String? = null,

    @ColumnInfo(name = "has_adjustable_cam", defaultValue = "0")
    val hasAdjustableCam: Int = 0,

    @ColumnInfo(name = "field_overrides")
    val fieldOverrides: String? = null,

    @ColumnInfo(name = "notes")
    val notes: String? = null,

    @ColumnInfo(name = "created_at", defaultValue = "CURRENT_TIMESTAMP")
    val createdAt: String? = null
) {
    init {
        SchemaValidators.requireNullableIn(loadType, SchemaValidators.MACHINE_LOAD_TYPES, "machines.load_type")
        SchemaValidators.requireNullableIn(plateEntryMode, SchemaValidators.PLATE_ENTRY_MODES, "plate_entry_mode")
    }
}

@Entity(
    tableName = "exercise_setups",
    foreignKeys = [
        ForeignKey(
            entity = ExerciseEntity::class,
            parentColumns = ["id"],
            childColumns = ["exercise_id"],
            onDelete = ForeignKey.RESTRICT
        ),
        ForeignKey(
            entity = MachineEntity::class,
            parentColumns = ["id"],
            childColumns = ["machine_id"],
            onDelete = ForeignKey.SET_NULL
        ),
        ForeignKey(
            entity = ExerciseSetupEntity::class,
            parentColumns = ["id"],
            childColumns = ["root_setup_id"],
            onDelete = ForeignKey.SET_NULL
        )
    ],
    indices = [
        Index(value = ["exercise_id"]),
        Index(value = ["machine_id"]),
        Index(value = ["root_setup_id"])
    ]
)
data class ExerciseSetupEntity(
    @PrimaryKey(autoGenerate = true)
    @ColumnInfo(name = "id")
    val id: Long = 0,

    @ColumnInfo(name = "exercise_id")
    val exerciseId: Long,

    @ColumnInfo(name = "machine_id")
    val machineId: Long? = null,

    @ColumnInfo(name = "setup_label")
    val setupLabel: String? = null,

    @ColumnInfo(name = "execution_type", defaultValue = "'bilateral'")
    val executionType: String = "bilateral",

    @ColumnInfo(name = "unilateral_limb")
    val unilateralLimb: String? = null,

    @ColumnInfo(name = "custom_left_label")
    val customLeftLabel: String? = null,

    @ColumnInfo(name = "custom_right_label")
    val customRightLabel: String? = null,

    @ColumnInfo(name = "effort_type_override")
    val effortTypeOverride: String? = null,

    @ColumnInfo(name = "field_overrides")
    val fieldOverrides: String? = null,

    @ColumnInfo(name = "cam_setting")
    val camSetting: String? = null,

    @ColumnInfo(name = "seat_height")
    val seatHeight: String? = null,

    @ColumnInfo(name = "grip_type")
    val gripType: String? = null,

    @ColumnInfo(name = "grip_height")
    val gripHeight: String? = null,

    @ColumnInfo(name = "grip_width")
    val gripWidth: String? = null,

    @ColumnInfo(name = "cable_specs")
    val cableSpecs: String? = null,

    @ColumnInfo(name = "root_setup_id")
    val rootSetupId: Long? = null,

    @ColumnInfo(name = "version", defaultValue = "1")
    val version: Int = 1,

    @ColumnInfo(name = "is_active", defaultValue = "1")
    val isActive: Int = 1,

    @ColumnInfo(name = "created_at", defaultValue = "CURRENT_TIMESTAMP")
    val createdAt: String? = null
) {
    init {
        SchemaValidators.requireIn(executionType, SchemaValidators.EXECUTION_TYPES, "execution_type")
        SchemaValidators.requireNullableIn(unilateralLimb, SchemaValidators.UNILATERAL_LIMBS, "unilateral_limb")
        SchemaValidators.requireNullableIn(effortTypeOverride, SchemaValidators.EFFORT_TYPES, "effort_type_override")
    }
}

@Entity(tableName = "programs")
data class ProgramEntity(
    @PrimaryKey(autoGenerate = true)
    @ColumnInfo(name = "id")
    val id: Long = 0,

    @ColumnInfo(name = "name")
    val name: String,

    @ColumnInfo(name = "start_date")
    val startDate: String,

    @ColumnInfo(name = "is_active", defaultValue = "1")
    val isActive: Int = 1,

    @ColumnInfo(name = "notes")
    val notes: String? = null
)

@Entity(
    tableName = "workout_templates",
    foreignKeys = [
        ForeignKey(
            entity = ProgramEntity::class,
            parentColumns = ["id"],
            childColumns = ["program_id"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index(value = ["program_id"])]
)
data class WorkoutTemplateEntity(
    @PrimaryKey(autoGenerate = true)
    @ColumnInfo(name = "id")
    val id: Long = 0,

    @ColumnInfo(name = "program_id")
    val programId: Long,

    @ColumnInfo(name = "name")
    val name: String,

    @ColumnInfo(name = "sort_order", defaultValue = "0")
    val sortOrder: Int = 0
)

@Entity(
    tableName = "template_items",
    foreignKeys = [
        ForeignKey(
            entity = WorkoutTemplateEntity::class,
            parentColumns = ["id"],
            childColumns = ["template_id"],
            onDelete = ForeignKey.CASCADE
        ),
        ForeignKey(
            entity = ExerciseEntity::class,
            parentColumns = ["id"],
            childColumns = ["exercise_id"],
            onDelete = ForeignKey.RESTRICT
        ),
        ForeignKey(
            entity = ExerciseSetupEntity::class,
            parentColumns = ["id"],
            childColumns = ["default_setup_id"],
            onDelete = ForeignKey.SET_NULL
        )
    ],
    indices = [
        Index(value = ["template_id"]),
        Index(value = ["exercise_id"]),
        Index(value = ["default_setup_id"])
    ]
)
data class TemplateItemEntity(
    @PrimaryKey(autoGenerate = true)
    @ColumnInfo(name = "id")
    val id: Long = 0,

    @ColumnInfo(name = "template_id")
    val templateId: Long,

    @ColumnInfo(name = "item_order")
    val itemOrder: Int,

    @ColumnInfo(name = "exercise_id")
    val exerciseId: Long,

    @ColumnInfo(name = "default_setup_id")
    val defaultSetupId: Long? = null,

    @ColumnInfo(name = "target_sets", defaultValue = "2")
    val targetSets: Int = 2,

    @ColumnInfo(name = "rep_min")
    val repMin: Int? = null,

    @ColumnInfo(name = "rep_max")
    val repMax: Int? = null,

    @ColumnInfo(name = "set_scheme_json")
    val setSchemeJson: String? = null,

    @ColumnInfo(name = "rest_min_seconds")
    val restMinSeconds: Int? = null,

    @ColumnInfo(name = "rest_max_seconds")
    val restMaxSeconds: Int? = null,

    @ColumnInfo(name = "cues")
    val cues: String? = null,

    @ColumnInfo(name = "video_url")
    val videoUrl: String? = null
)

@Entity(
    tableName = "rotation_days",
    foreignKeys = [
        ForeignKey(
            entity = ProgramEntity::class,
            parentColumns = ["id"],
            childColumns = ["program_id"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index(value = ["program_id", "day_index"], unique = true)]
)
data class RotationDayEntity(
    @PrimaryKey(autoGenerate = true)
    @ColumnInfo(name = "id")
    val id: Long = 0,

    @ColumnInfo(name = "program_id")
    val programId: Long,

    @ColumnInfo(name = "day_index")
    val dayIndex: Int,

    @ColumnInfo(name = "label")
    val label: String,

    @ColumnInfo(name = "is_rest_day", defaultValue = "0")
    val isRestDay: Int = 0
)

@Entity(
    tableName = "rotation_day_templates",
    primaryKeys = ["rotation_day_id", "template_id"],
    foreignKeys = [
        ForeignKey(
            entity = RotationDayEntity::class,
            parentColumns = ["id"],
            childColumns = ["rotation_day_id"],
            onDelete = ForeignKey.CASCADE
        ),
        ForeignKey(
            entity = WorkoutTemplateEntity::class,
            parentColumns = ["id"],
            childColumns = ["template_id"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [Index(value = ["template_id"])]
)
data class RotationDayTemplateEntity(
    @ColumnInfo(name = "rotation_day_id")
    val rotationDayId: Long,

    @ColumnInfo(name = "template_id")
    val templateId: Long,

    @ColumnInfo(name = "sort_order", defaultValue = "0")
    val sortOrder: Int = 0
)
