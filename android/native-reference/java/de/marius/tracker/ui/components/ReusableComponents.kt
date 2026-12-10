package de.marius.tracker.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import de.marius.tracker.ui.theme.AppColors
import de.marius.tracker.ui.theme.AppDimens
import java.util.Locale

enum class DataSourceType(val shortLabel: String) {
    MANUAL("Manuell"),
    HEALTH_CONNECT("HC"),
    XIAOMI_CSV("CSV")
}

@Composable
fun SourceTag(
    source: DataSourceType,
    modifier: Modifier = Modifier
) {
    val color = when (source) {
        DataSourceType.MANUAL -> AppColors.SourceManual
        DataSourceType.HEALTH_CONNECT -> AppColors.SourceHealthConnect
        DataSourceType.XIAOMI_CSV -> AppColors.SourceXiaomiCsv
    }
    Text(
        text = source.shortLabel,
        style = MaterialTheme.typography.labelSmall,
        color = color,
        modifier = modifier
    )
}

@Composable
fun AppStepper(
    label: String,
    value: Double,
    unit: String,
    step: Double,
    onValueChange: (Double) -> Unit,
    modifier: Modifier = Modifier
) {
    val formatted = String.format(Locale.GERMANY, if (step % 1.0 == 0.0) "%.0f" else "%.1f", value)
    Column(modifier = modifier.fillMaxWidth()) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium,
            color = AppColors.TextSecondary
        )
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = AppDimens.SpaceXxs),
            shape = RoundedCornerShape(AppDimens.RadiusMd),
            color = AppColors.SurfaceElevated,
            border = BorderStroke(AppDimens.BorderWidth, AppColors.BorderHairline)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(AppDimens.SpaceXxs),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier
                        .heightIn(min = AppDimens.TouchTargetMin)
                        .widthIn(min = AppDimens.TouchTargetMin)
                        .clip(RoundedCornerShape(AppDimens.RadiusSm))
                        .background(AppColors.SurfacePrimary)
                        .clickable { onValueChange((value - step).coerceAtLeast(0.0)) },
                    contentAlignment = Alignment.Center
                ) {
                    Text(text = "−", style = MaterialTheme.typography.titleLarge, color = AppColors.TextPrimary)
                }

                Text(
                    text = if (unit.isNotEmpty()) "$formatted $unit" else formatted,
                    style = MaterialTheme.typography.titleLarge,
                    color = AppColors.TextPrimary
                )

                Box(
                    modifier = Modifier
                        .heightIn(min = AppDimens.TouchTargetMin)
                        .widthIn(min = AppDimens.TouchTargetMin)
                        .clip(RoundedCornerShape(AppDimens.RadiusSm))
                        .background(AppColors.AccentSoft)
                        .clickable { onValueChange(value + step) },
                    contentAlignment = Alignment.Center
                ) {
                    Text(text = "+", style = MaterialTheme.typography.titleLarge, color = AppColors.AccentPrimary)
                }
            }
        }
    }
}

/**
 * Kompakte Zahlen-Buttons 1–5 gemäß finaler Design-Entscheidung (SPEC Abschnitt 5).
 * Bei Stress und Hunger ist inverted = true (1 = grün/niedrig, 5 = rot/hoch).
 */
@Composable
fun ScoreSelectorRow(
    label: String,
    selectedScore: Int,
    inverted: Boolean = false,
    invertedHint: String = "1 niedrig · 5 hoch",
    onSelect: (Int) -> Unit
) {
    val scoreColors = listOf(
        AppColors.Score1,
        AppColors.Score2,
        AppColors.Score3,
        AppColors.Score4,
        AppColors.Score5
    )

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = AppDimens.SpaceXxs),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(text = label, style = MaterialTheme.typography.bodyMedium, color = AppColors.TextPrimary)
            if (inverted) {
                Text(text = invertedHint, style = MaterialTheme.typography.labelSmall, color = AppColors.TextMuted)
            }
        }
        Row(
            horizontalArrangement = Arrangement.spacedBy(AppDimens.SpaceXxs)
        ) {
            (1..5).forEach { level ->
                val colorIndex = if (inverted) 5 - level else level - 1
                val levelColor = scoreColors[colorIndex]
                val isSelected = level == selectedScore
                Surface(
                    modifier = Modifier
                        .heightIn(min = AppDimens.TouchTargetMin)
                        .widthIn(min = AppDimens.TouchTargetMin)
                        .clickable { onSelect(level) },
                    shape = RoundedCornerShape(AppDimens.RadiusMd),
                    color = if (isSelected) levelColor else AppColors.SurfaceElevated,
                    border = BorderStroke(
                        AppDimens.BorderWidth,
                        if (isSelected) levelColor else AppColors.BorderHairline
                    )
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Text(
                            text = level.toString(),
                            style = MaterialTheme.typography.labelLarge,
                            color = if (isSelected) AppColors.BackgroundOled else AppColors.TextSecondary
                        )
                    }
                }
            }
        }
    }
}
