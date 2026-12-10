package de.marius.tracker.data.healthconnect

import android.content.Context
import android.content.Intent
import androidx.activity.result.contract.ActivityResultContract
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateVariabilityRmssdRecord
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import de.marius.tracker.data.db.dao.ImportDao
import de.marius.tracker.data.db.dao.SettingsDao
import de.marius.tracker.data.db.entity.ImportBatchEntity
import de.marius.tracker.data.repository.DailyTrackerRepository
import de.marius.tracker.data.repository.DataSource
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import kotlin.math.roundToInt

enum class HealthConnectAvailability {
    AVAILABLE,
    UPDATE_REQUIRED,
    UNAVAILABLE
}

data class HealthConnectStatus(
    val availability: HealthConnectAvailability,
    val grantedPermissions: Set<String>,
    val hasAllCorePermissions: Boolean
)

data class HealthConnectSyncReport(
    val batchId: Long,
    val syncedAtIso: String,
    val daysTouched: Int,
    val exerciseSessionsStored: Int,
    val recordsTotal: Int
)

/**
 * Bereich C: Direkte Health-Connect-Anbindung via androidx.health.connect:connect-client (SPEC 3.7).
 * - Nur Vordergrund-Sync beim App-Start und per Button „Jetzt synchronisieren“.
 * - Berechtigungen: READ_STEPS, READ_SLEEP, READ_EXERCISE (Basis) sowie optional
 *   READ_RESTING_HEART_RATE & READ_HEART_RATE_VARIABILITY.
 * - Schritte = Tagessumme (Europe/Berlin); Schlaf = Hauptschlaf pro Aufwach-Datum;
 *   Cardio = Summe der angehakten Exercise-Typen aus app_settings.cardio_exercise_types_json,
 *   zusätzlich einzelne Sessions in field_sources_json._hc_sessions.
 * - Schreibt strikt über DailyTrackerRepository.applyAutomaticValues -> manuelle Werte geschützt.
 */
