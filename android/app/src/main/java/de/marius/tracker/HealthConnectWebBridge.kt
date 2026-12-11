package de.marius.tracker

import android.content.Context
import android.content.Intent
import android.webkit.JavascriptInterface
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateVariabilityRmssdRecord
import androidx.health.connect.client.records.NutritionRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.Period
import java.time.ZoneId
import java.time.temporal.ChronoUnit
import kotlin.reflect.KClass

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
        val PERM_NUTRITION = HealthPermission.getReadPermission(NutritionRecord::class)
        val PERM_RHR = HealthPermission.getReadPermission(RestingHeartRateRecord::class)
        val PERM_HRV = HealthPermission.getReadPermission(HeartRateVariabilityRmssdRecord::class)

        val ALL_PERMISSIONS: Set<String> = setOf(
            PERM_STEPS,
            PERM_SLEEP,
            PERM_EXERCISE,
            PERM_NUTRITION,
            PERM_RHR,
            PERM_HRV,
        )

        private val PERMISSION_TO_KEY: Map<String, String> = mapOf(
            PERM_STEPS to "READ_STEPS",
            PERM_SLEEP to "READ_SLEEP",
            PERM_EXERCISE to "READ_EXERCISE",
            PERM_NUTRITION to "READ_NUTRITION",
            PERM_RHR to "READ_RESTING_HEART_RATE",
            PERM_HRV to "READ_HEART_RATE_VARIABILITY",
        )

        private const val MAX_PAGES = 50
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
    fun openAppPackage(packageName: String): Boolean {
        if (packageName.isBlank()) return false
        val candidates = if (packageName == "de.fddb.extender") {
            listOf("de.fddb.extender", "info.fddb.fddbmobile")
        } else {
            listOf(packageName)
        }
        return runCatching {
            for (pkg in candidates) {
                val intent = context.packageManager.getLaunchIntentForPackage(pkg)
                if (intent != null) {
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    context.startActivity(intent)
                    return@runCatching true
                }
            }
            false
        }.getOrDefault(false)
    }

    @JavascriptInterface
    fun openMiFitness(): Boolean {
        return openAppPackage("com.xiaomi.wearable")
    }

    @JavascriptInterface
    fun openHealthConnectSettings(): Boolean {
        return runCatching {
            val intent = Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            true
        }.getOrDefault(false)
    }

    /**
     * Liest alle Seiten eines Health-Connect-Record-Typs (newest-first + Pagination),
     * damit Daten niemals bei der 1.000-Record-Seitengrenze abgeschnitten werden.
     */
    private suspend fun <T : Record> readAllRecords(
        client: HealthConnectClient,
        recordType: KClass<T>,
        range: TimeRangeFilter,
    ): List<T> {
        val all = mutableListOf<T>()
        var pageToken: String? = null
        var pages = 0
        do {
            val response = client.readRecords(
                ReadRecordsRequest(
                    recordType = recordType,
                    timeRangeFilter = range,
                    ascendingOrder = false,
                    pageSize = 1000,
                    pageToken = pageToken,
                )
            )
            all.addAll(response.records)
            pageToken = response.pageToken
            pages += 1
        } while (!pageToken.isNullOrEmpty() && pages < MAX_PAGES)
        return all
    }

    /**
     * Liest die letzten 30 Tage aus Health Connect (nur erteilte Leserechte) und liefert das
     * JSON-Format, das `healthConnectRepository.ts` direkt verarbeitet und in SQLite speichert.
     *
     * Für Schritte wird primär `aggregateGroupByPeriod(Period.ofDays(1))` verwendet:
     * - Offizielle Health-Connect-Deduplizierung (Band + Handy werden nie doppelt gezählt)
     * - 1 sauberer Tageswert pro Tag (keine Abschneidung bei > 1.000 Einzel-Chunks!)
     * - Fallback auf paginiertes `readRecords(StepsRecord::class)`, falls leer/Fehler.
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
                val zone = ZoneId.systemDefault()
                val now = Instant.now()
                val start = now.minus(30, ChronoUnit.DAYS)
                val range = TimeRangeFilter.between(start, now)

                val stepsArray = JSONArray()
                if (granted.contains(PERM_STEPS)) {
                    var aggregatedAdded = 0
                    runCatching {
                        val today = LocalDate.now(zone)
                        val startLocal = today.minusDays(29).atStartOfDay()
                        val endLocal = LocalDateTime.now(zone).let { current ->
                            if (current.isAfter(startLocal)) current else startLocal.plusMinutes(1)
                        }
                        val buckets = client.aggregateGroupByPeriod(
                            AggregateGroupByPeriodRequest(
                                metrics = setOf(StepsRecord.COUNT_TOTAL),
                                timeRangeFilter = TimeRangeFilter.between(startLocal, endLocal),
                                timeRangeSlicer = Period.ofDays(1),
                            )
                        )
                        for (bucket in buckets) {
                            val totalSteps = bucket.result[StepsRecord.COUNT_TOTAL] ?: 0L
                            if (totalSteps > 0L) {
                                stepsArray.put(
                                    JSONObject().apply {
                                        put("startTimeIso", bucket.startTime.atZone(zone).toInstant().toString())
                                        put("endTimeIso", bucket.endTime.atZone(zone).toInstant().toString())
                                        put("count", totalSteps)
                                    }
                                )
                                aggregatedAdded += 1
                            }
                        }
                    }

                    // Fallback auf vollständig paginierte Roh-Records, falls Aggregate leer bleibt
                    if (aggregatedAdded == 0) {
                        runCatching {
                            val records = readAllRecords(client, StepsRecord::class, range)
                            for (r in records) {
                                if (r.count > 0L) {
                                    stepsArray.put(
                                        JSONObject().apply {
                                            put("startTimeIso", r.startTime.toString())
                                            put("endTimeIso", r.endTime.toString())
                                            put("count", r.count)
                                        }
                                    )
                                }
                            }
                        }
                    }
                }

                val sleepArray = JSONArray()
                if (granted.contains(PERM_SLEEP)) {
                    runCatching {
                        val records = readAllRecords(client, SleepSessionRecord::class, range)
                        for (r in records) {
                            sleepArray.put(
                                JSONObject().apply {
                                    put("id", r.metadata.id)
                                    put("startTimeIso", r.startTime.toString())
                                    put("endTimeIso", r.endTime.toString())
                                }
                            )
                        }
                    }
                }

                val exerciseArray = JSONArray()
                if (granted.contains(PERM_EXERCISE)) {
                    runCatching {
                        val records = readAllRecords(client, ExerciseSessionRecord::class, range)
                        for (r in records) {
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
                }

                val rhrArray = JSONArray()
                if (granted.contains(PERM_RHR)) {
                    runCatching {
                        val records = readAllRecords(client, RestingHeartRateRecord::class, range)
                        for (r in records) {
                            rhrArray.put(
                                JSONObject().apply {
                                    put("timeIso", r.time.toString())
                                    put("beatsPerMinute", r.beatsPerMinute)
                                }
                            )
                        }
                    }
                }

                val hrvArray = JSONArray()
                if (granted.contains(PERM_HRV)) {
                    runCatching {
                        val records = readAllRecords(
                            client,
                            HeartRateVariabilityRmssdRecord::class,
                            range,
                        )
                        for (r in records) {
                            hrvArray.put(
                                JSONObject().apply {
                                    put("timeIso", r.time.toString())
                                    put("heartRateVariabilityMillis", r.heartRateVariabilityMillis)
                                }
                            )
                        }
                    }
                }

                val nutritionArray = JSONArray()
                if (granted.contains(PERM_NUTRITION)) {
                    val today = LocalDate.now(zone)
                    val startLocal = today.minusDays(29).atStartOfDay()
                    // Kompletter heutiger Tag bis 23:59:59 (inkl. vorausgeplanter / Ganztages-Einträge aus FDDB)
                    val endOfTodayLocal = today.plusDays(1).atStartOfDay()
                    val nutritionRange = TimeRangeFilter.between(
                        startLocal.atZone(zone).toInstant(),
                        endOfTodayLocal.atZone(zone).toInstant(),
                    )
                    var nutritionBucketsAdded = 0
                    runCatching {
                        val buckets = client.aggregateGroupByPeriod(
                            AggregateGroupByPeriodRequest(
                                metrics = setOf(
                                    NutritionRecord.ENERGY_TOTAL,
                                    NutritionRecord.PROTEIN_TOTAL,
                                    NutritionRecord.TOTAL_CARBOHYDRATE_TOTAL,
                                    NutritionRecord.TOTAL_FAT_TOTAL,
                                ),
                                timeRangeFilter = TimeRangeFilter.between(startLocal, endOfTodayLocal),
                                timeRangeSlicer = Period.ofDays(1),
                            )
                        )
                        for (bucket in buckets) {
                            val kcal = bucket.result[NutritionRecord.ENERGY_TOTAL]?.inKilocalories
                            val protein = bucket.result[NutritionRecord.PROTEIN_TOTAL]?.inGrams
                            val carbs = bucket.result[NutritionRecord.TOTAL_CARBOHYDRATE_TOTAL]?.inGrams
                            val fat = bucket.result[NutritionRecord.TOTAL_FAT_TOTAL]?.inGrams
                            if (kcal != null || protein != null || carbs != null || fat != null) {
                                nutritionArray.put(
                                    JSONObject().apply {
                                        put("startTimeIso", bucket.startTime.atZone(zone).toInstant().toString())
                                        put("endTimeIso", bucket.endTime.atZone(zone).toInstant().toString())
                                        if (kcal != null) put("energyKcal", kcal)
                                        if (protein != null) put("proteinG", protein)
                                        if (carbs != null) put("carbsG", carbs)
                                        if (fat != null) put("fatG", fat)
                                    }
                                )
                                nutritionBucketsAdded += 1
                            }
                        }
                    }

                    if (nutritionBucketsAdded == 0) {
                        runCatching {
                            val records = readAllRecords(client, NutritionRecord::class, nutritionRange)
                            for (r in records) {
                                val kcal = r.energy?.inKilocalories
                                val protein = r.protein?.inGrams
                                val carbs = r.totalCarbohydrate?.inGrams
                                val fat = r.totalFat?.inGrams
                                if (kcal != null || protein != null || carbs != null || fat != null) {
                                    nutritionArray.put(
                                        JSONObject().apply {
                                            put("startTimeIso", r.startTime.toString())
                                            put("endTimeIso", r.endTime.toString())
                                            if (kcal != null) put("energyKcal", kcal)
                                            if (protein != null) put("proteinG", protein)
                                            if (carbs != null) put("carbsG", carbs)
                                            if (fat != null) put("fatG", fat)
                                        }
                                    )
                                }
                            }
                        }
                    }
                }

                JSONObject().apply {
                    put("syncedAtIso", now.toString())
                    put("timeZone", zone.id)
                    put("steps", stepsArray)
                    put("sleepSessions", sleepArray)
                    put("exerciseSessions", exerciseArray)
                    put("nutritionRecords", nutritionArray)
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
