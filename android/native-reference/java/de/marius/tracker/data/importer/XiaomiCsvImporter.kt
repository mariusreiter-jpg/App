package de.marius.tracker.data.importer

import de.marius.tracker.data.db.dao.ImportDao
import de.marius.tracker.data.db.entity.HrvSampleEntity
import de.marius.tracker.data.db.entity.ImportBatchEntity
import de.marius.tracker.data.repository.DailyTrackerRepository
import de.marius.tracker.data.repository.DataSource
import net.lingala.zip4j.ZipFile
import org.json.JSONObject
import java.io.BufferedReader
import java.io.File
import java.io.InputStream
import java.io.InputStreamReader
import java.nio.charset.StandardCharsets
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter

data class ParsedXiaomiSleep(
    val logDate: String,
    val measuredAtIso: String,
    val durationMinutes: Int,
    val bedtimeHhMm: String?,
    val waketimeHhMm: String?,
    val avgHrvMs: Double?
)

data class ParsedXiaomiDay(
    val logDate: String,
    val sleep: ParsedXiaomiSleep? = null,
    val restingHrBpm: Int? = null
)

data class XiaomiParseSummary(
    val fileName: String,
    val days: List<ParsedXiaomiDay>,
    val rowsTotal: Int,
    val rowsRejected: Int,
    val nightsFound: Int,
    val nightsWithHrv: Int,
    val napsSkipped: Int,
    val incompleteNights: Int
)

/**
 * Bereich C: Zeilenweiser Streaming-Importer für Xiaomi Mi Fitness (SPEC 3.8).
 * - Öffnet .zip (AES-Passwort via zip4j) oder entpackte CSV über SAF-InputStream.
 * - Erkennt die Datei über die Endung "_hlth_center_fitness_data.csv".
 * - Robuster RFC-4180 CSV-Zeilenparser mit Quote-Handling (kein split(",")).
 * - Verarbeitet nur Keys "sleep" (inkl. avg_hrv, duration != sleep_duration, timezone Viertelstunden,
 *   Hauptschlaf = längste duration, is_uncomplete, HRV 5..250 ms) und "resting_heart_rate" (UTC-Datum).
 * - Schreibt ausschließlich über DailyTrackerRepository.applyAutomaticValues (manuelle Werte geschützt).
 */
