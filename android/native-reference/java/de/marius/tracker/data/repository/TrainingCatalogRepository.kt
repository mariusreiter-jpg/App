package de.marius.tracker.data.repository

import androidx.room.withTransaction
import de.marius.tracker.data.db.SchemaValidators
import de.marius.tracker.data.db.TrackerDatabase
import de.marius.tracker.data.db.entity.ExerciseEntity
import de.marius.tracker.data.db.entity.ExerciseSetupEntity
import de.marius.tracker.data.db.entity.MachineEntity

/**
 * Repository für Bereich A (SPEC 3.1–3.5):
 * - Übungskatalog anlegen/bearbeiten/archivieren
 * - Maschinen inkl. Plate-Loaded-Eingabemodus (gesamt / pro Seite)
 * - Übungs-Setups mit transaktionaler Versionierung (SPEC 3.3: alte Version is_active = 0, neue version + 1)
 * - Globale Feld-Sichtbarkeit & Standard-Metrik (RIR/RPE)
 */
class TrainingCatalogRepository(private val db: TrackerDatabase) {

    private val trainingDao = db.trainingDao()
    private val settingsDao = db.settingsDao()

    fun observeMuscleGroups() = trainingDao.observeMuscleGroups()
    fun observeActiveExercises() = trainingDao.observeActiveExercises()
    fun observeMachines() = trainingDao.observeMachines()
    fun observeSetupsForExercise(exerciseId: Long) =
        trainingDao.observeSetupsForExercise(exerciseId)
    fun observeSettings() = settingsDao.observeSettings()

    suspend fun saveExercise(entity: ExerciseEntity): Long {
        SchemaValidators.validateExercise(entity)
        return if (entity.id == 0L) {
            trainingDao.insertExercise(entity)
        } else {
            trainingDao.updateExercise(entity)
            entity.id
        }
    }

    suspend fun setExerciseArchived(exerciseId: Long, archived: Boolean) {
        trainingDao.setExerciseArchived(exerciseId, if (archived) 1 else 0)
    }

    suspend fun saveMachine(entity: MachineEntity): Long {
        val normalized = entity.copy(
            plateEntryMode = if (entity.loadType == "plate_loaded") {
                entity.plateEntryMode ?: "total"
            } else {
                null
            }
        )
        SchemaValidators.validateMachine(normalized)
        return if (normalized.id == 0L) {
            trainingDao.insertMachine(normalized)
        } else {
            trainingDao.updateMachine(normalized)
            normalized.id
        }
    }

    suspend fun deleteMachine(machineId: Long) {
        trainingDao.deleteMachine(machineId)
    }

    suspend fun createSetup(entity: ExerciseSetupEntity): Long {
        val v1 = entity.copy(id = 0L, rootSetupId = null, version = 1, isActive = 1)
        SchemaValidators.validateSetup(v1)
        return trainingDao.insertSetup(v1)
    }

    /**
     * SPEC 3.3 Setup-Versionierung:
     * Alte Version bleibt unverändert erhalten (is_active = 0), neue Zeile mit version + 1 wird aktiv.
     */
    suspend fun updateSetupAsNewVersion(
        previousSetupId: Long,
        updated: ExerciseSetupEntity
    ): Long = db.withTransaction {
        val existing = trainingDao.getSetupById(previousSetupId)
            ?: error("Setup #$previousSetupId nicht gefunden")
        val rootId = existing.rootSetupId ?: existing.id
        val nextVersion = existing.version + 1

        trainingDao.deactivateSetupChain(rootId)

        val nextEntity = updated.copy(
            id = 0L,
            exerciseId = existing.exerciseId,
            rootSetupId = rootId,
            version = nextVersion,
            isActive = 1
        )
        SchemaValidators.validateSetup(nextEntity)
        trainingDao.insertSetup(nextEntity)
    }

    suspend fun updateGlobalEffortType(effortType: String) {
        require(effortType in setOf("RIR", "RPE")) { "Ungültige Metrik: $effortType" }
        settingsDao.updateDefaultEffortType(effortType)
    }

    suspend fun updateGlobalFieldConfigJson(fieldConfigJson: String) {
        settingsDao.updateFieldConfigJson(fieldConfigJson)
    }
}
