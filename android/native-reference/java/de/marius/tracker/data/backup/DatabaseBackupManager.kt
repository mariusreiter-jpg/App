package de.marius.tracker.data.backup

import android.content.Context
import android.content.Intent
import android.database.sqlite.SQLiteDatabase
import android.net.Uri
import androidx.core.content.FileProvider
import de.marius.tracker.data.db.DatabaseMigrations
import de.marius.tracker.data.db.TrackerDatabase
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter

data class BackupSummary(
    val fileName: String,
    val byteLength: Long,
    val schemaVersion: Int,
    val dailyLogsCount: Int,
    val workoutsCount: Int,
    val workoutSetsCount: Int,
    val exercisesCount: Int,
    val totalRows: Int
)

sealed class BackupValidationResult {
    data class Valid(
        val stagedFile: File,
        val summary: BackupSummary
    ) : BackupValidationResult()

    data class Invalid(
        val reason: String,
        val details: String? = null
    ) : BackupValidationResult()
}

/**
 * Lokales SQLite-Backup & Restore laut docs/SPEC.md 3.11 (keine INTERNET-Berechtigung).
 * - Export: WAL-Checkpoint -> eigenständige .db-Datei in cacheDir/backups -> Teilen-Menü (FileProvider).
 * - Import: Kopie in Temp-Datei -> SQLite-Header, PRAGMA quick_check, PRAGMA foreign_key_check,
 *   Schema-Version, alle 15 App-Tabellen, Pflichtspalten & app_settings (id=1) prüfen ->
 *   erst nach Warnung + Bestätigung ersetzen und App sauber neu starten.
 */
class DatabaseBackupManager(private val context: Context) {

    private val fileNameFormatter = DateTimeFormatter.ofPattern("yyyy-MM-dd_HHmm")

