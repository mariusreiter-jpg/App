package de.marius.tracker.ui.healthconnect

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import de.marius.tracker.ui.theme.AppColors
import de.marius.tracker.ui.theme.AppDimens
import de.marius.tracker.ui.theme.TrackerTheme

/**
 * Pflicht-Datenschutz-Activity für Health Connect (SPEC 3.7):
 * Wird von Health Connect aufgerufen, wenn der Nutzer im Berechtigungsdialog
 * auf „Datenschutzerklärung“ bzw. Berechtigungsnutzung tippt.
 */
class PermissionsRationaleActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(android.graphics.Color.BLACK),
            navigationBarStyle = SystemBarStyle.dark(android.graphics.Color.BLACK)
        )
        setContent {
            TrackerTheme {
                PermissionsRationaleScreen(onClose = { finish() })
            }
        }
    }
}

@Composable
private fun PermissionsRationaleScreen(onClose: () -> Unit) {
    val cardShape = RoundedCornerShape(AppDimens.RadiusLg)
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(AppColors.BackgroundOled)
            .safeDrawingPadding()
            .padding(horizontal = AppDimens.ScreenHorizontalPadding, vertical = AppDimens.ScreenTopPadding)
            .verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(AppDimens.SpaceSm)
    ) {
        Text(
            text = "Datenschutz · Health Connect",
            color = AppColors.HeadlineAccent,
            fontSize = 24.sp,
            fontWeight = FontWeight.Bold
        )

        Text(
            text = "Private Offline-App ohne Cloud und ohne Internet-Berechtigung.",
            color = AppColors.TextSecondary,
            fontSize = 14.sp
        )

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(AppColors.SurfacePrimary, cardShape)
                .border(AppDimens.BorderWidth, AppColors.BorderHairline, cardShape)
                .padding(AppDimens.SpaceMd),
            verticalArrangement = Arrangement.spacedBy(AppDimens.SpaceXs)
        ) {
            Text(
                text = "Welche Daten gelesen werden (nur lesend):",
                color = AppColors.TextPrimary,
                fontSize = 15.sp,
                fontWeight = FontWeight.SemiBold
            )
            Text(
                text = "• Schritte (Tagessumme)\n" +
                    "• Schlaf (Hauptschlaf-Dauer, Bettzeit & Aufwachzeit)\n" +
                    "• Trainings (Cardio-Minuten nach deinen Häkchen + Anzeige einzelner Band-Trainings)\n" +
                    "• Optional: Ruhepuls & HRV (RMSSD), falls vorhanden",
                color = AppColors.TextSecondary,
                fontSize = 13.sp,
                lineHeight = 19.sp
            )
        }

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(AppColors.SurfacePrimary, cardShape)
                .border(AppDimens.BorderWidth, AppColors.BorderHairline, cardShape)
                .padding(AppDimens.SpaceMd),
            verticalArrangement = Arrangement.spacedBy(AppDimens.SpaceXs)
        ) {
            Text(
                text = "Speicherung & Schutz deiner Eingaben:",
                color = AppColors.TextPrimary,
                fontSize = 15.sp,
                fontWeight = FontWeight.SemiBold
            )
            Text(
                text = "• Alle Werte werden ausschließlich lokal in der SQLite-Datenbank auf deinem Gerät gespeichert.\n" +
                    "• Die App besitzt bewusst keine android.permission.INTERNET.\n" +
                    "• Manuell eingetragene Tageswerte werden beim Health-Connect-Sync niemals überschrieben.",
                color = AppColors.TextSecondary,
                fontSize = 13.sp,
                lineHeight = 19.sp
            )
        }

        Spacer(modifier = Modifier.weight(1f))

        Button(
            onClick = onClose,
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
                text = "Verstanden & schließen",
                fontSize = 15.sp,
                fontWeight = FontWeight.Bold
            )
        }

        Spacer(modifier = Modifier.height(AppDimens.SpaceXs))
    }
}
