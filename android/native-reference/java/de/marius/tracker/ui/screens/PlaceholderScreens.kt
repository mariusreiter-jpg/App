package de.marius.tracker.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import de.marius.tracker.ui.components.AppCard
import de.marius.tracker.ui.navigation.AppDestination
import de.marius.tracker.ui.theme.AppColors
import de.marius.tracker.ui.theme.AppDimens

/**
 * Leere Platzhalter-Screens für Schritt 0 (noch keine Datenbank, noch keine Fachlogik).
 * Alle Farben, Schriften und Abstände kommen ausschließlich aus ui/theme.
 */
@Composable
fun PlaceholderScreen(
    destination: AppDestination,
    plannedSummary: String,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .fillMaxSize()
            .padding(
                horizontal = AppDimens.ScreenHorizontalPadding,
                vertical = AppDimens.ScreenTopPadding
            ),
        verticalArrangement = Arrangement.Bottom
    ) {
        Text(
            text = destination.areaLabel,
            style = MaterialTheme.typography.labelMedium,
            color = AppColors.TextMuted
        )
        Spacer(modifier = Modifier.height(AppDimens.SpaceXxs))
        Text(
            text = destination.label,
            style = MaterialTheme.typography.headlineMedium,
            color = AppColors.TextPrimary
        )
        Spacer(modifier = Modifier.height(AppDimens.SpaceMd))
        AppCard {
            Text(
                text = "Platzhalter · Schritt 0",
                style = MaterialTheme.typography.titleMedium,
                color = AppColors.TextPrimary
            )
            Spacer(modifier = Modifier.height(AppDimens.SpaceXs))
            Text(
                text = plannedSummary,
                style = MaterialTheme.typography.bodyMedium,
                color = AppColors.TextSecondary
            )
        }
        Spacer(modifier = Modifier.height(AppDimens.ScreenBottomPadding))
    }
}

@Composable
fun HeutePlaceholderScreen() = PlaceholderScreen(
    destination = AppDestination.HEUTE,
    plannedSummary = "Tageskarte für Körpergewicht, Ernährung, Aktivität, Schlaf, Biofeedback, Biometrie und gewählten Trainingstag."
)

@Composable
fun TrainingPlaceholderScreen() = PlaceholderScreen(
    destination = AppDestination.TRAINING,
    plannedSummary = "Freie Auswahl des Trainingstags (Push/Pull Full Body A/B) und aktives Satz-Logging mit Vorwoche, Zielbereich und Pausentimer."
)

@Composable
fun UebungenPlaceholderScreen() = PlaceholderScreen(
    destination = AppDestination.UEBUNGEN,
    plannedSummary = "Strukturierter Übungskatalog (Muskelgruppe, Bewegung, Equipment, Variante) sowie Maschinen- und Setup-Versionen."
)

@Composable
fun VerlaufPlaceholderScreen() = PlaceholderScreen(
    destination = AppDestination.VERLAUF,
    plannedSummary = "Fortschritt je Übung und Setup sowie Wochenblöcke und Kurven für Körpergewicht, HRV und Schlaf."
)

@Composable
fun ImportSyncPlaceholderScreen() = PlaceholderScreen(
    destination = AppDestination.IMPORT_SYNC,
    plannedSummary = "Vordergrund-Sync mit Health Connect sowie lokaler Import der Xiaomi-CSV (Schlaf, HRV, Ruhepuls) mit Vorschau."
)

@Composable
fun EinstellungenPlaceholderScreen() = PlaceholderScreen(
    destination = AppDestination.EINSTELLUNGEN,
    plannedSummary = "Globale Feld-Schalter, RIR/RPE-Standard, Cardio-Typen, konfigurierbare Export-Spalten (CSV/XLSX) und lokales SQLite-Backup."
)
