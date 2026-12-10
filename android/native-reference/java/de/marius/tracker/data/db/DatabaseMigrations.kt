package de.marius.tracker.data.db

import androidx.room.migration.Migration

/**
 * Versionierte Migrationsstrategie – KEINE destructive migration erlaubt!
 * Jede Schema-Änderung ab Version 2 erhält hier ein explizites Migration(n, n + 1)-Objekt,
 * damit lokale Trainings- und Biofeedback-Daten niemals gelöscht werden.
 */
object DatabaseMigrations {
    const val CURRENT_VERSION: Int = 1

    val ALL_MIGRATIONS: Array<Migration> = arrayOf(
        // Zukünftige Migrationen hier eintragen, z. B.:
        // object : Migration(1, 2) { override fun migrate(db: SupportSQLiteDatabase) { ... } }
    )
}
