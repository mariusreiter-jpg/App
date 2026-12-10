package de.marius.tracker.ui.navigation

/**
 * Alle 6 Hauptziele für Schritt 0.
 * Die 4 täglichen Kernbereiche liegen direkt in der unteren Tab-Leiste;
 * Import & Sync sowie Einstellungen liegen im einhändigen „Mehr“-Sheet im unteren Drittel.
 */
enum class AppDestination(
    val route: String,
    val label: String,
    val areaLabel: String,
    val isPrimaryBottomTab: Boolean
) {
    HEUTE(
        route = "heute",
        label = "Heute",
        areaLabel = "Bereich B · Täglicher Tracker",
        isPrimaryBottomTab = true
    ),
    TRAINING(
        route = "training",
        label = "Training",
        areaLabel = "Bereich A · Aktives Workout & Plan",
        isPrimaryBottomTab = true
    ),
    UEBUNGEN(
        route = "uebungen",
        label = "Übungen",
        areaLabel = "Bereich A · Katalog, Maschinen & Setups",
        isPrimaryBottomTab = true
    ),
    VERLAUF(
        route = "verlauf",
        label = "Verlauf",
        areaLabel = "Bereich A & B · Fortschritt & Kurven",
        isPrimaryBottomTab = true
    ),
    IMPORT_SYNC(
        route = "import_sync",
        label = "Import & Sync",
        areaLabel = "Bereich C · Health Connect & Xiaomi-CSV",
        isPrimaryBottomTab = false
    ),
    EINSTELLUNGEN(
        route = "einstellungen",
        label = "Einstellungen",
        areaLabel = "Konfiguration · Felder, Export & Backup",
        isPrimaryBottomTab = false
    )
}
