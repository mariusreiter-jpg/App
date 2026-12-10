package de.marius.tracker.data.db

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.sqlite.db.SupportSQLiteDatabase
import de.marius.tracker.data.db.dao.DailyTrackerDao
import de.marius.tracker.data.db.dao.DatabaseDiagnosticsDao
import de.marius.tracker.data.db.dao.ImportDao
import de.marius.tracker.data.db.dao.SettingsDao
import de.marius.tracker.data.db.dao.TrainingDao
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

@Database(
    entities = [
        AppSettingsEntity::class,
        MuscleGroupEntity::class,
        ExerciseEntity::class,
        MachineEntity::class,
        ExerciseSetupEntity::class,
        ProgramEntity::class,
        WorkoutTemplateEntity::class,
        TemplateItemEntity::class,
        RotationDayEntity::class,
        RotationDayTemplateEntity::class,
        DailyLogEntity::class,
        WorkoutEntity::class,
        WorkoutSetEntity::class,
        ImportBatchEntity::class,
        HrvSampleEntity::class
    ],
    version = DatabaseMigrations.CURRENT_VERSION,
    exportSchema = true
)
abstract class TrackerDatabase : RoomDatabase() {
    abstract fun settingsDao(): SettingsDao
    abstract fun trainingDao(): TrainingDao
    abstract fun dailyTrackerDao(): DailyTrackerDao
    abstract fun importDao(): ImportDao
    abstract fun diagnosticsDao(): DatabaseDiagnosticsDao

    companion object {
        const val DATABASE_NAME = "eisen_biofeedback_local.db"

        @Volatile
        private var INSTANCE: TrackerDatabase? = null

        fun getInstance(context: Context): TrackerDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    TrackerDatabase::class.java,
                    DATABASE_NAME
                )
                    // Bewusst KEIN fallbackToDestructiveMigration() – lokale Daten werden nie gelöscht.
                    .addMigrations(*DatabaseMigrations.ALL_MIGRATIONS)
                    .addCallback(object : Callback() {
                        override fun onOpen(db: SupportSQLiteDatabase) {
                            super.onOpen(db)
                            db.execSQL("PRAGMA foreign_keys = ON;")
                        }
                    })
                    .build()
                    .also { INSTANCE = it }
            }
        }

        /**
         * Schließt die Room-Instanz sauber (z. B. unmittelbar vor dem Einspielen eines SQLite-Backups).
         */
        fun closeAndResetInstance() {
            synchronized(this) {
                INSTANCE?.close()
                INSTANCE = null
            }
        }
    }
}
