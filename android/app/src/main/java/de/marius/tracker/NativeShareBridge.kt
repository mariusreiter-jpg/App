package de.marius.tracker

import android.content.Context
import android.content.Intent
import android.util.Base64
import android.webkit.JavascriptInterface
import androidx.core.content.FileProvider
import java.io.File

/**
 * Javascript-Brücke (`window.AndroidNativeShare`) für das echte Android-Teilen-Menü
 * über FileProvider (Excel .xlsx, CSV und SQLite-.db-Backups – z. B. direkt nach Google Drive).
 */
class NativeShareBridge(
    private val context: Context,
) {
    @JavascriptInterface
    fun shareBase64File(
        fileName: String,
        mimeType: String,
        base64Data: String,
        folder: String,
    ): Boolean {
        return runCatching {
            val safeFolder = if (folder == "backups") "backups" else "exports"
            val dir = File(context.cacheDir, safeFolder).apply { mkdirs() }
            val cleanName = fileName.replace(Regex("[^a-zA-Z0-9._-]"), "_")
            val targetFile = File(dir, cleanName)
            val bytes = Base64.decode(base64Data, Base64.DEFAULT)
            targetFile.writeBytes(bytes)

            val uri = FileProvider.getUriForFile(
                context,
                "${context.packageName}.fileprovider",
                targetFile,
            )

            val shareIntent = Intent(Intent.ACTION_SEND).apply {
                type = mimeType.ifBlank { "application/octet-stream" }
                putExtra(Intent.EXTRA_STREAM, uri)
                putExtra(Intent.EXTRA_SUBJECT, cleanName)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }

            val chooser = Intent.createChooser(shareIntent, cleanName).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(chooser)
            true
        }.getOrDefault(false)
    }
}
