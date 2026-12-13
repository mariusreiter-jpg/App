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
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.records.metadata.DataOrigin
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import org.json.JSONArray
import org.json.JSONObject
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.Period
import java.time.ZoneId
import java.time.format.DateTimeFormatter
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
        val PERM_WEIGHT = HealthPermission.getReadPermission(WeightRecord::class)
        val PERM_RHR = HealthPermission.getReadPermission(RestingHeartRateRecord::class)
        val PERM_HRV = HealthPermission.getReadPermission(HeartRateVariabilityRmssdRecord::class)

        val ALL_PERMISSIONS: Set<String> = setOf(
            PERM_STEPS,
            PERM_SLEEP,
            PERM_EXERCISE,
            PERM_NUTRITION,
            PERM_WEIGHT,
            PERM_RHR,
            PERM_HRV,
        )

        private val PERMISSION_TO_KEY: Map<String, String> = mapOf(
            PERM_STEPS to "READ_STEPS",
            PERM_SLEEP to "READ_SLEEP",
            PERM_EXERCISE to "READ_EXERCISE",
            PERM_NUTRITION to "READ_NUTRITION",
            PERM_WEIGHT to "READ_WEIGHT",
            PERM_RHR to "READ_RESTING_HEART_RATE",
            PERM_HRV to "READ_HEART_RATE_VARIABILITY",
        )

        private const val MAX_PAGES = 50
        private val HH_MM_FORMATTER: DateTimeFormatter = DateTimeFormatter.ofPattern("HH:mm")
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
        val candidates = when (packageName) {
            "com.fddb", "de.fddb.extender", "info.fddb.fddbmobile" ->
                listOf("com.fddb", "de.fddb.extender", "info.fddb.fddbmobile")
            "com.xiaomi.wearable", "com.mi.health" ->
                listOf("com.xiaomi.wearable", "com.mi.health")
            else -> listOf(packageName)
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
     * optional gefiltert auf bestimmte Quell-Apps (`dataOriginFilter`).
     */
    private suspend fun <T : Record> readAllRecords(
        client: HealthConnectClient,
        recordType: KClass<T>,
        range: TimeRangeFilter,
        dataOriginFilter: Set<DataOrigin> = emptySet(),
    ): List<T> {
        val all = mutableListOf<T>()
        var pageToken: String? = null
        var pages = 0
        do {
            val response = client.readRecords(
                ReadRecordsRequest(
                    recordType = recordType,
                    timeRangeFilter = range,
                    dataOriginFilter = dataOriginFilter,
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

    private fun parseOriginFilter(rawSpec: String?): Set<DataOrigin> {
        if (rawSpec.isNullOrBlank()) return emptySet()
        return rawSpec
            .split(",")
            .map { it.trim() }
            .filter { it.isNotEmpty() }
            .map { DataOrigin(it) }
            .toSet()
    }

    private fun resolveAppLabel(packageName: String): String {
        val known = when (packageName) {
            "com.xiaomi.wearable", "com.mi.health" -> "Mi Fitness"
            "com.google.android.apps.fitness" -> "Google Fit"
            "com.garmin.android.apps.connectmobile" -> "Garmin Connect"
            "com.sec.android.app.shealth" -> "Samsung Health"
            "fi.polar.polarflow" -> "Polar Flow"
            "com.fitbit.FitbitMobile" -> "Fitbit"
            "nl.appyhapps.healthsync" -> "Health Sync"
            "com.withings.wiscale2" -> "Withings"
            "com.health.openscale" -> "openScale"
            "com.qingniu.renpho" -> "Renpho"
            "com.beurer.healthmanagerpro" -> "Beurer"
            "com.fddb", "de.fddb.extender", "info.fddb.fddbmobile" -> "FDDB"
            else -> null
        }
        if (known != null) return known
        return runCatching {
            val pm = context.packageManager
            val appInfo = pm.getApplicationInfo(packageName, 0)
            pm.getApplicationLabel(appInfo).toString().ifBlank { packageName }
        }.getOrDefault(packageName)
    }

    /**
     * Liefert alle Quell-Apps zurück, die in den letzten 30 Tagen tatsächlich
     * Schritte oder Schlaf in Health Connect geschrieben haben.
     */
    @JavascriptInterface
    fun getDetectedSourcesJson(): String {
        if (HealthConnectClient.getSdkStatus(context) != HealthConnectClient.SDK_AVAILABLE) {
            return """{"stepsSources":[],"sleepSources":[]}"""
        }
        return runBlocking(Dispatchers.IO) {
            runCatching {
                val client = HealthConnectClient.getOrCreate(context)
                val granted = client.permissionController.getGrantedPermissions()
                val now = Instant.now()
                val range = TimeRangeFilter.between(now.minus(30, ChronoUnit.DAYS), now)

                val stepsPkgs = linkedSetOf<String>()
                if (granted.contains(PERM_STEPS)) {
                    runCatching {
                        val records = readAllRecords(client, StepsRecord::class, range)
                        for (r in records) {
                            val pkg = r.metadata.dataOrigin.packageName
                            if (pkg.isNotBlank()) stepsPkgs.add(pkg)
                        }
                    }
                }

                val sleepPkgs = linkedSetOf<String>()
                if (granted.contains(PERM_SLEEP)) {
                    runCatching {
                        val records = readAllRecords(client, SleepSessionRecord::class, range)
                        for (r in records) {
                            val pkg = r.metadata.dataOrigin.packageName
                            if (pkg.isNotBlank()) sleepPkgs.add(pkg)
                        }
                    }
                }

                val stepsArr = JSONArray()
                for (pkg in stepsPkgs) {
                    stepsArr.put(
                        JSONObject().apply {
                            put("packageName", pkg)
                            put("label", resolveAppLabel(pkg))
                        }
                    )
                }

                val sleepArr = JSONArray()
                for (pkg in sleepPkgs) {
                    sleepArr.put(
                        JSONObject().apply {
                            put("packageName", pkg)
                            put("label", resolveAppLabel(pkg))
                        }
                    )
                }

                JSONObject().apply {
                    put("stepsSources", stepsArr)
                    put("sleepSources", sleepArr)
                }.toString()
            }.getOrDefault("""{"stepsSources":[],"sleepSources":[]}""")
        }
    }

    /**
     * Liefert für die letzten [daysBack] lokalen Tage eine transparente Aufschlüsselung
     * pro Quell-App aus Health Connect:
     * - `allAppsSteps`: offizieller Health-Connect-Tageswert über alle Apps (exakte lokale Tagesgrenzen)
     * - pro App: `aggregatedSteps` (HC AggregateRequest für genau diese App), `rawStepsSum` (Summe der Roh-Records),
     *   `rawRecordCount`, `firstStepTime`, `lastStepTime`, `zoneOffsets`, sowie Schlafminuten & Schlaf-Blöcke.
     */
    @JavascriptInterface
    fun inspectRawDaySummaryJson(daysBack: Int): String {
        if (HealthConnectClient.getSdkStatus(context) != HealthConnectClient.SDK_AVAILABLE) {
            return "[]"
        }
        val safeDays = daysBack.coerceIn(1, 30)
        return runBlocking(Dispatchers.IO) {
            runCatching {
                val client = HealthConnectClient.getOrCreate(context)
                val granted = client.permissionController.getGrantedPermissions()
                val zone = ZoneId.systemDefault()
                val now = Instant.now()
                val today = LocalDate.now(zone)
                val firstDay = today.minusDays((safeDays - 1).toLong())
                val stepsWindowStart = firstDay.atStartOfDay(zone).toInstant()
                val sleepWindowStart = firstDay.minusDays(1).atStartOfDay(zone).toInstant()

                val allStepsRecords = if (granted.contains(PERM_STEPS)) {
                    runCatching {
                        readAllRecords(
                            client,
                            StepsRecord::class,
                            TimeRangeFilter.between(stepsWindowStart, now),
                        )
                    }.getOrDefault(emptyList())
                } else {
                    emptyList()
                }

                val allSleepRecords = if (granted.contains(PERM_SLEEP)) {
                    runCatching {
                        readAllRecords(
                            client,
                            SleepSessionRecord::class,
                            TimeRangeFilter.between(sleepWindowStart, now),
                        )
                    }.getOrDefault(emptyList())
                } else {
                    emptyList()
                }

                val daysJson = JSONArray()
                for (offset in 0 until safeDays) {
                    val day = today.minusDays(offset.toLong())
                    val dayStart = day.atStartOfDay(zone).toInstant()
                    val nextDayStart = day.plusDays(1).atStartOfDay(zone).toInstant()
                    val dayEnd = if (nextDayStart.isAfter(now)) now else nextDayStart
                    if (!dayEnd.isAfter(dayStart)) continue

                    val dayStepsByPkg = linkedMapOf<String, MutableList<StepsRecord>>()
                    val overlappingStepPkgs = linkedSetOf<String>()
                    for (r in allStepsRecords) {
                        val pkg = r.metadata.dataOrigin.packageName.ifBlank { "unknown" }
                        if (r.endTime.isAfter(dayStart) && r.startTime.isBefore(dayEnd)) {
                            overlappingStepPkgs.add(pkg)
                        }
                        if (r.startTime.atZone(zone).toLocalDate() == day) {
                            dayStepsByPkg.getOrPut(pkg) { mutableListOf() }.add(r)
                        }
                    }

                    val daySleepByPkg = linkedMapOf<String, MutableList<SleepSessionRecord>>()
                    for (r in allSleepRecords) {
                        if (r.endTime.atZone(zone).toLocalDate() == day) {
                            val pkg = r.metadata.dataOrigin.packageName.ifBlank { "unknown" }
                            daySleepByPkg.getOrPut(pkg) { mutableListOf() }.add(r)
                        }
                    }

                    val allPkgsForDay = linkedSetOf<String>().apply {
                        addAll(overlappingStepPkgs)
                        addAll(dayStepsByPkg.keys)
                        addAll(daySleepByPkg.keys)
                    }

                    val dayRange = TimeRangeFilter.between(dayStart, dayEnd)
                    val allAppsSteps = if (granted.contains(PERM_STEPS) && overlappingStepPkgs.isNotEmpty()) {
                        runCatching {
                            client.aggregate(
                                AggregateRequest(
                                    metrics = setOf(StepsRecord.COUNT_TOTAL),
                                    timeRangeFilter = dayRange,
                                )
                            )[StepsRecord.COUNT_TOTAL] ?: 0L
                        }.getOrDefault(0L)
                    } else {
                        0L
                    }

                    val appsArr = JSONArray()
                    for (pkg in allPkgsForDay) {
                        val stepRecords = dayStepsByPkg[pkg].orEmpty()
                        val rawStepsSum = stepRecords.sumOf { it.count }
                        val firstTime = stepRecords.minByOrNull { it.startTime }
                            ?.startTime?.atZone(zone)?.format(HH_MM_FORMATTER)
                        val lastTime = stepRecords.maxByOrNull { it.endTime }
                            ?.endTime?.atZone(zone)?.format(HH_MM_FORMATTER)

                        val offsetsSet = linkedSetOf<String>()
                        for (r in stepRecords) {
                            val off = r.startZoneOffset?.toString()
                            if (!off.isNullOrBlank()) offsetsSet.add(off)
                        }
                        val offsetsArr = JSONArray()
                        for (off in offsetsSet) {
                            offsetsArr.put(off)
                        }

                        val aggregatedSteps = if (granted.contains(PERM_STEPS) && overlappingStepPkgs.contains(pkg)) {
                            runCatching {
                                client.aggregate(
                                    AggregateRequest(
                                        metrics = setOf(StepsRecord.COUNT_TOTAL),
                                        timeRangeFilter = dayRange,
                                        dataOriginFilter = setOf(DataOrigin(pkg)),
                                    )
                                )[StepsRecord.COUNT_TOTAL] ?: 0L
                            }.getOrDefault(0L)
                        } else {
                            0L
                        }

                        val sleepRecords = daySleepByPkg[pkg].orEmpty()
                        val sleepMinutes = sleepRecords.sumOf { r ->
                            Duration.between(r.startTime, r.endTime).toMinutes().coerceAtLeast(0L)
                        }

                        appsArr.put(
                            JSONObject().apply {
                                put("packageName", pkg)
                                put("label", resolveAppLabel(pkg))
                                put("aggregatedSteps", aggregatedSteps)
                                put("rawStepsSum", rawStepsSum)
                                put("rawRecordCount", stepRecords.size)
                                if (firstTime != null) put("firstStepTime", firstTime)
                                if (lastTime != null) put("lastStepTime", lastTime)
                                put("zoneOffsets", offsetsArr)
                                put("sleepMinutes", sleepMinutes)
                                put("sleepRecordCount", sleepRecords.size)
                            }
                        )
                    }

                    daysJson.put(
                        JSONObject().apply {
                            put("dateIso", day.toString())
                            put("allAppsSteps", allAppsSteps)
                            put("apps", appsArr)
                        }
                    )
                }

                daysJson.toString()
            }.getOrDefault("[]")
        }
    }

    /**
     * Abwärtskompatibler Aufruf ohne Quellen-Filter.
     */
    @JavascriptInterface
    fun syncNowJson(): String {
        return syncNowWithOptionsJson("{}")
    }

    /**
     * Liest die letzten 30 Tage aus Health Connect (nur erteilte Leserechte) und respektiert
     * optionale getrennte Quellen-Filter (`stepsSourcePackage`, `sleepSourcePackage`),
     * damit z. B. Google Fit & Mi Fitness niemals zusammenaddiert werden.
     */
    @JavascriptInterface
    fun syncNowWithOptionsJson(optionsJson: String): String {
        if (HealthConnectClient.getSdkStatus(context) != HealthConnectClient.SDK_AVAILABLE) {
            return ""
        }

        val options = runCatching { JSONObject(optionsJson) }.getOrElse { JSONObject() }
        val stepsOriginFilter = parseOriginFilter(options.optString("stepsSourcePackage", ""))
        val sleepOriginFilter = parseOriginFilter(options.optString("sleepSourcePackage", ""))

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
                    val today = LocalDate.now(zone)
                    // Exakte lokale Tagesgrenzen per Instant-AggregateRequest statt LocalDateTime-Perioden-Slicing:
                    // Verhindert, dass Records mit UTC- oder abweichendem ZoneOffset (z. B. Garmin Connect / Health Sync)
                    // an der Tagesgrenze abgeschnitten oder in den Nachbartag verschoben werden.
                    for (daysAgo in 29L downTo 0L) {
                        val day = today.minusDays(daysAgo)
                        val dayStart = day.atStartOfDay(zone).toInstant()
                        val nextDayStart = day.plusDays(1).atStartOfDay(zone).toInstant()
                        val dayEnd = if (nextDayStart.isAfter(now)) now else nextDayStart
                        if (!dayEnd.isAfter(dayStart)) continue

                        runCatching {
                            val aggResult = client.aggregate(
                                AggregateRequest(
                                    metrics = setOf(StepsRecord.COUNT_TOTAL),
                                    timeRangeFilter = TimeRangeFilter.between(dayStart, dayEnd),
                                    dataOriginFilter = stepsOriginFilter,
                                )
                            )
                            val totalSteps = aggResult[StepsRecord.COUNT_TOTAL] ?: 0L
                            if (totalSteps > 0L) {
                                stepsArray.put(
                                    JSONObject().apply {
                                        put("startTimeIso", dayStart.toString())
                                        put("endTimeIso", dayEnd.toString())
                                        put("count", totalSteps)
                                    }
                                )
                                aggregatedAdded += 1
                            }
                        }
                    }

                    // Fallback auf vollständig paginierte Roh-Records (mit demselben Quellen-Filter)
                    if (aggregatedAdded == 0) {
                        runCatching {
                            val records = readAllRecords(
                                client,
                                StepsRecord::class,
                                range,
                                stepsOriginFilter,
                            )
                            for (r in records) {
                                if (r.count > 0L) {
                                    stepsArray.put(
                                        JSONObject().apply {
                                            put("startTimeIso", r.startTime.toString())
                                            put("endTimeIso", r.endTime.toString())
                                            put("count", r.count)
                                            put("sourceApp", r.metadata.dataOrigin.packageName)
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
                        val records = readAllRecords(
                            client,
                            SleepSessionRecord::class,
                            range,
                            sleepOriginFilter,
                        )
                        for (r in records) {
                            val stagesArr = JSONArray()
                            for (st in r.stages) {
                                stagesArr.put(
                                    JSONObject().apply {
                                        put("startTimeIso", st.startTime.toString())
                                        put("endTimeIso", st.endTime.toString())
                                        put("stage", mapSleepStage(st.stage))
                                    }
                                )
                            }
                            sleepArray.put(
                                JSONObject().apply {
                                    put("id", r.metadata.id)
                                    put("startTimeIso", r.startTime.toString())
                                    put("endTimeIso", r.endTime.toString())
                                    put("sourceApp", r.metadata.dataOrigin.packageName)
                                    if (stagesArr.length() > 0) {
                                        put("stages", stagesArr)
                                    }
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

                val weightArray = JSONArray()
                if (granted.contains(PERM_WEIGHT)) {
                    runCatching {
                        val records = readAllRecords(client, WeightRecord::class, range)
                        for (r in records) {
                            val kg = r.weight.inKilograms
                            if (kg > 0.0) {
                                weightArray.put(
                                    JSONObject().apply {
                                        put("timeIso", r.time.toString())
                                        put("weightKg", kg)
                                        put("sourceApp", r.metadata.dataOrigin.packageName)
                                    }
                                )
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
                    put("weightRecords", weightArray)
                    put("restingHeartRates", rhrArray)
                    put("hrvRecords", hrvArray)
                }.toString()
            }.getOrDefault("")
        }
    }

    private fun mapSleepStage(stage: Int): String {
        return when (stage) {
            SleepSessionRecord.STAGE_TYPE_AWAKE,
            SleepSessionRecord.STAGE_TYPE_AWAKE_IN_BED -> "awake"
            SleepSessionRecord.STAGE_TYPE_OUT_OF_BED -> "out_of_bed"
            SleepSessionRecord.STAGE_TYPE_SLEEPING -> "sleeping"
            SleepSessionRecord.STAGE_TYPE_LIGHT -> "light"
            SleepSessionRecord.STAGE_TYPE_DEEP -> "deep"
            SleepSessionRecord.STAGE_TYPE_REM -> "rem"
            else -> "unknown"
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
