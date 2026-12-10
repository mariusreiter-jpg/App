package de.marius.tracker

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.lifecycle.lifecycleScope
import de.marius.tracker.data.db.TrackerDatabase
import de.marius.tracker.data.healthconnect.HealthConnectManager
import de.marius.tracker.data.repository.DailyTrackerRepository
import de.marius.tracker.ui.navigation.AppShell
import de.marius.tracker.ui.theme.TrackerTheme
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private lateinit var healthConnectManager: HealthConnectManager
    private var startupSyncTriggered: Boolean = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(android.graphics.Color.BLACK),
            navigationBarStyle = SystemBarStyle.dark(android.graphics.Color.BLACK)
        )

        val db = TrackerDatabase.getInstance(applicationContext)
        healthConnectManager = HealthConnectManager(
            context = applicationContext,
            settingsDao = db.settingsDao(),
            importDao = db.importDao(),
            dailyTrackerRepository = DailyTrackerRepository(db.dailyTrackerDao())
        )

        setContent {
            TrackerTheme {
                AppShell()
            }
        }
    }

    /**
     * SPEC 3.7: Vordergrund-Sync beim App-Start (kein Hintergrund-Sync in v1).
     * Synchronisiert nur, wenn Health Connect verfügbar ist und die Basis-Leserechte vorliegen.
     */
    override fun onStart() {
        super.onStart()
        if (!startupSyncTriggered) {
            startupSyncTriggered = true
            lifecycleScope.launch(Dispatchers.IO) {
                runCatching {
                    healthConnectManager.syncLastDays(
                        daysBack = 30L,
                        triggerLabel = "Health Connect (App-Start)"
                    )
                }
            }
        }
    }
}
