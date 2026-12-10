package de.marius.tracker.data.export

import android.content.Context
import android.content.Intent
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream
import java.nio.charset.StandardCharsets

/**
 * Schreibt lokale Export-Dateien (.xlsx / .csv) in cacheDir/exports und öffnet
 * das Android-Teilen-Menü über FileProvider (keine INTERNET-Berechtigung erforderlich).
 */
class ExportShareManager(private val context: Context) {

    fun shareXlsx(fileName: String, sheets: List<XlsxSheet>) {
        val target = prepareExportFile(fileName)
        FileOutputStream(target).use { out ->
            SimpleXlsxWriter.writeWorkbook(sheets, out)
        }
        launchShareSheet(
            file = target,
            mimeType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            chooserTitle = "Excel-Export teilen"
        )
    }

    fun shareGermanCsv(fileName: String, headers: List<String>, rows: List<List<String>>) {
        val target = prepareExportFile(fileName)
        val csvContent = buildString {
            append('\uFEFF') // UTF-8 BOM für Excel
            append(headers.joinToString(";") { escapeCsvCell(it) })
            append("\r\n")
            rows.forEach { row ->
                append(row.joinToString(";") { escapeCsvCell(it) })
                append("\r\n")
            }
        }
        target.writeText(csvContent, StandardCharsets.UTF_8)
        launchShareSheet(
            file = target,
            mimeType = "text/csv",
            chooserTitle = "CSV-Export teilen"
        )
    }

    private fun prepareExportFile(fileName: String): File {
        val dir = File(context.cacheDir, "exports").apply { mkdirs() }
        return File(dir, fileName)
    }

    private fun launchShareSheet(file: File, mimeType: String, chooserTitle: String) {
        val uri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            file
        )
        val shareIntent = Intent(Intent.ACTION_SEND).apply {
            type = mimeType
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, file.name)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        val chooser = Intent.createChooser(shareIntent, chooserTitle).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(chooser)
    }

    private fun escapeCsvCell(raw: String): String {
        val needsQuotes = raw.contains(';') || raw.contains('"') || raw.contains('\n') || raw.contains('\r')
        return if (needsQuotes) "\"${raw.replace("\"", "\"\"")}\"" else raw
    }
}
