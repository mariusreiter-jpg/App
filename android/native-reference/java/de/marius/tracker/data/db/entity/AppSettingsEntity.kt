package de.marius.tracker.data.db.entity

import androidx.room.ColumnInfo
import androidx.room.Entity
import androidx.room.PrimaryKey
import de.marius.tracker.data.db.SchemaValidators

@Entity(tableName = "app_settings")
data class AppSettingsEntity(
    @PrimaryKey
    @ColumnInfo(name = "id")
    val id: Int = 1,

    @ColumnInfo(name = "athlete_name", defaultValue = "''")
    val athleteName: String = "",

    @ColumnInfo(name = "default_effort_type", defaultValue = "'RIR'")
    val defaultEffortType: String = "RIR",

    @ColumnInfo(name = "field_config_json")
    val fieldConfigJson: String,

    @ColumnInfo(name = "export_columns_json")
    val exportColumnsJson: String? = null,

    @ColumnInfo(name = "cardio_exercise_types_json")
    val cardioExerciseTypesJson: String? = null,

    @ColumnInfo(name = "design_overrides_json")
    val designOverridesJson: String? = null,

    @ColumnInfo(name = "glucose_unit", defaultValue = "'mmol/L'")
    val glucoseUnit: String = "mmol/L",

    @ColumnInfo(name = "export_date_format", defaultValue = "'sheet'")
    val exportDateFormat: String = "sheet"
) {
    init {
        require(id == 1) { "app_settings darf nur genau eine Zeile mit id = 1 enthalten" }
        SchemaValidators.requireIn(defaultEffortType, SchemaValidators.EFFORT_TYPES, "default_effort_type")
        SchemaValidators.requireIn(glucoseUnit, SchemaValidators.GLUCOSE_UNITS, "glucose_unit")
        SchemaValidators.requireIn(exportDateFormat, SchemaValidators.EXPORT_DATE_FORMATS, "export_date_format")
    }
}