class HealthConnectManager(
    private val context: Context,
    private val settingsDao: SettingsDao,
    private val importDao: ImportDao,
    private val dailyTrackerRepository: DailyTrackerRepository
) {
    private val berlinZone: ZoneId = ZoneId.of("Europe/Berlin")
    private val dateFmt: DateTimeFormatter = DateTimeFormatter.ISO_LOCAL_DATE
    private val clockFmt: DateTimeFormatter = DateTimeFormatter.ofPattern("HH:mm")

    fun getAvailability(): HealthConnectAvailability {
        return when (HealthConnectClient.getSdkStatus(context, PROVIDER_PACKAGE_NAME)) {
            HealthConnectClient.SDK_AVAILABLE -> HealthConnectAvailability.AVAILABLE
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED ->
                HealthConnectAvailability.UPDATE_REQUIRED
            else -> HealthConnectAvailability.UNAVAILABLE
        }
    }

    private fun getClientOrNull(): HealthConnectClient? {
        return if (getAvailability() == HealthConnectAvailability.AVAILABLE) {
            HealthConnectClient.getOrCreate(context)
        } else {
            null
        }
    }

    suspend fun getStatus(): HealthConnectStatus {
        val availability = getAvailability()
        val client = getClientOrNull()
            ?: return HealthConnectStatus(availability, emptySet(), false)
        val granted = client.permissionController.getGrantedPermissions()
        return HealthConnectStatus(
            availability = availability,
            grantedPermissions = granted,
            hasAllCorePermissions = granted.containsAll(CORE_PERMISSIONS)
        )
    }

    fun createPermissionRequestContract(): ActivityResultContract<Set<String>, Set<String>> {
        return PermissionController.createRequestPermissionResultContract()
    }

    /**
     * Vordergrund-Sync der letzten [daysBack] Tage (Standard 30 Tage wg. HC-Rückwirkungslimit).
     */
    suspend fun syncLastDays(
        daysBack: Long = 30L,
        triggerLabel: String = "Health Connect Sync"
    ): HealthConnectSyncReport? {
        val client = getClientOrNull() ?: return null
        val granted = client.permissionController.getGrantedPermissions()
        if (!granted.containsAll(CORE_PERMISSIONS)) return null

        val now = Instant.now()
        val start = LocalDate.now(berlinZone)
            .minusDays(daysBack)
            .atStartOfDay(berlinZone)
            .toInstant()
        val timeFilter = TimeRangeFilter.between(start, now)
        val syncedAtIso = now.atZone(berlinZone).format(DateTimeFormatter.ISO_OFFSET_DATE_TIME)

        val enabledCardioTypes = readEnabledCardioTypes()

        var recordsTotal = 0

        // 1. Schritte: Tagessumme im lokalen Datum
        val stepsByDate = LinkedHashMap<String, Int>()
        val stepsResp = client.readRecords(
            ReadRecordsRequest(StepsRecord::class, timeRangeFilter = timeFilter)
        )
        for (rec in stepsResp.records) {
            recordsTotal += 1
            val day = rec.startTime.atZone(berlinZone).toLocalDate().format(dateFmt)
            stepsByDate[day] = (stepsByDate[day] ?: 0) + rec.count.toInt()
        }

        // 2. Schlaf: Hauptschlaf = längste Dauer pro Aufwach-Datum (endTime)
        data class MainSleep(val durationMin: Int, val bedtime: String, val waketime: String)
        val mainSleepByDate = LinkedHashMap<String, MainSleep>()
        val sleepResp = client.readRecords(
            ReadRecordsRequest(SleepSessionRecord::class, timeRangeFilter = timeFilter)
        )
        for (rec in sleepResp.records) {
            recordsTotal += 1
            val durationMin = computeSleepDurationMinutes(rec)
            if (durationMin <= 0) continue
            val startLocal = rec.startTime.atZone(berlinZone)
            val endLocal = rec.endTime.atZone(berlinZone)
            val wakeDate = endLocal.toLocalDate().format(dateFmt)
            val existing = mainSleepByDate[wakeDate]
            if (existing == null || durationMin > existing.durationMin) {
                mainSleepByDate[wakeDate] = MainSleep(
                    durationMin = durationMin,
                    bedtime = startLocal.format(clockFmt),
                    waketime = endLocal.format(clockFmt)
                )
            }
        }

        // 3. Trainings (Cardio-Summe nach Einstellung + einzelne Sessions pro Tag)
        val sessionsByDate = LinkedHashMap<String, JSONArray>()
        val cardioSumByDate = LinkedHashMap<String, Int>()
        val exerciseResp = client.readRecords(
            ReadRecordsRequest(ExerciseSessionRecord::class, timeRangeFilter = timeFilter)
        )
        var exerciseSessionsStored = 0
        for (rec in exerciseResp.records) {
            recordsTotal += 1
            val durationMin = ChronoUnit.MINUTES.between(rec.startTime, rec.endTime).toInt().coerceAtLeast(1)
            val startLocal = rec.startTime.atZone(berlinZone)
            val endLocal = rec.endTime.atZone(berlinZone)
            val day = startLocal.toLocalDate().format(dateFmt)
            val code = mapExerciseTypeCode(rec.exerciseType)
            val counted = enabledCardioTypes.contains(code)

            if (counted) {
                cardioSumByDate[day] = (cardioSumByDate[day] ?: 0) + durationMin
            }

            val arr = sessionsByDate.getOrPut(day) { JSONArray() }
            arr.put(
                JSONObject()
                    .put("id", rec.metadata.id.ifBlank { "hc-${day}-${startLocal.format(clockFmt)}-$code" })
                    .put("exerciseType", code)
                    .put("label", mapExerciseTypeLabelDe(code))
                    .put("title", rec.title ?: JSONObject.NULL)
                    .put("startTime", startLocal.format(clockFmt))
                    .put("endTime", endLocal.format(clockFmt))
                    .put("durationMinutes", durationMin)
                    .put("countedAsCardio", counted)
                    .put("sourceApp", rec.metadata.dataOrigin.packageName)
            )
            exerciseSessionsStored += 1
        }

        // 4. Optional: Ruhepuls
        val rhrByDate = LinkedHashMap<String, MutableList<Long>>()
        if (granted.contains(PERMISSION_READ_RHR)) {
            val rhrResp = client.readRecords(
                ReadRecordsRequest(RestingHeartRateRecord::class, timeRangeFilter = timeFilter)
            )
            for (rec in rhrResp.records) {
                recordsTotal += 1
                val bpm = rec.beatsPerMinute
                if (bpm in 25..220) {
                    val day = rec.time.atZone(berlinZone).toLocalDate().format(dateFmt)
                    rhrByDate.getOrPut(day) { mutableListOf() }.add(bpm)
                }
            }
        }

        // 5. Optional: HRV RMSSD (Plausibilität 5..250 ms)
        val hrvByDate = LinkedHashMap<String, MutableList<Double>>()
        if (granted.contains(PERMISSION_READ_HRV)) {
            val hrvResp = client.readRecords(
                ReadRecordsRequest(HeartRateVariabilityRmssdRecord::class, timeRangeFilter = timeFilter)
            )
            for (rec in hrvResp.records) {
                recordsTotal += 1
                val ms = rec.heartRateVariabilityMillis
                if (ms in 5.0..250.0) {
                    val day = rec.time.atZone(berlinZone).toLocalDate().format(dateFmt)
                    hrvByDate.getOrPut(day) { mutableListOf() }.add(ms)
                }
            }
        }

        val allDates = (stepsByDate.keys + mainSleepByDate.keys + sessionsByDate.keys +
            rhrByDate.keys + hrvByDate.keys).sorted()

        for (day in allDates) {
            val sleep = mainSleepByDate[day]
            val avgRhr = rhrByDate[day]?.takeIf { it.isNotEmpty() }?.average()?.roundToInt()
            val avgHrv = hrvByDate[day]?.takeIf { it.isNotEmpty() }?.average()
                ?.let { (it * 10.0).roundToInt() / 10.0 }

            dailyTrackerRepository.applyAutomaticValues(
                logDate = day,
                source = DataSource.HEALTH_CONNECT,
                steps = stepsByDate[day],
                cardioMinutes = cardioSumByDate[day],
                sleepDurationMinutes = sleep?.durationMin,
                bedtime = sleep?.bedtime,
                waketime = sleep?.waketime,
                restingHrBpm = avgRhr,
                hrvMs = avgHrv,
                syncedAtIso = syncedAtIso,
                hcExerciseSessions = sessionsByDate[day]
            )
        }

        val summaryNote = "${allDates.size} Tage synchronisiert · $exerciseSessionsStored Band-Trainings"
        val batchId = importDao.insertImportBatch(
            ImportBatchEntity(
                source = "health_connect",
                fileName = triggerLabel,
                importedAt = syncedAtIso,
                dateFrom = allDates.firstOrNull(),
                dateTo = allDates.lastOrNull(),
                rowsTotal = recordsTotal,
                rowsUsed = recordsTotal,
                rowsRejected = 0,
                reportJson = JSONObject()
                    .put("summaryNote", summaryNote)
                    .put("daysTouched", allDates.size)
                    .put("exerciseSessionsStored", exerciseSessionsStored)
                    .toString()
            )
        )

        return HealthConnectSyncReport(
            batchId = batchId,
            syncedAtIso = syncedAtIso,
            daysTouched = allDates.size,
            exerciseSessionsStored = exerciseSessionsStored,
            recordsTotal = recordsTotal
        )
    }

    private suspend fun readEnabledCardioTypes(): Set<String> {
        val raw = settingsDao.getSettings()?.cardioExerciseTypesJson
        if (raw.isNullOrBlank()) return DEFAULT_CARDIO_TYPES
        return runCatching {
            val arr = JSONArray(raw)
            buildSet {
                for (i in 0 until arr.length()) {
                    val value = arr.optString(i)
                    if (value.isNotBlank()) add(value)
                }
            }
        }.getOrDefault(DEFAULT_CARDIO_TYPES)
    }

    private fun computeSleepDurationMinutes(record: SleepSessionRecord): Int {
        if (record.stages.isNotEmpty()) {
            var sleepMillis = 0L
            for (stage in record.stages) {
                val isSleeping = stage.stage == SleepSessionRecord.STAGE_TYPE_SLEEPING ||
                    stage.stage == SleepSessionRecord.STAGE_TYPE_LIGHT ||
                    stage.stage == SleepSessionRecord.STAGE_TYPE_DEEP ||
                    stage.stage == SleepSessionRecord.STAGE_TYPE_REM
                if (isSleeping) {
                    val diff = ChronoUnit.MILLIS.between(stage.startTime, stage.endTime)
                    if (diff > 0) sleepMillis += diff
                }
            }
            if (sleepMillis > 0L) {
                return (sleepMillis / 60_000.0).roundToInt()
            }
        }
        return ChronoUnit.MINUTES.between(record.startTime, record.endTime).toInt().coerceAtLeast(0)
    }

    fun openMiFitnessApp(): Boolean {
        val intent: Intent = context.packageManager
            .getLaunchIntentForPackage(MI_FITNESS_PACKAGE_NAME)
            ?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            ?: return false
        context.startActivity(intent)
        return true
    }

    companion object {
        const val PROVIDER_PACKAGE_NAME = "com.google.android.apps.healthdata"
        const val MI_FITNESS_PACKAGE_NAME = "com.xiaomi.wearable"

        val PERMISSION_READ_STEPS: String = HealthPermission.getReadPermission(StepsRecord::class)
        val PERMISSION_READ_SLEEP: String = HealthPermission.getReadPermission(SleepSessionRecord::class)
        val PERMISSION_READ_EXERCISE: String = HealthPermission.getReadPermission(ExerciseSessionRecord::class)
        val PERMISSION_READ_RHR: String = HealthPermission.getReadPermission(RestingHeartRateRecord::class)
        val PERMISSION_READ_HRV: String =
            HealthPermission.getReadPermission(HeartRateVariabilityRmssdRecord::class)

        val CORE_PERMISSIONS: Set<String> = setOf(
            PERMISSION_READ_STEPS,
            PERMISSION_READ_SLEEP,
            PERMISSION_READ_EXERCISE
        )

        val OPTIONAL_PERMISSIONS: Set<String> = setOf(
            PERMISSION_READ_RHR,
            PERMISSION_READ_HRV
        )

        val ALL_PERMISSIONS: Set<String> = CORE_PERMISSIONS + OPTIONAL_PERMISSIONS

        val DEFAULT_CARDIO_TYPES: Set<String> = setOf(
            "BIKING",
            "BIKING_STATIONARY",
            "ELLIPTICAL",
            "RUNNING",
            "RUNNING_TREADMILL",
            "WALKING",
            "ROWING_MACHINE",
            "STAIR_CLIMBING",
            "STAIR_CLIMBING_MACHINE"
        )

        fun mapExerciseTypeCode(type: Int): String = when (type) {
            ExerciseSessionRecord.EXERCISE_TYPE_BIKING -> "BIKING"
            ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY -> "BIKING_STATIONARY"
            ExerciseSessionRecord.EXERCISE_TYPE_ELLIPTICAL -> "ELLIPTICAL"
            ExerciseSessionRecord.EXERCISE_TYPE_RUNNING -> "RUNNING"
            ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL -> "RUNNING_TREADMILL"
            ExerciseSessionRecord.EXERCISE_TYPE_WALKING -> "WALKING"
            ExerciseSessionRecord.EXERCISE_TYPE_ROWING_MACHINE -> "ROWING_MACHINE"
            ExerciseSessionRecord.EXERCISE_TYPE_STAIR_CLIMBING -> "STAIR_CLIMBING"
            ExerciseSessionRecord.EXERCISE_TYPE_STAIR_CLIMBING_MACHINE -> "STAIR_CLIMBING_MACHINE"
            ExerciseSessionRecord.EXERCISE_TYPE_HIKING -> "HIKING"
            ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL -> "SWIMMING_POOL"
            ExerciseSessionRecord.EXERCISE_TYPE_HIGH_INTENSITY_INTERVAL_TRAINING -> "HIIT"
            ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING -> "STRENGTH_TRAINING"
            ExerciseSessionRecord.EXERCISE_TYPE_WEIGHTLIFTING -> "WEIGHTLIFTING"
            else -> "OTHER_WORKOUT"
        }

        fun mapExerciseTypeLabelDe(code: String): String = when (code) {
            "BIKING" -> "Radfahren (Outdoor)"
            "BIKING_STATIONARY" -> "Ergometer / Heimtrainer"
            "ELLIPTICAL" -> "Crosstrainer"
            "RUNNING" -> "Laufen (Outdoor)"
            "RUNNING_TREADMILL" -> "Laufband"
            "WALKING" -> "Gehen / Power-Walk"
            "ROWING_MACHINE" -> "Rudergerät"
            "STAIR_CLIMBING" -> "Treppensteigen"
            "STAIR_CLIMBING_MACHINE" -> "Stairmaster / Stepper"
            "HIKING" -> "Wandern"
            "SWIMMING_POOL" -> "Schwimmen"
            "HIIT" -> "HIIT / Intervall"
            "STRENGTH_TRAINING" -> "Krafttraining (Band)"
            "WEIGHTLIFTING" -> "Gewichtheben (Band)"
            else -> "Training"
        }
    }
}
