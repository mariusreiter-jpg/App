package de.marius.tracker

import android.content.Context
import android.webkit.JavascriptInterface
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateVariabilityRmssdRecord
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.ZoneId
import java.time.temporal.ChronoUnit

/**
 * Javascript-Brücke (`window.AndroidHealthConnect`) direkt zu
 * `androidx.health.connect:connect-client:1.1.0` (nur Leserechte, 100 % lokal).
 */
class HealthConnectWebBridge(
    private val context: Context,
    private val onRequestPermissions: (Set<String>) -> Unit,
) {
    companion object {
        val PERM_STEPS = HealthPermission.getReadPermission(StepsRecord::class)
        val PERM_SLEEP = HealthPermission.getReadPermission(SleepSessionRecord::class)
        val PERM_EXERCISE = HealthPermission.getReadPermission(ExerciseSessionRecord::class)
        val PERM_RHR = HealthPermission.getReadPermission(RestingHeartRateRecord::class)
        val PERM_HRV = HealthPermission.getReadPermission(HeartRateVariabilityRmssdRecord::class)

        val ALL_PERMISSIONS: Set<String> = setOf(
            PERM_STEPS,
            PERM_SLEEP,
            PERM_EXERCISE,
            PERM_RHR,
            PERM_HRV,
        )

        private val PERMISSION_TO_KEY: Map<String, String> = mapOf(
            PERM_STEPS to "READ_STEPS",
            PERM_SLEEP to "READ_SLEEP",
            PERM_EXERCISE to "READ_EXERCISE",
            PERM_RHR to "READ_RESTING_HEART_RATE",
            PERM_HRV to "READ_HEART_RATE_VARIABILITY",
        )
    }

    @JavascriptInterface
    fun getSdkStatus(): String {
        return when (HealthConnectClient.getSdkStatus(context)) {
            HealthConnectClient.SDK_AVAILABLE -> "available"
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "update_required"
            else -> "unavailable"
        }
    }

    @JavascriptInterface
    fun getGrantedPermissionsJson(): String {
        if (HealthConnectClient.getSdkStatus(context) != HealthConnectClient.SDK_AVAILABLE) {
            return "[]"
        }
        return runBlocking(Dispatchers.IO) {
            runCatching {
                val client = HealthConnectClient.getOrCreate(context)
                val granted = client.permissionController.getGrantedPermissions()
                val arr = JSONArray()
                for ((perm, key) in PERMISSION_TO_KEY) {
                    if (granted.contains(perm)) {
                        arr.put(key)
                    }
                }
                arr.toString()
            }.getOrDefault("[]")
        }
    }

    @JavascriptInterface
    fun requestPermissions() {
        onRequestPermissions(ALL_PERMISSIONS)
    }

    @JavascriptInterface
    fun openMiFitness(): Boolean {
        return runCatching {
            val intent = context.packageManager.getLaunchIntentForPackage("com.xiaomi.wearable")
                ?: return false
            intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
            true
        }.getOrDefault(false)
    }

    /**
     * Liest die letzten 30 Tage aus Health Connect (nur erteilte Leserechte) und liefert das
     * JSON-Format, das `healthConnectRepository.ts` direkt verarbeitet und in SQLite speichert.
     */
    @JavascriptInterface
    fun syncNowJson(): String {
        if (HealthConnectClient.getSdkStatus(context) != HealthConnectClient.SDK_AVAILABLE) {
            return ""
        }

        return runBlocking(Dispatchers.IO) {
            runCatching {
                val client = HealthConnectClient.getOrCreate(context)
                val granted = client.permissionController.getGrantedPermissions()
                val now = Instant.now()
                val start = now.minus(30, ChronoUnit.DAYS)
                val range = TimeRangeFilter.between(start, now)

                val stepsArray = JSONArray()
                if (granted.contains(PERM_STEPS)) {
                    val response = client.readRecords(
                        ReadRecordsRequest(StepsRecord::class, timeRangeFilter = range)
                    )
                    for (r in response.records) {
                        stepsArray.put(
                            JSONObject().apply {
                                put("startTimeIso", r.startTime.toString())
                                put("endTimeIso", r.endTime.toString())
                                put("count", r.count)
                            }
                        )
                    }
                }

                val sleepArray = JSONArray()
                if (granted.contains(PERM_SLEEP)) {
                    val response = client.readRecords(
                        ReadRecordsRequest(SleepSessionRecord::class, timeRangeFilter = range)
                    )
                    for (r in response.records) {
                        sleepArray.put(
                            JSONObject().apply {
                                put("id", r.metadata.id)
                                put("startTimeIso", r.startTime.toString())
                                put("endTimeIso", r.endTime.toString())
                            }
                        )
                    }
                }

                val exerciseArray = JSONArray()
                if (granted.contains(PERM_EXERCISE)) {
                    val response = client.readRecords(
                        ReadRecordsRequest(ExerciseSessionRecord::class, timeRangeFilter = range)
                    )
                    for (r in response.records) {
                        exerciseArray.put(
                            JSONObject().apply {
                                put("id", r.metadata.id)
                                put("exerciseType", mapExerciseType(r.exerciseType))
                                put("title", r.title ?: "")
                                put("startTimeIso", r.startTime.toString())
                                put("endTimeIso", r.endTime.toString())
                                put("sourceApp", r.metadata.dataOrigin.packageName)
                            }
                        )
                    }
                }

                val rhrArray = JSONArray()
                if (granted.contains(PERM_RHR)) {
                    val response = client.readRecords(
                        ReadRecordsRequest(RestingHeartRateRecord::class, timeRangeFilter = range)
                    )
                    for (r in response.records) {
                        rhrArray.put(
                            JSONObject().apply {
                                put("timeIso", r.time.toString())
                                put("beatsPerMinute", r.beatsPerMinute)
                            }
                        )
                    }
                }

                val hrvArray = JSONArray()
                if (granted.contains(PERM_HRV)) {
                    val response = client.readRecords(
                        ReadRecordsRequest(
                            HeartRateVariabilityRmssdRecord::class,
                            timeRangeFilter = range
                        )
                    )
                    for (r in response.records) {
                        hrvArray.put(
                            JSONObject().apply {
                                put("timeIso", r.time.toString())
                                put("heartRateVariabilityMillis", r.heartRateVariabilityMillis)
                            }
                        )
                    }
                }

                JSONObject().apply {
                    put("syncedAtIso", now.toString())
                    put("timeZone", ZoneId.systemDefault().id)
                    put("steps", stepsArray)
                    put("sleepSessions", sleepArray)
                    put("exerciseSessions", exerciseArray)
                    put("restingHeartRates", rhrArray)
                    put("hrvRecords", hrvArray)
                }.toString()
            }.getOrDefault("")
        }
    }

    private fun mapExerciseType(code: Int): String {
        return when (code) {
            ExerciseSessionRecord.EXERCISE_TYPE_BIKING -> "BIKING"
            ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY -> "BIKING_STATIONARY"
            ExerciseSessionRecord.EXERCISE_TYPE_ELLIPTICAL -> "ELLIPTICAL"
            ExerciseSessionRecord.EXERCISE_TYPE_RUNNING -> "RUNNING"
            ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL -> "RUNNING_TREADMILL"
            ExerciseSessionRecord.EXERCISE_TYPE_WALKING -> "WALKING"
            ExerciseSessionRecord.EXERCISE_TYPE_HIKING -> "HIKING"
            ExerciseSessionRecord.EXERCISE_TYPE_ROWING_MACHINE -> "ROWING_MACHINE"
            ExerciseSessionRecord.EXERCISE_TYPE_STAIR_CLIMBING -> "STAIR_CLIMBING"
            ExerciseSessionRecord.EXERCISE_TYPE_STAIR_CLIMBING_MACHINE -> "STAIR_CLIMBING_MACHINE"
            ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL -> "SWIMMING_POOL"
            ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_OPEN_WATER -> "SWIMMING_OPEN_WATER"
            ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING -> "STRENGTH_TRAINING"
            ExerciseSessionRecord.EXERCISE_TYPE_WEIGHTLIFTING -> "WEIGHTLIFTING"
            else -> "OTHER_WORKOUT"
        }
    }
}
