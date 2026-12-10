package de.marius.tracker.ui.theme

import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * Zentrale Abstände, Radien und Touch-Ziele.
 * Feste Regel 4: Alle Touch-Ziele mindestens 48 dp.
 */
object AppDimens {
    // Abstände
    val SpaceXxs: Dp = 4.dp
    val SpaceXs: Dp = 8.dp
    val SpaceSm: Dp = 12.dp
    val SpaceMd: Dp = 16.dp
    val SpaceLg: Dp = 20.dp
    val SpaceXl: Dp = 24.dp
    val SpaceXxl: Dp = 32.dp

    // Seitenränder
    val ScreenHorizontalPadding: Dp = 16.dp
    val ScreenTopPadding: Dp = 16.dp
    val ScreenBottomPadding: Dp = 24.dp

    // Touch-Ziele (Mindestmaß 48 dp gemäß Regel 4)
    val TouchTargetMin: Dp = 48.dp
    val TouchTargetPrimary: Dp = 56.dp
    val BottomNavHeight: Dp = 68.dp
    val TopBarHeight: Dp = 56.dp

    // Radien (weiche, großzügige Konturen)
    val RadiusSm: Dp = 10.dp
    val RadiusMd: Dp = 14.dp
    val RadiusLg: Dp = 22.dp
    val RadiusSheet: Dp = 28.dp

    // Linien & Icons
    val BorderWidth: Dp = 1.dp
    val IconSizeSm: Dp = 18.dp
    val IconSizeMd: Dp = 22.dp
    val IconSizeLg: Dp = 26.dp
    val SheetHandleWidth: Dp = 40.dp
    val SheetHandleHeight: Dp = 4.dp
}