class XiaomiCsvImporter(
    private val importDao: ImportDao,
    private val dailyTrackerRepository: DailyTrackerRepository
) {
    private val isoDateFmt = DateTimeFormatter.ISO_LOCAL_DATE
    private val clockFmt = DateTimeFormatter.ofPattern("HH:mm")
    private val isoLocalFmt = DateTimeFormatter.ISO_LOCAL_DATE_TIME
    private val berlinZone = ZoneId.of("Europe/Berlin")

    fun parseFromZipFile(zipFile: File, password: String?): XiaomiParseSummary {
        val zip = ZipFile(zipFile)
        if (!password.isNullOrEmpty()) {
            zip.setPassword(password.toCharArray())
        }
        val header = zip.fileHeaders.firstOrNull { !it.isDirectory && isFitnessCsvName(it.fileName) }
            ?: error("Keine Datei mit Endung _hlth_center_fitness_data.csv im ZIP gefunden.")
        return zip.getInputStream(header).use { stream ->
            parseCsvStream(stream, header.fileName)
        }
    }

    fun parseCsvStream(input: InputStream, fileName: String): XiaomiParseSummary {
        var headerParsed = false
        var keyIdx = 2
        var timeIdx = 3
        var valIdx = 4

        var rowsTotal = 0
        var rowsRejected = 0
        var napsSkipped = 0
        var incompleteNights = 0

        val seenTimeKey = HashSet<String>()
        val sleepByDate = LinkedHashMap<String, ParsedXiaomiSleep>()
        val rhrByDate = LinkedHashMap<String, Int>()

        BufferedReader(InputStreamReader(input, StandardCharsets.UTF_8)).useLines { lines ->
            lines.forEach { rawLine ->
                val line = rawLine.trimEnd('\r')
                if (line.isBlank()) return@forEach

                if (!headerParsed) {
                    val cols = parseCsvLine(line.removePrefix("\uFEFF")).map { it.trim().lowercase() }
                    val ki = cols.indexOf("key")
                    val ti = cols.indexOf("time")
                    val vi = cols.indexOf("value")
                    if (ki >= 0 && ti >= 0 && vi >= 0) {
                        keyIdx = ki
                        timeIdx = ti
                        valIdx = vi
                        headerParsed = true
                        return@forEach
                    }
                    headerParsed = true
                }

                rowsTotal++
                val cols = parseCsvLine(line)
                val key = cols.getOrNull(keyIdx)?.trim().orEmpty()
                if (key != "sleep" && key != "resting_heart_rate") return@forEach

                val rawTime = cols.getOrNull(timeIdx)?.trim().orEmpty()
                val dedupKey = "$rawTime::$key"
                if (!seenTimeKey.add(dedupKey)) return@forEach

                val rawJson = cols.getOrNull(valIdx).orEmpty()
                val json = runCatching { JSONObject(rawJson) }.getOrNull()
                if (json == null) {
                    rowsRejected++
                    return@forEach
                }

                val rowUnix = rawTime.toLongOrNull()
                when (key) {
                    "resting_heart_rate" -> {
                        val bpm = json.optInt("bpm", -1)
                        val dtUnix = if (json.has("date_time")) json.optLong("date_time") else rowUnix
                        if (bpm in 25..220 && dtUnix != null) {
                            val utcDate = Instant.ofEpochSecond(dtUnix).atOffset(ZoneOffset.UTC).toLocalDate()
                            rhrByDate[utcDate.format(isoDateFmt)] = bpm
                        } else {
                            rowsRejected++
                        }
                    }
                    "sleep" -> {
                        if (json.optBoolean("is_uncomplete", false)) {
                            rowsRejected++
                            incompleteNights++
                            return@forEach
                        }
                        val wakeUnix = when {
                            json.has("wake_up_time") -> json.optLong("wake_up_time")
                            json.has("device_wake_up_time") -> json.optLong("device_wake_up_time")
                            else -> rowUnix
                        }
                        val duration = json.optInt("duration", -1) // NICHT sleep_duration!
                        if (wakeUnix == null || duration <= 0) {
                            rowsRejected++
                            return@forEach
                        }

                        val zone = if (json.has("timezone")) {
                            ZoneOffset.ofTotalSeconds(json.optInt("timezone") * 15 * 60)
                        } else {
                            berlinZone
                        }
                        val wakeLocal = Instant.ofEpochSecond(wakeUnix).atZone(zone)
                        val bedLocal = if (json.has("bedtime")) {
                            Instant.ofEpochSecond(json.optLong("bedtime")).atZone(zone)
                        } else null

                        val rawHrv = if (json.has("avg_hrv")) json.optDouble("avg_hrv", Double.NaN) else Double.NaN
                        val validHrv = if (!rawHrv.isNaN() && rawHrv in 5.0..250.0) rawHrv else null

                        val logDate = wakeLocal.toLocalDate().format(isoDateFmt)
                        val candidate = ParsedXiaomiSleep(
                            logDate = logDate,
                            measuredAtIso = wakeLocal.toLocalDateTime().format(isoLocalFmt),
                            durationMinutes = duration,
                            bedtimeHhMm = bedLocal?.toLocalTime()?.format(clockFmt),
                            waketimeHhMm = wakeLocal.toLocalTime().format(clockFmt),
                            avgHrvMs = validHrv
                        )

                        val existing = sleepByDate[logDate]
                        if (existing == null) {
                            sleepByDate[logDate] = candidate
                        } else if (candidate.durationMinutes > existing.durationMinutes) {
                            napsSkipped++
                            sleepByDate[logDate] = candidate
                        } else {
                            napsSkipped++
                        }
                    }
                }
            }
        }

        val allDates = (sleepByDate.keys + rhrByDate.keys).toSortedSet()
        val days = allDates.map { d ->
            ParsedXiaomiDay(logDate = d, sleep = sleepByDate[d], restingHrBpm = rhrByDate[d])
        }

        return XiaomiParseSummary(
            fileName = fileName,
            days = days,
            rowsTotal = rowsTotal,
            rowsRejected = rowsRejected,
            nightsFound = sleepByDate.size,
            nightsWithHrv = sleepByDate.values.count { it.avgHrvMs != null },
            napsSkipped = napsSkipped,
            incompleteNights = incompleteNights
        )
    }

    suspend fun commitImport(summary: XiaomiParseSummary, importedAtIso: String): Long {
        val batchId = importDao.insertImportBatch(
            ImportBatchEntity(
                source = "xiaomi_csv",
                fileName = summary.fileName,
                importedAt = importedAtIso,
                dateFrom = summary.days.firstOrNull()?.logDate,
                dateTo = summary.days.lastOrNull()?.logDate,
                rowsTotal = summary.rowsTotal,
                rowsUsed = summary.days.size,
                rowsRejected = summary.rowsRejected
            )
        )

        summary.days.forEach { day ->
            day.sleep?.avgHrvMs?.let { hrv ->
                importDao.insertHrvSample(
                    HrvSampleEntity(
                        batchId = batchId,
                        measuredAt = day.sleep.measuredAtIso,
                        logDate = day.logDate,
                        sourceKey = "sleep",
                        hrvMs = hrv
                    )
                )
            }
            dailyTrackerRepository.applyAutomaticValues(
                logDate = day.logDate,
                source = DataSource.XIAOMI_CSV,
                sleepDurationMinutes = day.sleep?.durationMinutes,
                bedtime = day.sleep?.bedtimeHhMm,
                waketime = day.sleep?.waketimeHhMm,
                restingHrBpm = day.restingHrBpm,
                hrvMs = day.sleep?.avgHrvMs,
                syncedAtIso = importedAtIso
            )
        }
        return batchId
    }

    companion object {
        fun isFitnessCsvName(fileName: String): Boolean {
            val lower = fileName.trim().lowercase()
            return lower.endsWith("_hlth_center_fitness_data.csv") ||
                Regex("hlth_center_fitness_data[^/\\\\]*\\.csv$", RegexOption.IGNORE_CASE).containsMatchIn(lower)
        }

        /** Robuster RFC-4180 CSV-Parser ohne split(","). */
        fun parseCsvLine(line: String): List<String> {
            val fields = ArrayList<String>(6)
            val current = StringBuilder()
            var inQuotes = false
            var i = 0
            while (i < line.length) {
                val ch = line[i]
                if (inQuotes) {
                    if (ch == '"') {
                        if (i + 1 < line.length && line[i + 1] == '"') {
                            current.append('"')
                            i++
                        } else {
                            inQuotes = false
                        }
                    } else {
                        current.append(ch)
                    }
                } else {
                    when (ch) {
                        '"' -> inQuotes = true
                        ',' -> {
                            fields.add(current.toString())
                            current.setLength(0)
                        }
                        else -> current.append(ch)
                    }
                }
                i++
            }
            fields.add(current.toString())
            return fields
        }
    }
}
