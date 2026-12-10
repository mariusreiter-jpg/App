package de.marius.tracker.data.repository

import de.marius.tracker.data.db.dao.DailyTrackerDao
import de.marius.tracker.data.db.entity.DailyLogEntity
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.LocalTime
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit

enum class DataSource(val wireValue: String) {
    MANUAL("manual"),
    HEALTH_CONNECT("health_connect"),
    XIAOMI_CSV("xiaomi_csv");

    companion object {
        fun fromWire(value: String?): DataSource? = entries.firstOrNull { it.wireValue == value }
    }
}

data class ProgramWeekRange(
    val weekNumber: Int,
    val startDate: LocalDate,
    val endDate: LocalDate,
    val dates: List<LocalDate>
)

/**
 * Bereich B: Daily Tracker Repository (SPEC 3.7, 3.9, 3.10).
 * - Automatische Wiegezeit beim erstmaligen Eintragen des Gewichts (änderbar).
 * - Quellen-Tracking pro Feld in field_sources_json; manuelle Werte werden NIE überschrieben.
 * - „Zurück auf automatisch“ stellt gecachten Auto-Wert wieder her oder entfernt die Sperre.
 * - Fr–Do-Wochenfenster ab Programmstart inkl. Mitternachts-Schlafenszeit-Mittelung.
 */
