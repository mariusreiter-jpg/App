package de.marius.tracker.data.repository

import androidx.room.withTransaction
import de.marius.tracker.data.db.SchemaValidators
import de.marius.tracker.data.db.TrackerDatabase
import de.marius.tracker.data.db.entity.DailyLogEntity
import de.marius.tracker.data.db.entity.ExerciseSetupEntity
import de.marius.tracker.data.db.entity.RotationDayEntity
import de.marius.tracker.data.db.entity.RotationDayTemplateEntity
import de.marius.tracker.data.db.entity.WorkoutEntity
import de.marius.tracker.data.db.entity.WorkoutSetEntity

/**
 * Repository für Schritt 4 (SPEC 3.6):
 * - Trainingstage frei aus Blöcken zusammenstellen (rotation_days + rotation_day_templates)
 * - Workout starten inkl. automatischer daily_logs-Zuordnung (daily_log_id)
 * - Sätze loggen (Gewicht, Zusatzgewicht, Wdh., Partials, RIR/RPE, Satztyp, Seite)
 * - Workout abschließen mit Bewertung (1–5) & Hinweis
 */
class WorkoutRepository(private val db: TrackerDatabase) {

    private val trainingDao = db.trainingDao()
    private val dailyDao = db.dailyTrackerDao()

    suspend fun saveRotationDayWithTemplates(
        programId: Long,
        dayId: Long?,
        dayIndex: Int,
        label: String,
        templateIds: List<Long>
    ): Long = db.withTransaction {
        val cleanLabel = label.trim()
        require(cleanLabel.isNotEmpty()) { "Name des Trainingstags darf nicht leer sein." }

        val targetDayId = if (dayId == null) {
            trainingDao.insertRotationDay(
                RotationDayEntity(
                    programId = programId,
                    dayIndex = dayIndex,
                    label = cleanLabel,
                    isRestDay = 0
                )
            )
        } else {
            trainingDao.updateRotationDayLabel(dayId, cleanLabel)
            trainingDao.clearRotationDayTemplates(dayId)
            dayId
        }

        templateIds.distinct().forEachIndexed { idx, tmplId ->
            trainingDao.insertRotationDayTemplate(
                RotationDayTemplateEntity(
                    rotationDayId = targetDayId,
                    templateId = tmplId,
                    sortOrder = idx + 1
                )
            )
        }
        targetDayId
    }

    suspend fun startWorkoutForDate(
        workoutDateIso: String,
        rotationDayId: Long?,
        title: String,
        startedAtIso: String
    ): Long = db.withTransaction {
        val existingDay = dailyDao.getDailyLogByDate(workoutDateIso)
        val dailyLogId = existingDay?.id ?: dailyDao.upsertDailyLog(
            DailyLogEntity(logDate = workoutDateIso)
        )
        val workout = WorkoutEntity(
            dailyLogId = dailyLogId,
            rotationDayId = rotationDayId,
            workoutDate = workoutDateIso,
            title = title.trim().ifEmpty { "Freies Training" },
            startedAt = startedAtIso
        )
        SchemaValidators.validateWorkout(workout)
        trainingDao.insertWorkout(workout)
    }

    suspend fun ensureActiveSetupId(exerciseId: Long): Long {
        val active = trainingDao.getFirstActiveSetupForExercise(exerciseId)
        if (active != null) return active.id
        val fallback = ExerciseSetupEntity(
            exerciseId = exerciseId,
            setupLabel = "Standard-Setup",
            executionType = "bilateral",
            version = 1,
            isActive = 1
        )
        SchemaValidators.validateSetup(fallback)
        return trainingDao.insertSetup(fallback)
    }

    suspend fun logSet(setEntity: WorkoutSetEntity): Long {
        SchemaValidators.validateWorkoutSet(setEntity)
        return trainingDao.insertWorkoutSet(setEntity)
    }

    suspend fun finishWorkout(
        workoutId: Long,
        title: String,
        rating: Int?,
        notes: String?,
        finishedAtIso: String
    ) {
        if (rating != null) {
            require(rating in 1..5) { "Bewertung muss zwischen 1 und 5 liegen." }
        }
        trainingDao.finishWorkout(
            workoutId = workoutId,
            title = title.trim().ifEmpty { "Training" },
            rating = rating,
            notes = notes?.trim()?.ifEmpty { null },
            finishedAt = finishedAtIso
        )
    }
}
