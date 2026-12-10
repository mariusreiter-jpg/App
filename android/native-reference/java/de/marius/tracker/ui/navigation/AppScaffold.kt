package de.marius.tracker.ui.navigation

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import de.marius.tracker.ui.screens.HeutePlaceholderScreen
import de.marius.tracker.ui.screens.ImportSyncPlaceholderScreen
import de.marius.tracker.ui.screens.SettingsDebugScreen
import de.marius.tracker.ui.screens.TrainingPlaceholderScreen
import de.marius.tracker.ui.screens.UebungenPlaceholderScreen
import de.marius.tracker.ui.screens.VerlaufPlaceholderScreen
import de.marius.tracker.ui.theme.AppColors
import de.marius.tracker.ui.theme.AppDimens

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AppShell() {
    var currentDestination by rememberSaveable { mutableStateOf(AppDestination.HEUTE) }
    var showMoreSheet by rememberSaveable { mutableStateOf(false) }

    val primaryTabs = AppDestination.entries.filter { it.isPrimaryBottomTab }
    val secondaryTabs = AppDestination.entries.filterNot { it.isPrimaryBottomTab }
    val isMoreActive = !currentDestination.isPrimaryBottomTab

    Scaffold(
        modifier = Modifier.fillMaxSize(),
        containerColor = AppColors.BackgroundOled,
        bottomBar = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(AppColors.SurfacePrimary)
                    .navigationBarsPadding()
            ) {
                HorizontalDivider(
                    thickness = AppDimens.BorderWidth,
                    color = AppColors.BorderHairline
                )
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(AppDimens.BottomNavHeight)
                        .padding(horizontal = AppDimens.SpaceXs),
                    horizontalArrangement = Arrangement.SpaceEvenly,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    primaryTabs.forEach { destination ->
                        BottomNavItem(
                            label = destination.label,
                            selected = currentDestination == destination,
                            onClick = { currentDestination = destination },
                            modifier = Modifier.weight(1f)
                        )
                    }
                    BottomNavItem(
                        label = "Mehr",
                        selected = isMoreActive || showMoreSheet,
                        onClick = { showMoreSheet = true },
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(AppColors.BackgroundOled)
                .padding(innerPadding)
        ) {
            when (currentDestination) {
                AppDestination.HEUTE -> HeutePlaceholderScreen()
                AppDestination.TRAINING -> TrainingPlaceholderScreen()
                AppDestination.UEBUNGEN -> UebungenPlaceholderScreen()
                AppDestination.VERLAUF -> VerlaufPlaceholderScreen()
                AppDestination.IMPORT_SYNC -> ImportSyncPlaceholderScreen()
                AppDestination.EINSTELLUNGEN -> SettingsDebugScreen()
            }
        }
    }

    if (showMoreSheet) {
        ModalBottomSheet(
            onDismissRequest = { showMoreSheet = false },
            sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
            containerColor = AppColors.SurfaceElevated,
            shape = RoundedCornerShape(
                topStart = AppDimens.RadiusSheet,
                topEnd = AppDimens.RadiusSheet
            )
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = AppDimens.ScreenHorizontalPadding)
                    .padding(bottom = AppDimens.SpaceXl)
            ) {
                Text(
                    text = "Weitere Bereiche",
                    style = MaterialTheme.typography.titleMedium,
                    color = AppColors.TextSecondary,
                    modifier = Modifier.padding(bottom = AppDimens.SpaceSm)
                )
                secondaryTabs.forEach { destination ->
                    val active = currentDestination == destination
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(min = AppDimens.TouchTargetPrimary)
                            .clip(RoundedCornerShape(AppDimens.RadiusMd))
                            .background(
                                if (active) AppColors.AccentSoft else AppColors.SurfacePrimary
                            )
                            .clickable {
                                currentDestination = destination
                                showMoreSheet = false
                            }
                            .padding(horizontal = AppDimens.SpaceMd),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = destination.label,
                                style = MaterialTheme.typography.titleMedium,
                                color = if (active) AppColors.AccentPrimary else AppColors.TextPrimary
                            )
                            Text(
                                text = destination.areaLabel,
                                style = MaterialTheme.typography.labelMedium,
                                color = AppColors.TextSecondary
                            )
                        }
                    }
                    Spacer(modifier = Modifier.height(AppDimens.SpaceXs))
                }
            }
        }
    }
}

@Composable
private fun BottomNavItem(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .heightIn(min = AppDimens.TouchTargetMin)
            .clip(RoundedCornerShape(AppDimens.RadiusMd))
            .clickable(onClick = onClick)
            .padding(vertical = AppDimens.SpaceXs),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Box(
            modifier = Modifier
                .width(AppDimens.SpaceLg)
                .height(AppDimens.SpaceXxs)
                .clip(RoundedCornerShape(AppDimens.RadiusSm))
                .background(if (selected) AppColors.AccentPrimary else AppColors.SurfacePrimary)
        )
        Spacer(modifier = Modifier.height(AppDimens.SpaceXs))
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            color = if (selected) AppColors.TextPrimary else AppColors.TextMuted,
            maxLines = 1
        )
    }
}
