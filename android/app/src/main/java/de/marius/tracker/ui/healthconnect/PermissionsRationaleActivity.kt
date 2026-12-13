package de.marius.tracker.ui.healthconnect

import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

/**
 * Pflicht-Datenschutz-Activity für Android Health Connect (Android 13 & Android 14+ Alias).
 * Reines natives OLED-Dark-Layout ohne externe UI-Bibliotheken.
 */
class PermissionsRationaleActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.BLACK),
            navigationBarStyle = SystemBarStyle.dark(Color.BLACK),
        )

        val dp = resources.displayMetrics.density
        fun Int.dp(): Int = (this * dp).toInt()

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.BLACK)
            setPadding(20.dp(), 24.dp(), 20.dp(), 24.dp())
        }

        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            v.setPadding(20.dp(), bars.top + 20.dp(), 20.dp(), bars.bottom + 20.dp())
            insets
        }

        val title = TextView(this).apply {
            text = "Datenschutz · Health Connect"
            setTextColor(Color.WHITE)
            textSize = 24f
            typeface = Typeface.DEFAULT_BOLD
        }
        root.addView(title)

        val subtitle = TextView(this).apply {
            text = "Train & Thrive · 100 % lokal & offline"
            setTextColor(Color.parseColor("#A1A1AA"))
            textSize = 13f
            setPadding(0, 6.dp(), 0, 18.dp())
        }
        root.addView(subtitle)

        val cardBg = GradientDrawable().apply {
            setColor(Color.parseColor("#1C1C1E"))
            cornerRadius = 22f * dp
        }

        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = cardBg
            setPadding(18.dp(), 18.dp(), 18.dp(), 18.dp())
        }

        val body = TextView(this).apply {
            text = buildString {
                appendLine("Warum fragt diese App nach Health-Connect-Leserechten?")
                appendLine()
                appendLine("• Schritte, Schlaf & Cardio-Trainings (z. B. aus Mi Fitness, Garmin Connect, Health Sync, Samsung Health) sowie optional Körpergewicht (z. B. Withings-Waage, openScale), gegessene Kalorien & Makros (z. B. YAZIO, FDDB, Cronometer), Ruhepuls & HRV werden ausschließlich lokal in deine private Datenbank übernommen.")
                appendLine("• Die App besitzt bewusst KEINE Internet-Berechtigung.")
                appendLine("• Keine Daten verlassen jemals dein Gerät, außer wenn du selbst einen Export oder ein Backup teilst.")
                appendLine("• Manuell von dir eingetragene Werte werden beim Sync niemals automatisch überschrieben.")
            }
            setTextColor(Color.parseColor("#E4E4E7"))
            textSize = 14f
            setLineSpacing(4f * dp, 1f)
        }
        card.addView(body)
        root.addView(card)

        val btnBg = GradientDrawable().apply {
            setColor(Color.parseColor("#2F80ED"))
            cornerRadius = 14f * dp
        }

        val closeButton = Button(this).apply {
            text = "Verstanden"
            isAllCaps = false
            setTextColor(Color.WHITE)
            textSize = 15f
            typeface = Typeface.DEFAULT_BOLD
            background = btnBg
            gravity = Gravity.CENTER
            minHeight = 52.dp()
            setOnClickListener { finish() }
        }
        val btnParams = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT,
        ).apply {
            topMargin = 20.dp()
        }
        root.addView(closeButton, btnParams)

        val scroll = ScrollView(this).apply {
            setBackgroundColor(Color.BLACK)
            addView(root)
        }
        setContentView(scroll)
    }
}
