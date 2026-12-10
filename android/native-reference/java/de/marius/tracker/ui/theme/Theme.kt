package de.marius.tracker.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable

private val OledDarkColorScheme = darkColorScheme(
    primary = AppColors.AccentPrimary,
    onPrimary = AppColors.TextOnAccent,
    primaryContainer = AppColors.AccentSoft,
    onPrimaryContainer = AppColors.TextPrimary,
    secondary = AppColors.AccentSecondary,
    onSecondary = AppColors.TextOnAccent,
    tertiary = AppColors.AccentTertiary,
    onTertiary = AppColors.TextOnAccent,
    background = AppColors.BackgroundOled,
    onBackground = AppColors.TextPrimary,
    surface = AppColors.SurfacePrimary,
    onSurface = AppColors.TextPrimary,
    surfaceVariant = AppColors.SurfaceElevated,
    onSurfaceVariant = AppColors.TextSecondary,
    outline = AppColors.BorderHairline,
    outlineVariant = AppColors.DividerSubtle,
    error = AppColors.Score1,
    onError = AppColors.TextPrimary
)

@Composable
fun TrackerTheme(
    content: @Composable () -> Unit
) {
    MaterialTheme(
        colorScheme = OledDarkColorScheme,
        typography = AppTypography,
        content = content
    )
}