class DailyTrackerRepository(
    private val dailyTrackerDao: DailyTrackerDao
) {
    private val clockFormatter = DateTimeFormatter.ofPattern("HH:mm")

    suspend fun saveManualWeight(
        logDate: String,
        bodyweightKg: Double?,
        explicitWeighInTime: String? = null
    ): DailyLogEntity {
        val existing = dailyTrackerDao.getDailyLogByDate(logDate) ?: DailyLogEntity(logDate = logDate)
        val resolvedTime = when {
            explicitWeighInTime != null -> explicitWeighInTime
            bodyweightKg != null && existing.weighInTime.isNullOrBlank() ->
                LocalTime.now().format(clockFormatter)
            else -> existing.weighInTime
        }

        val sourcesJson = parseSourcesJson(existing.fieldSourcesJson)
        if (bodyweightKg != null) {
            sourcesJson.put("bodyweight_kg", DataSource.MANUAL.wireValue)
        } else {
            sourcesJson.remove("bodyweight_kg")
        }
        if (!resolvedTime.isNullOrBlank()) {
            sourcesJson.put("weigh_in_time", DataSource.MANUAL.wireValue)
        } else {
            sourcesJson.remove("weigh_in_time")
        }

        val updated = existing.copy(
            bodyweightKg = bodyweightKg,
            weighInTime = resolvedTime,
            fieldSourcesJson = serializeSourcesJson(sourcesJson)
        )
        dailyTrackerDao.upsertDailyLog(updated)
        return updated
    }

    /**
     * Definierte Service-Schicht Bereich C -> Bereich B (SPEC 3.9):
     * Manuelle Werte bleiben garantiert geschützt; Health Connect hat Vorrang vor Xiaomi-CSV.
     */
    suspend fun applyAutomaticValues(
        logDate: String,
        source: DataSource,
        steps: Int? = null,
        cardioMinutes: Int? = null,
        sleepDurationMinutes: Int? = null,
        bedtime: String? = null,
        waketime: String? = null,
        restingHrBpm: Int? = null,
        hrvMs: Double? = null,
        syncedAtIso: String? = null,
        hcExerciseSessions: JSONArray? = null
    ): DailyLogEntity {
        require(source != DataSource.MANUAL) { "Automatische Updates erlauben nur HC oder Xiaomi-CSV." }

        val existing = dailyTrackerDao.getDailyLogByDate(logDate) ?: DailyLogEntity(logDate = logDate)
        val json = parseSourcesJson(existing.fieldSourcesJson)
        val autoCache = json.optJSONObject("_auto") ?: JSONObject()

        fun <T> mergeField(
            key: String,
            currentVal: T?,
            incomingVal: T?
        ): T? {
            if (incomingVal == null) return currentVal
            val existingCache = autoCache.optJSONObject(key)
            if (existingCache == null ||
                existingCache.optString("source") == source.wireValue ||
                source == DataSource.HEALTH_CONNECT
            ) {
                autoCache.put(
                    key,
                    JSONObject()
                        .put("source", source.wireValue)
                        .put("value", incomingVal)
                        .put("updatedAt", syncedAtIso ?: "")
                )
            }
            val currentSource = DataSource.fromWire(json.optString(key, null))
            if (currentSource == DataSource.MANUAL) return currentVal
            if (currentSource == DataSource.HEALTH_CONNECT && source == DataSource.XIAOMI_CSV) {
                return currentVal
            }
            json.put(key, source.wireValue)
            return incomingVal
        }

        json.put("_auto", autoCache)
        if (hcExerciseSessions != null && hcExerciseSessions.length() > 0) {
            json.put("_hc_sessions", hcExerciseSessions)
        }

        val updated = existing.copy(
            steps = mergeField("steps", existing.steps, steps),
            cardioMinutes = mergeField("cardio_minutes", existing.cardioMinutes, cardioMinutes),
            sleepDurationMinutes = mergeField(
                "sleep_duration_minutes",
                existing.sleepDurationMinutes,
                sleepDurationMinutes
            ),
            bedtime = mergeField("bedtime", existing.bedtime, bedtime),
            waketime = mergeField("waketime", existing.waketime, waketime),
            restingHrBpm = mergeField("resting_hr_bpm", existing.restingHrBpm, restingHrBpm),
            hrvMs = mergeField("hrv_ms", existing.hrvMs, hrvMs),
            hcLastSyncedAt = if (source == DataSource.HEALTH_CONNECT) syncedAtIso else existing.hcLastSyncedAt,
            fieldSourcesJson = serializeSourcesJson(json)
        )
        dailyTrackerDao.upsertDailyLog(updated)
        return updated
    }

    /**
     * Berechnet cardio_minutes für gespeicherte Health-Connect-Sessions neu,
     * sobald der Nutzer die Cardio-Typ-Häkchen in den Einstellungen ändert.
     * Manuelle Cardio-Werte werden niemals überschrieben.
     */
    suspend fun recalculateCardioFromStoredSessions(enabledCardioTypes: Set<String>): Int {
        val allLogs = dailyTrackerDao.getAllDailyLogs()
        var updatedCount = 0
        for (log in allLogs) {
            val json = parseSourcesJson(log.fieldSourcesJson)
            val sessions = json.optJSONArray("_hc_sessions") ?: continue
            if (sessions.length() == 0) continue

            var sumMinutes = 0
            val updatedSessions = JSONArray()
            for (i in 0 until sessions.length()) {
                val obj = sessions.optJSONObject(i) ?: continue
                val typeCode = obj.optString("exerciseType")
                val counted = enabledCardioTypes.contains(typeCode)
                if (counted) {
                    sumMinutes += obj.optInt("durationMinutes", 0)
                }
                updatedSessions.put(JSONObject(obj.toString()).put("countedAsCardio", counted))
            }
            json.put("_hc_sessions", updatedSessions)

            val autoCache = json.optJSONObject("_auto") ?: JSONObject()
            val newCardio: Int? = if (sumMinutes > 0) sumMinutes else null
            if (newCardio != null) {
                autoCache.put(
                    "cardio_minutes",
                    JSONObject()
                        .put("source", DataSource.HEALTH_CONNECT.wireValue)
                        .put("value", newCardio)
                        .put("updatedAt", log.hcLastSyncedAt ?: "")
                )
            } else if (autoCache.optJSONObject("cardio_minutes")?.optString("source") == DataSource.HEALTH_CONNECT.wireValue) {
                autoCache.remove("cardio_minutes")
            }
            json.put("_auto", autoCache)

            val isManual = DataSource.fromWire(json.optString("cardio_minutes", null)) == DataSource.MANUAL
            if (!isManual) {
                if (newCardio != null) {
                    json.put("cardio_minutes", DataSource.HEALTH_CONNECT.wireValue)
                } else if (json.optString("cardio_minutes") == DataSource.HEALTH_CONNECT.wireValue) {
                    json.remove("cardio_minutes")
                }
                dailyTrackerDao.upsertDailyLog(
                    log.copy(
                        cardioMinutes = newCardio,
                        fieldSourcesJson = serializeSourcesJson(json)
                    )
                )
                updatedCount += 1
            } else {
                dailyTrackerDao.upsertDailyLog(
                    log.copy(fieldSourcesJson = serializeSourcesJson(json))
                )
            }
        }
        return updatedCount
    }

    suspend fun resetFieldToAutomatic(logDate: String, fieldKey: String): DailyLogEntity? {
        val existing = dailyTrackerDao.getDailyLogByDate(logDate) ?: return null
        val json = parseSourcesJson(existing.fieldSourcesJson)
        val cached = json.optJSONObject("_auto")?.optJSONObject(fieldKey)
        if (cached != null) {
            json.put(fieldKey, cached.optString("source"))
        } else {
            json.remove(fieldKey)
        }
        val serialized = serializeSourcesJson(json)
        val updated = when (fieldKey) {
            "steps" -> existing.copy(steps = cached?.optInt("value"), fieldSourcesJson = serialized)
            "cardio_minutes" -> existing.copy(cardioMinutes = cached?.optInt("value"), fieldSourcesJson = serialized)
            "sleep_duration_minutes" -> existing.copy(
                sleepDurationMinutes = cached?.optInt("value"),
                fieldSourcesJson = serialized
            )
            "bedtime" -> existing.copy(bedtime = cached?.optString("value"), fieldSourcesJson = serialized)
            "waketime" -> existing.copy(waketime = cached?.optString("value"), fieldSourcesJson = serialized)
            "resting_hr_bpm" -> existing.copy(restingHrBpm = cached?.optInt("value"), fieldSourcesJson = serialized)
            "hrv_ms" -> existing.copy(hrvMs = cached?.optDouble("value"), fieldSourcesJson = serialized)
            else -> existing
        }
        dailyTrackerDao.upsertDailyLog(updated)
        return updated
    }

    companion object {
        fun computeProgramWeekRange(
            programStartDateIso: String,
            referenceDateIso: String
        ): ProgramWeekRange {
            val start = LocalDate.parse(programStartDateIso)
            val ref = LocalDate.parse(referenceDateIso)
            val diffDays = ChronoUnit.DAYS.between(start, ref)
            val weekOffset = Math.floorDiv(diffDays, 7L)
            val weekStart = start.plusDays(weekOffset * 7L)
            val dates = (0L..6L).map { weekStart.plusDays(it) }
            val weekNumber = if (weekOffset >= 0) (weekOffset + 1).toInt() else weekOffset.toInt()
            return ProgramWeekRange(weekNumber, weekStart, dates.last(), dates)
        }

        /** SPEC 3.10: Schlafenszeit über Mitternacht richtig mitteln (< 12:00 als +24 h). */
        fun averageBedtimesOverMidnight(bedtimes: List<String?>): String? {
            val adjusted = bedtimes.mapNotNull { raw ->
                val parts = raw?.trim()?.split(":") ?: return@mapNotNull null
                if (parts.size != 2) return@mapNotNull null
                val h = parts[0].toIntOrNull() ?: return@mapNotNull null
                val m = parts[1].toIntOrNull() ?: return@mapNotNull null
                val mins = h * 60 + m
                if (mins < 12 * 60) mins + 24 * 60 else mins
            }
            if (adjusted.isEmpty()) return null
            val avg = Math.round(adjusted.average()).toInt()
            val normalized = ((avg % 1440) + 1440) % 1440
            return "%02d:%02d".format(normalized / 60, normalized % 60)
        }

        private fun parseSourcesJson(raw: String?): JSONObject =
            if (raw.isNullOrBlank()) JSONObject() else runCatching { JSONObject(raw) }.getOrDefault(JSONObject())

        private fun serializeSourcesJson(json: JSONObject): String? =
            if (json.length() == 0) null else json.toString()
    }
}
