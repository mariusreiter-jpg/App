package de.marius.tracker.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import de.marius.tracker.data.db.DatabaseMigrations
import de.marius.tracker.data.db.DatabaseSeeder
import de.marius.tracker.data.db.TrackerDatabase
import de.marius.tracker.data.db.dao.TableRowCount
import de.marius.tracker.ui.components.AppCard
import de.marius.tracker.ui.theme.AppColors
import de.marius.tracker.ui.theme.AppDimens
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Einstellungen-Screen mit Datenbank-Debug-Ansicht für Schritt 2.
 * Zeigt die Live-Zeilenanzahl aller 15 Room/SQLite-Tabellen sowie Schema- & Migrationsstatus.
 * Alle Farben, Schriften und Abstände stammen ausschließlich aus ui/theme.
 */
@Composable
fun SettingsDebugScreen() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var tableCounts by remember { mutableStateOf<List<TableRowCount>>(emptyList()) }
    var isLoading by remember { mutableStateOf(true) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var refreshTrigger by remember { mutableIntStateOf(0) }

    LaunchedEffect(refreshTrigger) {
        isLoading = true
        errorMessage = null
        try {
            val counts = withContext(Dispatchers.IO) {
                val db = TrackerDatabase.getInstance(context)
                DatabaseSeeder.seedIfEmpty(db)
                db.diagnosticsDao().getAllTableCounts()
            }
            tableCounts = counts
        } catch (ex: Exception) {
            errorMessage = ex.message ?: "Unbekannter Datenbankfehler"
        } finally {
            isLoading = false
        }
    }

    val totalRows = tableCounts.sumOf { it.rowCount }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(AppColors.BackgroundOled)
            .padding(
                horizontal = AppDimens.ScreenHorizontalPadding,
                vertical = AppDimens.ScreenTopPadding
            )
    ) {
        Text(
            text = "Einstellungen",
            style = MaterialTheme.typography.headlineLarge,
            color = AppColors.HeadlineAccent
        )
        Spacer(modifier = Modifier.height(AppDimens.SpaceXxs))
        Text(
            text = "Schritt 2 · Datenbank-Debug (Room / SQLite lokal)",
            style = MaterialTheme.typography.bodyMedium,
            color = AppColors.TextSecondary
        )
        Spacer(modifier = Modifier.height(AppDimens.SpaceMd))

        LazyColumn(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(AppDimens.SpaceSm)
        ) {
            item {
                AppCard {
                    Text(
                        text = "Datenbank-Status",
                        style = MaterialTheme.typography.titleMedium,
                        color = AppColors.TextPrimary
                    )
                    Spacer(modifier = Modifier.height(AppDimens.SpaceXs))
                    DebugKeyValueRow("Schema-Version", "v${DatabaseMigrations.CURRENT_VERSION}")
                    DebugKeyValueRow("Fremdschlüssel", "PRAGMA foreign_keys = ON")
                    DebugKeyValueRow("Migrationen", "Versioniert · Keine Destructive")
                    DebugKeyValueRow("Tabellen / Zeilen", "${tableCounts.size} Tabellen · $totalRows Zeilen")
                }
            }

            if (errorMessage != null) {
                item {
                    AppCard {
                        Text(
                            text = "Fehler beim Lesen der Datenbank",
                            style = MaterialTheme.typography.titleMedium,
                            color = AppColors.Score1
                        )
                        Spacer(modifier = Modifier.height(AppDimens.SpaceXxs))
                        Text(
                            text = errorMessage ?: "",
                            style = MaterialTheme.typography.bodyMedium,
                            color = AppColors.TextSecondary
                        )
                    }
                }
            }

            item {
                AppCard {
                    Text(
                        text = "Einträge je Tabelle (15 Tabellen)",
                        style = MaterialTheme.typography.titleMedium,
                        color = AppColors.TextPrimary
                    )
                    Spacer(modifier = Modifier.height(AppDimens.SpaceXs))
                    if (isLoading && tableCounts.isEmpty()) {
                        Text(
                            text = "Lade Tabellenstatistik …",
                            style = MaterialTheme.typography.bodyMedium,
                            color = AppColors.TextMuted
                        )
                    }
                }
            }

            items(tableCounts, key = { it.tableName }) { entry ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(
                            color = AppColors.SurfacePrimary,
                            shape = RoundedCornerShape(AppDimens.RadiusMd)
                        )
                        .padding(
                            horizontal = AppDimens.SpaceMd,
                            vertical = AppDimens.SpaceSm
                        ),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = entry.tableName,
                        style = MaterialTheme.typography.bodyMedium,
                        color = AppColors.TextPrimary
                    )
                    Text(
                        text = entry.rowCount.toString(),
                        style = MaterialTheme.typography.titleMedium,
                        color = if (entry.rowCount > 0) AppColors.AccentPrimary else AppColors.TextMuted
                    )
                }
            }

            item {
                Spacer(modifier = Modifier.height(AppDimens.SpaceSm))
            }
        }

        Spacer(modifier = Modifier.height(AppDimens.SpaceSm))
        Button(
            onClick = { scope.launch { refreshTrigger++ } },
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = AppDimens.TouchTargetPrimary),
            shape = RoundedCornerShape(AppDimens.RadiusMd),
            colors = ButtonDefaults.buttonColors(
                containerColor = AppColors.AccentPrimary,
                contentColor = AppColors.TextOnAccent
            )
        ) {
            Text(
                text = "Tabellen neu zählen",
                style = MaterialTheme.typography.titleMedium
            )
        }
    }
}

@Composable
private fun DebugKeyValueRow(label: String, value: String) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = AppDimens.SpaceXxs),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodySmall,
            color = AppColors.TextMuted
        )
        Text(
            text = value,
            style = MaterialTheme.typography.bodySmall,
            color = AppColors.TextPrimary
        )
    }
    HorizontalDivider(
        thickness = AppDimens.BorderWidth,
        color = AppColors.DividerSubtle
    )
}