    fun exportBackupAndShare(): File {
        val db = TrackerDatabase.getInstance(context)
        // WAL-Journal vollständig in die Hauptdatei zurückschreiben, damit das Backup eigenständig ist
        db.openHelper.writableDatabase.query("PRAGMA wal_checkpoint(FULL)").use { cursor ->
            cursor.moveToFirst()
        }

        val sourceDb = context.getDatabasePath(TrackerDatabase.DATABASE_NAME)
        require(sourceDb.exists()) { "Lokale Datenbankdatei nicht gefunden." }

        val backupDir = File(context.cacheDir, "backups").apply { mkdirs() }
        val fileName = "eisen_biofeedback_backup_${LocalDateTime.now().format(fileNameFormatter)}.db"
        val targetFile = File(backupDir, fileName)

        sourceDb.copyTo(targetFile, overwrite = true)

        val uri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            targetFile
        )
        val shareIntent = Intent(Intent.ACTION_SEND).apply {
            type = "application/vnd.sqlite3"
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, fileName)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        val chooser = Intent.createChooser(shareIntent, "Datenbank-Backup teilen (z. B. Google Drive)").apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(chooser)
        return targetFile
    }

    /**
     * Kopiert die per SAF gewählte Datei in eine temporäre Datei und prüft sie streng,
     * ohne die produktive Datenbank anzutasten.
     */
    fun stageAndValidateBackup(uri: Uri, displayName: String = "backup.db"): BackupValidationResult {
        val stagingDir = File(context.cacheDir, "backup_staging").apply { mkdirs() }
        val stagedFile = File(stagingDir, "candidate_${System.currentTimeMillis()}.db")

        runCatching {
            context.contentResolver.openInputStream(uri)?.use { input ->
                FileOutputStream(stagedFile).use { output ->
                    input.copyTo(output)
                }
            } ?: error("Datei konnte nicht geöffnet werden.")
        }.onFailure { err ->
            stagedFile.delete()
            return BackupValidationResult.Invalid(
                reason = "Ausgewählte Datei konnte nicht gelesen werden.",
                details = err.message
            )
        }

        val validation = validateStagedFile(stagedFile, displayName)
        if (validation is BackupValidationResult.Invalid) {
            stagedFile.delete()
        }
        return validation
    }

    fun validateStagedFile(file: File, displayName: String): BackupValidationResult {
        if (!file.exists() || file.length() < 100L) {
            return BackupValidationResult.Invalid("Die ausgewählte Datei ist leer oder zu klein.")
        }

        val header = ByteArray(16)
        FileInputStream(file).use { it.read(header) }
        if (!header.contentEquals(SQLITE_MAGIC_BYTES)) {
            return BackupValidationResult.Invalid(
                reason = "Keine gültige SQLite-Datenbankdatei.",
                details = "SQLite-3-Dateikopf fehlt."
            )
        }

        var candidateDb: SQLiteDatabase? = null
        return try {
            candidateDb = SQLiteDatabase.openDatabase(
                file.absolutePath,
                null,
                SQLiteDatabase.OPEN_READONLY
            )

            // 1. Integritätsprüfung
            val quickResult = querySingleString(candidateDb, "PRAGMA quick_check")
            if (!quickResult.equals("ok", ignoreCase = true)) {
                return BackupValidationResult.Invalid(
                    reason = "Die Backup-Datei ist beschädigt.",
                    details = quickResult
                )
            }

            // 2. Schema-Version prüfen
            val schemaVersion = querySingleInt(candidateDb, "PRAGMA user_version")
            if (schemaVersion > DatabaseMigrations.CURRENT_VERSION) {
                return BackupValidationResult.Invalid(
                    reason = "Backup stammt aus einer neueren App-Version (Schema v$schemaVersion, unterstützt bis v${DatabaseMigrations.CURRENT_VERSION})."
                )
            }

            // 3. Alle 15 App-Tabellen prüfen
            val existingTables = HashSet<String>()
            candidateDb.rawQuery(
                "SELECT name FROM sqlite_master WHERE type = 'table'",
                null
            ).use { cursor ->
                while (cursor.moveToNext()) {
                    existingTables.add(cursor.getString(0))
                }
            }
            val missingTables = REQUIRED_TABLES.filterNot { existingTables.contains(it) }
            if (missingTables.isNotEmpty()) {
                return BackupValidationResult.Invalid(
                    reason = "Diese SQLite-Datei gehört nicht zu dieser App.",
                    details = "Fehlende Tabellen: ${missingTables.take(5).joinToString(", ")}"
                )
            }

            // 4. Pflichtspalten der Kerntabellen prüfen
            for ((table, cols) in REQUIRED_COLUMNS) {
                val presentCols = HashSet<String>()
                candidateDb.rawQuery("PRAGMA table_info($table)", null).use { cursor ->
                    while (cursor.moveToNext()) {
                        presentCols.add(cursor.getString(1))
                    }
                }
                val missingCols = cols.filterNot { presentCols.contains(it) }
                if (missingCols.isNotEmpty()) {
                    return BackupValidationResult.Invalid(
                        reason = "Inkompatible Tabellenstruktur in „$table“.",
                        details = "Fehlende Spalten: ${missingCols.joinToString(", ")}"
                    )
                }
            }

            // 5. app_settings (id = 1) prüfen
            if (querySingleInt(candidateDb, "SELECT COUNT(*) FROM app_settings WHERE id = 1") != 1) {
                return BackupValidationResult.Invalid("App-Konfiguration (app_settings) fehlt im Backup.")
            }

            // 6. Fremdschlüssel-Prüfung
            candidateDb.rawQuery("PRAGMA foreign_key_check", null).use { cursor ->
                if (cursor.count > 0) {
                    return BackupValidationResult.Invalid(
                        reason = "Das Backup enthält ${cursor.count} Fremdschlüssel-Fehler und wurde abgelehnt."
                    )
                }
            }

            val totalRows = REQUIRED_TABLES.sumOf { querySingleInt(candidateDb, "SELECT COUNT(*) FROM $it") }
            val summary = BackupSummary(
                fileName = displayName,
                byteLength = file.length(),
                schemaVersion = if (schemaVersion > 0) schemaVersion else DatabaseMigrations.CURRENT_VERSION,
                dailyLogsCount = querySingleInt(candidateDb, "SELECT COUNT(*) FROM daily_logs"),
                workoutsCount = querySingleInt(candidateDb, "SELECT COUNT(*) FROM workouts"),
                workoutSetsCount = querySingleInt(candidateDb, "SELECT COUNT(*) FROM workout_sets"),
                exercisesCount = querySingleInt(candidateDb, "SELECT COUNT(*) FROM exercises"),
                totalRows = totalRows
            )

            BackupValidationResult.Valid(stagedFile = file, summary = summary)
        } catch (err: Exception) {
            BackupValidationResult.Invalid(
                reason = "Datei konnte nicht als SQLite-Datenbank geöffnet werden.",
                details = err.message
            )
        } finally {
            candidateDb?.close()
        }
    }

    /**
     * Ersetzt nach Warnung & Bestätigung des Nutzers die aktive Room-Datenbank atomar
     * (inkl. automatischer Sicherheitskopie für Rollback bei I/O-Fehlern) und startet die App neu.
     */
    fun restoreValidatedBackupAndRestart(validBackup: BackupValidationResult.Valid) {
        val targetDb = context.getDatabasePath(TrackerDatabase.DATABASE_NAME)
        val walFile = File("${targetDb.absolutePath}-wal")
        val shmFile = File("${targetDb.absolutePath}-shm")
        val safetyCopy = File("${targetDb.absolutePath}.rollback_bak")

        TrackerDatabase.closeAndResetInstance()

        try {
            if (targetDb.exists()) {
                targetDb.copyTo(safetyCopy, overwrite = true)
            }
            walFile.delete()
            shmFile.delete()

            validBackup.stagedFile.copyTo(targetDb, overwrite = true)
            safetyCopy.delete()
            validBackup.stagedFile.delete()
        } catch (err: Exception) {
            // Bei Kopierfehler vorherigen Zustand wiederherstellen
            if (safetyCopy.exists()) {
                safetyCopy.copyTo(targetDb, overwrite = true)
                safetyCopy.delete()
            }
            throw err
        }

        restartAppProcess()
    }

    private fun restartAppProcess() {
        val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)
            ?: return
        val restartIntent = Intent.makeRestartActivityTask(launchIntent.component)
        context.startActivity(restartIntent)
        Runtime.getRuntime().exit(0)
    }

    private fun querySingleInt(db: SQLiteDatabase, sql: String): Int {
        db.rawQuery(sql, null).use { cursor ->
            return if (cursor.moveToFirst()) cursor.getInt(0) else 0
        }
    }

    private fun querySingleString(db: SQLiteDatabase, sql: String): String {
        db.rawQuery(sql, null).use { cursor ->
            return if (cursor.moveToFirst()) cursor.getString(0) ?: "" else ""
        }
    }

    companion object {
        private val SQLITE_MAGIC_BYTES = "SQLite format 3\u0000".toByteArray(Charsets.US_ASCII)

        private val REQUIRED_TABLES = listOf(
            "app_settings",
            "muscle_groups",
            "exercises",
            "machines",
            "exercise_setups",
            "programs",
            "workout_templates",
            "template_items",
            "rotation_days",
            "rotation_day_templates",
            "daily_logs",
            "workouts",
            "workout_sets",
            "import_batches",
            "hrv_samples"
        )

        private val REQUIRED_COLUMNS = mapOf(
            "app_settings" to listOf("id", "default_effort_type", "field_config_json", "glucose_unit"),
            "daily_logs" to listOf("id", "log_date", "bodyweight_kg", "field_sources_json"),
            "workouts" to listOf("id", "daily_log_id", "workout_date", "title"),
            "workout_sets" to listOf("id", "workout_id", "setup_id", "load_kg", "reps_full"),
            "exercise_setups" to listOf("id", "exercise_id", "root_setup_id", "version"),
            "hrv_samples" to listOf("id", "batch_id", "measured_at", "log_date", "source_key", "hrv_ms")
        )
    }
}
