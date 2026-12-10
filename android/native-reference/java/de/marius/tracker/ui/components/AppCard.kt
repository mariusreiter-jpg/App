package de.marius.tracker.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import de.marius.tracker.ui.theme.AppColors
import de.marius.tracker.ui.theme.AppDimens

/**
 * Zentrale Karten-Komponente für Schritt 0 und alle weiteren Screens.
 * Alle Farben, Radien und Abstände stammen ausschließlich aus ui/theme.
 */
@Composable
fun AppCard(
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit
) {
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(AppDimens.RadiusLg),
        color = AppColors.SurfacePrimary,
        border = BorderStroke(AppDimens.BorderWidth, AppColors.BorderHairline)
    ) {
        Column(
            modifier = Modifier.padding(AppDimens.SpaceMd),
            content = content
        )
    }
}
