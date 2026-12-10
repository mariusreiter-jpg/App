package de.marius.tracker.ui.theme

import androidx.compose.ui.graphics.Color

/**
 * Zentrale Clean-Dark-OLED-Farbpalette (1:1 gespiegelt mit Web-Vorschau).
 * Tiefes OLED-Schwarz (#000000), neutrale Charcoal-Karten (#1C1C1E) ohne grelle Rahmen,
 * weiße Überschriften und klarer elektrischer Blau-Akzent (#2F80ED).
 */
object AppColors {
    // OLED-Basis & neutrale Charcoal-Flächen
    val BackgroundOled = Color(0xFF000000)
    val SurfacePrimary = Color(0xFF1C1C1E)
    val SurfaceElevated = Color(0xFF28282C)
    val SurfacePressed = Color(0xFF34343A)
    val BorderHairline = Color(0x10FFFFFF)
    val DividerSubtle = Color(0x12FFFFFF)

    // Text & Kontrast (WCAG AA+)
    val TextPrimary = Color(0xFFF5F5F7)
    val TextSecondary = Color(0xFFA1A1AA)
    val TextMuted = Color(0xFF71717A)
    val TextOnAccent = Color(0xFFFFFFFF)

    // Primärer & Sekundäre Akzente
    val AccentPrimary = Color(0xFF2F80ED)
    val AccentPrimaryPressed = Color(0xFF256BD1)
    val AccentBorder = Color(0x732F80ED)
    val AccentSoft = Color(0x242F80ED)
    val AccentSecondary = Color(0xFF38BDF8)
    val AccentTertiary = Color(0xFFFB923C)
    val HeadlineAccent = Color(0xFFFFFFFF)

    // Semantische Score-Skala (1 = Rot bis 5 = Smaragdgrün; Hunger & Stress invertiert)
    val Score1 = Color(0xFFEF4444)
    val Score2 = Color(0xFFF97316)
    val Score3 = Color(0xFFEAB308)
    val Score4 = Color(0xFF84CC16)
    val Score5 = Color(0xFF22C55E)

    // Quellen-Kennzeichnung (3.9 Quellen-Vorrang)
    val SourceManual = Color(0xFF2F80ED)
    val SourceHealthConnect = Color(0xFF38BDF8)
    val SourceXiaomiCsv = Color(0xFFFB923C)

    // Expliziter NULL-Zustand ("nicht vorhanden / nicht bestimmbar")
    val NullStateSurface = Color(0xFF232327)
    val NullStateText = Color(0xFF71717A)
}
