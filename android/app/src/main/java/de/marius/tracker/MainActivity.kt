package de.marius.tracker

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.ViewGroup
import android.widget.FrameLayout
import android.webkit.MimeTypeMap
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.health.connect.client.PermissionController
import androidx.webkit.WebViewAssetLoader
import java.io.IOException

/**
 * Vollständige Offline-Android-App für „Eisen & Biofeedback“.
 * - Lädt das gebaute Web-Bundle lokal aus `assets/web/` über WebViewAssetLoader
 *   (KEINE `android.permission.INTERNET` erforderlich!).
 * - Verbindet `window.AndroidHealthConnect` direkt mit dem nativen Health Connect SDK.
 * - Verbindet `window.AndroidNativeShare` direkt mit Android FileProvider & Teilen-Menü.
 * - Unterstützt nativen Dateiauswahldialog für Xiaomi-.zip/.csv und SQLite-.db-Backups.
 */
class MainActivity : ComponentActivity() {

    private lateinit var webView: WebView
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    private var hasResumedOnce: Boolean = false

    private val requestHealthPermissionsLauncher = registerForActivityResult(
        PermissionController.createRequestPermissionResultContract()
    ) { _ ->
        notifyWebViewHealthConnectUpdated()
    }

    private val openFileLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = fileChooserCallback
        fileChooserCallback = null
        if (callback == null) return@registerForActivityResult

        val data = result.data
        val uris: Array<Uri>? = when {
            result.resultCode != RESULT_OK || data == null -> null
            data.clipData != null -> {
                val clip = data.clipData!!
                Array(clip.itemCount) { i -> clip.getItemAt(i).uri }
            }
            data.data != null -> arrayOf(data.data!!)
            else -> null
        }
        callback.onReceiveValue(uris)
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.BLACK),
            navigationBarStyle = SystemBarStyle.dark(Color.BLACK),
        )

        val assetLoader = WebViewAssetLoader.Builder()
            .setDomain("appassets.androidplatform.net")
            .addPathHandler("/", LocalWebAssetsPathHandler(applicationContext))
            .build()

        webView = WebView(this).apply {
            setBackgroundColor(Color.BLACK)
            overScrollMode = WebView.OVER_SCROLL_NEVER

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                allowFileAccess = false
                allowContentAccess = true
                cacheMode = WebSettings.LOAD_DEFAULT
                mediaPlaybackRequiresUserGesture = false
            }

            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest,
                ): WebResourceResponse? {
                    return assetLoader.shouldInterceptRequest(request.url)
                }

                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest,
                ): Boolean {
                    val host = request.url.host
                    // Nur lokale App-Assets im WebView halten; externe Video-Links ggf. im System öffnen
                    if (host == "appassets.androidplatform.net") {
                        return false
                    }
                    runCatching {
                        startActivity(Intent(Intent.ACTION_VIEW, request.url))
                    }
                    return true
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(
                    webView: WebView?,
                    filePathCallback: ValueCallback<Array<Uri>>?,
                    fileChooserParams: FileChooserParams?,
                ): Boolean {
                    fileChooserCallback?.onReceiveValue(null)
                    fileChooserCallback = filePathCallback

                    val allowMultiple =
                        fileChooserParams?.mode == FileChooserParams.MODE_OPEN_MULTIPLE
                    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                        if (allowMultiple) {
                            putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                        }
                    }
                    return try {
                        openFileLauncher.launch(intent)
                        true
                    } catch (_: Exception) {
                        fileChooserCallback = null
                        false
                    }
                }
            }

            val hcBridge = HealthConnectWebBridge(applicationContext) { permissions ->
                runOnUiThread {
                    runCatching {
                        requestHealthPermissionsLauncher.launch(permissions)
                    }
                }
            }
            addJavascriptInterface(hcBridge, "AndroidHealthConnect")
            addJavascriptInterface(NativeShareBridge(applicationContext), "AndroidNativeShare")
        }

        // Systemleisten & Kamera-Punchhole auf nativem Container-FrameLayout anwenden
        // (zuverlässig auch bei targetSdk 36 / HyperOS, wo WebView.setPadding ignoriert werden kann)
        val rootContainer = FrameLayout(this).apply {
            setBackgroundColor(Color.BLACK)
            addView(
                webView,
                FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT,
                ),
            )
        }

        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { view, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }

        setContentView(rootContainer)

        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    if (webView.canGoBack()) {
                        webView.goBack()
                    } else {
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                    }
                }
            }
        )

        if (savedInstanceState == null) {
            webView.loadUrl("https://appassets.androidplatform.net/index.html")
        } else {
            webView.restoreState(savedInstanceState)
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onResume() {
        super.onResume()
        if (hasResumedOnce && ::webView.isInitialized) {
            webView.post {
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('android-app-resumed'));",
                    null,
                )
            }
        }
        hasResumedOnce = true
    }

    override fun onDestroy() {
        fileChooserCallback?.onReceiveValue(null)
        fileChooserCallback = null
        webView.destroy()
        super.onDestroy()
    }

    private fun notifyWebViewHealthConnectUpdated() {
        runOnUiThread {
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('android-hc-permissions-changed'));",
                null,
            )
        }
    }

    /**
     * Liefert Dateien aus `assets/web/` unter root-relativen URLs aus
     * (inkl. korrektem `application/wasm` MIME-Type für `sql-wasm.wasm`).
     */
    private class LocalWebAssetsPathHandler(
        private val context: Context,
    ) : WebViewAssetLoader.PathHandler {
        override fun handle(path: String): WebResourceResponse? {
            val normalized = path.trimStart('/').ifEmpty { "index.html" }
            val assetPath = "web/$normalized"
            return try {
                val inputStream = context.assets.open(assetPath)
                WebResourceResponse(resolveMimeType(normalized), "UTF-8", inputStream)
            } catch (_: IOException) {
                // SPA-Fallback nur für Pfade ohne Dateiendung
                if (!normalized.contains('.')) {
                    runCatching {
                        val fallback = context.assets.open("web/index.html")
                        WebResourceResponse("text/html", "UTF-8", fallback)
                    }.getOrNull()
                } else {
                    null
                }
            }
        }

        private fun resolveMimeType(path: String): String {
            val lower = path.lowercase()
            return when {
                lower.endsWith(".html") -> "text/html"
                lower.endsWith(".js") || lower.endsWith(".mjs") -> "application/javascript"
                lower.endsWith(".css") -> "text/css"
                lower.endsWith(".wasm") -> "application/wasm"
                lower.endsWith(".json") -> "application/json"
                lower.endsWith(".svg") -> "image/svg+xml"
                lower.endsWith(".png") -> "image/png"
                lower.endsWith(".csv") -> "text/csv"
                lower.endsWith(".woff2") -> "font/woff2"
                else -> {
                    val ext = MimeTypeMap.getFileExtensionFromUrl(lower)
                    MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext)
                        ?: "application/octet-stream"
                }
            }
        }
    }
}
