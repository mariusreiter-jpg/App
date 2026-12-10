# Fortschritt – Bodybuilding- & Biofeedback-Tracker

Stand: 10.12.2026

## Fertig

### Schritt 0 – Grundgerüst, Theme & Navigation
- `docs/SPEC.md` angelegt.
- `docs/FORTSCHRITT.md` angelegt.
- Zentrale Theme-Dateien (OLED-Schwarz `#000000`, zentrale Farben, Typografie, Abstände & Radien, Touch-Ziele ≥ 48 dp).
- Navigation mit 6 Zielen (`Heute`, `Training`, `Übungen`, `Verlauf`, `Import & Sync`, `Einstellungen`), 4 Haupt-Tabs unten + einhändiges „Mehr“-Sheet im unteren Drittel.
- `AndroidManifest.xml` explizit **ohne** `INTERNET`-Berechtigung angelegt.

### Schritt 1 – Design-Runde abgeschlossen & in `docs/SPEC.md` + `ui/theme` gespeichert
- Finale Design-Entscheidung in `docs/SPEC.md` Abschnitt 5 dokumentiert und fest in `ui/theme` (Web + Android `Color.kt`, `Theme.kt`, `Type.kt`, `Dimens.kt`) umgesetzt:
  - **Farbwelt:** Referenzbild-Farben auf OLED-Schwarz (`#000000`), Carbon-Karten (`#131A18`) mit grünem Rahmen (`#32583C`), Eingabefelder (`#222D29`) mit leuchtend grünem Fokus-Rahmen (`#46E01D`), Volt-Grün (`#4CFF1A`) als Primär-Akzent, Cyan (`#26C6DA`) & Orange (`#F59638`) als Sekundärfarben.
  - **Schrift:** `Outfit` (Display) + `DM Sans` (UI) + `IBM Plex Mono` (`tabular-nums`).
  - **Screen „Heute“ (Variante B):** Kompakte Dichte, Zahlen-Buttons 1–5 (sowohl **Hunger** als auch **Stress** invertiert: `1` grün = niedrig, `5` rot = hoch).
  - **Screen „Workout aktiv“ (Variante C):** Scroll-Rad (Walze) für Gewicht / Wdh. / RIR, ausklappbare Vorwoche (letzte 2 Einheiten), Pausentimer & Loggen-Aktion im unteren Drittel.
- Trainingsplan in `docs/SPEC.md` (Abschnitt 3.6 & Anhang B) korrigiert: **PULL A, PUSH A, LEGS A, PULL B, PUSH B, LEGS B** (statt Full Body) – und der Name jeder Trainingseinheit ist sowohl in „Heute“ als auch im aktiven Workout jederzeit frei anpassbar.
- Wiederverwendbare Bausteine in `ui/components` finalisiert (`AppCard`, `ScoreSelector`, `StepperControl`, `ScrollWheelPicker`, `SetRow`, `SourceIcon`).
- Temporäre Design-Spielwiese sauber abgelöst; **Heute** und **Training** laufen nun direkt im finalen Design mit Beispieldaten (noch keine Datenbank).

### Schritt 2 – Datenbank (Room / SQLite lokal, Migrationsstrategie, Startdaten & Debug-Screen)
- Vollständiges 15-Tabellen-Schema aus `docs/SPEC.md` Abschnitt 4 mit exakten Tabellen- und Spaltennamen, `PRAGMA foreign_keys = ON`, 3 Indizes (`idx_sets_setup`, `idx_workouts_date`, `idx_hrv_date`) und CHECK-Validierungen umgesetzt:
  - **Android Room:** Entities (`AppSettingsEntity`, `TrainingEntities`, `DailyAndImportEntities`), `SchemaValidators`, DAOs (`SettingsDao`, `TrainingDao`, `DailyTrackerDao`, `ImportDao`, `DatabaseDiagnosticsDao`), `DatabaseMigrations` (versioniert, **keine** Destructive Migration), `TrackerDatabase` & `DatabaseSeeder`.
  - **Web-Vorschau (lokales SQLite via `sql.js` + `IndexedDB`):** 1:1-Spiegelung in `src/data/db/{schema.ts, seed.ts, sqliteDatabase.ts}` ohne Cloud/Server.
- Idempotenter Erststart-Seed befüllt:
  - `app_settings`: **1** (Standard: `RIR`, `mmol/L`, `sheet`-Datumsformat, Auto-Rotation aus)
  - `muscle_groups`: **11** (Brust bis Bauch)
  - `exercises`: **55** (alle **30** Brust-Übungen aus Anhang A + **25** Plan-Übungen aus Anhang B; `Schräge Brustpresse` & `Flys Maschine` auf Stack/Pin bestätigt)
  - `programs`: **1** („Diät“, Start `15.05.2026`)
  - `workout_templates`: **6** (`Push A`, `Pull A`, `Beine A`, `Push B`, `Pull B`, `Beine B`)
  - `template_items`: **33** (alle Übungen aus Anhang B inkl. Top-Set/Backoff-Schema & Hinweisen)
  - `rotation_days`: **6** (`PULL A`, `PUSH A`, `LEGS A`, `PULL B`, `PUSH B`, `LEGS B` – reine, frei änderbare Startbeispiele)
  - `rotation_day_templates`: **6**
  - Leere Nutzertabellen: `machines` (0), `exercise_setups` (0), `daily_logs` (0), `workouts` (0), `workout_sets` (0), `import_batches` (0), `hrv_samples` (0).
- Kleiner **Datenbank-Debug-Screen** im Bereich **Einstellungen** eingebaut (`EinstellungenScreen.tsx` & `SettingsDebugScreen.kt`), der live `SELECT COUNT(*)` für alle 15 Tabellen sowie Schema-, Fremdschlüssel- und Seed-Prüfung zeigt. **Vom Nutzer freigegeben (10.12.2026).**

### Schritt 3 – Übungskatalog, Maschinen & Übungs-Setups (SPEC 3.1–3.5)
- **3-Tap-Übungskatalog (`Übungen → Katalog`):** Muskelgruppe → Bewegung → Equipment/Variante öffnet direkt die Übungsdetails & Setups; Übungen mit allen Merkmalen (Bewegung, Muskelgruppe, Equipment, Ladeart, Bankwinkel, Position, Kabelhöhe, Zusatz) anlegbar, bearbeitbar & archivierbar, inkl. live generiertem und frei überschreibbarem Anzeigenamen.
- **Maschinen (`Übungen → Maschinen`):** Anlegen, Bearbeiten & Löschen mit Ladeart, bedingtem Eingabemodus **Gesamt / Pro Seite** bei *Plate Loaded*, verstellbarer Cam, Baujahr mit explizitem **„Nicht vorhanden“**-Zustand (`NULL`) und maschinenspezifischen Feld-Sichtbarkeits-Overrides.
- **Übungs-Setups mit Versionierung (SPEC 3.2–3.4):** Alle optionalen Setup-Felder (`Cam-Setting`, `Sitzhöhe`, `Griffart`, `Griffhöhe`, `Griffbreite`, `Kabelzug`) nutzen den wiederverwendbaren Baustein `OptionalFieldInput` mit eindeutigem **„Nicht vorhanden / nicht bestimmbar“**-Zustand (`NULL` ≠ leer). Bilateral/Unilateral (Arm, Bein, eigene Labels) und `RIR`/`RPE`-Override pro Setup. Jede Änderung legt eine neue Version (`v+1`, aktiv) an; alle vorherigen Versionen bleiben archiviert erhalten und sind im **Versionsverlauf** sichtbar.
- **Einstellungen (SPEC 3.1):** Globale Standard-Metrik (`RIR` / `RPE`) und alle 10 Feld-Sichtbarkeitsschalter direkt in `app_settings` gespeichert (kaskadieren Global → Maschine → Setup); der freigegebene Datenbank-Debug-Bereich aus Schritt 2 bleibt darunter erhalten.
- **Direkter Parameter-Zugriff:** Sitzhöhe & alle Setup-Parameter direkt in jeder Übung (`Geräte-Parameter & Setups`) und direkt im aktiven Training (`TrainingScreen`) einsehbar und versioniert anpassbar.
- **Android-Spiegelung:** `TrainingDao`, `SettingsDao` und `TrainingCatalogRepository.kt` mit transaktionaler Setup-Versionierung ergänzt. **Vom Nutzer freigegeben (10.12.2026).**

### Schritt 4 – Trainingsplan & Workout-Logging (SPEC 3.6)
- **Frei kombinierbare Trainingstage (`TrainingScreen` + `DayBuilderSheet`):** Alle Trainingstage (`rotation_days`) lassen sich frei aus einem oder mehreren Blöcken (`workout_templates`, z. B. „Push Full Body A“ aus `Push A` + `Beine A`) zusammenstellen, umbenennen, neu sortieren oder löschen. Keine feste Rotation – der Tag wird direkt beim Start gewählt (inkl. freiem Workout ohne Vorlage).
- **Aktives Workout (`ActiveWorkoutView` im freigegebenen Design Variante C):** Übungen in Reihenfolge mit Zielsätzen, Wdh.-Bereich (inkl. `6–8 / 8–10` für Top-Set & Backoff), Pausenbereich, Hinweisen und externem Video-Link (inkl. URL-Bearbeitung).
- **Satz-Logging in SQLite (`workout_sets`):** Gewicht, Zusatzgewicht, Wdh., Partials, `RIR`/`RPE` (global + pro Setup), Satztyp (`Warmup`, `Feeder`, `Arbeitssatz`, `Top-Set`, `Backoff` mit automatischer Vorauswahl bei geteiltem Schema) sowie Seitenwahl (`Links` / `Rechts` / `Beidseitig`) bei unilateralen Setups. Direkter Inline-Editor für versionierte Geräte-Parameter (Sitzhöhe, Cam, Griff, Kabelzug) im laufenden Workout bleibt aktiv.
- **Vorwoche & Steigerungshinweis:** Ausklappbare Anzeige der **letzten 2 Einheiten** derselben Übung/desselben Setups direkt daneben; automatischer Hinweis **„Gewicht erhöhen“**, sobald alle Arbeitssätze das obere Ende des Ziel-Wdh.-Bereichs erreicht haben.
- **Pausentimer, Übung tauschen/hinzufügen & Abschluss (`ExercisePickerSheet`, `FinishWorkoutSheet`):** Einhändiger Pausentimer im unteren Drittel, 3-Tap-Auswahl zum Tauschen oder Hinzufügen von Übungen während der Session, Abschluss mit Bewertung `1–5` und Status/Freitext (`Progress`, `Regress` usw.).
- **Tageslog-Verknüpfung:** Beim Start jedes Workouts wird automatisch der passende Eintrag in `daily_logs` für das Datum gefunden oder angelegt und über `workouts.daily_log_id` verknüpft.
- **Android-Spiegelung:** `TrackerDaos.kt` & `WorkoutRepository.kt` mit flexiblen Trainingstagen, `daily_log_id`-Verknüpfung, Satz-Logging und Abschluss ergänzt. **Vom Nutzer freigegeben (10.12.2026).**

### Schritt 5 – Täglicher Tracker & Wochenansicht Fr–Do (SPEC 3.7, 3.9, 3.10)
- **Tagesansicht (`HeuteScreen` + `DailyTrackerView` in SQLite):** Vollständig nach der Tabellen-Gliederung aufgebaut: Körpergewicht & automatische, änderbare Wiegezeit; **Ernährung** (Hunger 1–5 invertiert, Heißhunger, Außerhalb-Plan, Verdauungsprobleme); **Aktivität** (Schritte, Cardio min, automatisch über `daily_log_id` verknüpftes Krafttraining + Schnellstart); **Schlaf** (Schlafdauer `std:min`, Schlafqualität 1–5, Schlafenszeit, Weckzeit); **Biofeedback** (Energie, Stimmung, Stress invertiert, Regeneration, Muskelkater Ja/Nein); **Biometrie** (Ruhepuls, HRV ms, Blutdruck `sys/dia`, Nüchternblutzucker in `mmol/L`).
- **Quellen-Tracking & Quellen-Vorrang (SPEC 3.9):** Jedes Feld merkt seine Quelle (`manual` / `health_connect` / `xiaomi_csv`) in `field_sources_json` und zeigt das passende `SourceIcon`. Die Service-Schicht (`applyAutomaticFieldUpdatesSync`) schützt manuelle Werte strikt vor Überschreibung und gibt Health Connect Vorrang vor Xiaomi-CSV. Über **„Auf Auto“** (`resetFieldToAutomatic`) lässt sich jedes manuell überschriebene Auto-Feld wieder auf automatisch zurücksetzen.
- **Wochenansicht Fr–Do ab Programmstart (`WeeklyOverviewView` + `weekAggregator.ts`):** 7 Tageszeilen (Fr–Do) mit Wochennummer ab `programs.start_date` (`15.05.2026` = Freitag) und hervorgehobener Zeile **Ø / Woche** nach allen Regeln aus SPEC 3.10 (Durchschnitte ohne leere Tage, Cardio als Summe, Krafttrainings- & Muskelkater-Tage als Anzahl, Schlafenszeit über Mitternacht richtig gemittelt `< 12:00` als `+24 h`). Antippen einer Zeile öffnet direkt den jeweiligen Tag.
- **Android-Spiegelung:** `DailyTrackerRepository.kt` mit automatischer Wiegezeit, Quellen-Vorrang, „Zurück auf automatisch“, Fr–Do-Wochenfenster und Mitternachts-Schlafenszeit-Mittelung ergänzt. **Vom Nutzer freigegeben (10.12.2026).**

### Schritt 6 – Export (.xlsx & .csv), Drag-&-Drop-Spalten & Teilen (SPEC 3.10)
- **25 Spalten exakt wie Tabelle in SPEC 3.10 (`exportColumns.ts`):** In **Einstellungen → Export-Spalten** per Drag & Drop (sowie einhändig mit `▲`/`▼`) umsortierbar und einzeln ausblendbar; persistent in `app_settings.export_columns_json`. Datumsformat umschaltbar (`Fr. 15/5/26` vs. `15.05.2026`, `app_settings.export_date_format`).
- **Excel (`.xlsx`) & deutsches CSV (`xlsxBuilder.ts` + `exportRepository.ts`):**
  - **Täglicher Tracker (`.xlsx`):** Echte OOXML-Mappe ohne schwere Abhängigkeiten mit beiden Reitern **„Täglich“** (flache Liste, 1 Zeile pro Tag) und **„Wochen“** (Wochenblöcke Fr–Do + hervorgehobene Zeile **DURCHSCHNITT** nach Regel 3.10). Dazu deutsches **CSV** (Semikolon `;`, Dezimalkomma `,`, UTF-8 BOM).
  - **Zweiter Export „Training“:** Eine Zeile pro geloggtem Satz (Datum, Trainingstag, Block, Übung, Setup-Version, Seite, Satztyp, Gewicht, Zusatzgewicht, Wdh., Partials, RIR/RPE, Tempo, Pause, Technik) als `.xlsx` und `.csv`.
- **Android-Spiegelung & Teilen über `FileProvider`:** `SimpleXlsxWriter.kt` (reines Kotlin + `java.util.zip.ZipOutputStream`, 0 Fremd-Bibliotheken, kein Apache-POI-Bloat), `ExportShareManager.kt`, `res/xml/file_paths.xml` und `FileProvider` in `AndroidManifest.xml` (weiterhin **keine** `INTERNET`-Berechtigung).
- **Beispieldateien erzeugt & geprüft:** Live-Vorschau & Download direkt in **Einstellungen → Export & Teilen** sowie geprüfte Beispieldateien unter `docs/beispiel-export/`. **Freigegeben (10.12.2026).**

### Schritt 7 – Xiaomi-CSV-Import (HRV, Ruhepuls, Schlaf) (SPEC 3.8)
- **Datei- & AES-ZIP-Unterstützung (`xiaomiCsvParser.ts` + `@zip.js/zip.js`):** Öffnet passwortgeschützte `.zip`-Exporte (AES) mit inline Passwortabfrage oder entpackte `.csv`-Dateien; erkennt die Zieldatei zuverlässig über die Endung `_hlth_center_fitness_data.csv`.
- **Zeilenweises Streaming & robuster RFC-4180 Quote-Parser (ohne `split(",")`):** Verarbeitet Dateien > 12 MB / > 100.000 Zeilen ohne Voll-Buffering, filtert sofort auf `sleep` und `resting_heart_rate`, nutzt `timezone` (Viertelstunden, Fallback `Europe/Berlin`), wählt `duration` (nicht `sleep_duration`), ermittelt Hauptschlaf = längste `duration` pro Aufwach-Datum, liest `avg_hrv` (Plausibilität 5–250 ms) ausschließlich aus dem Hauptschlaf, ignoriert `is_uncomplete = true` und ordnet `resting_heart_rate` per UTC-Datum (`date_time`) zu.
- **Vorschau, Duplikatschutz & Import-Protokoll (`xiaomiImportRepository.ts`, `ImportSyncScreen.tsx`):** Zeigt vor dem Speichern exakt „X Nächte gefunden, Y mit HRV, Z neu, W aktualisiert, V übersprungen“ inkl. Tagesliste; speichert erst nach Bestätigung transaktional in `import_batches` & `hrv_samples` (`UNIQUE(measured_at, source_key)`) und schreibt ausschließlich über `applyAutomaticFieldUpdatesSync` in `daily_logs` (manuelle Werte & Health Connect bleiben strikt geschützt).
- **Android-Spiegelung & Unit-Tests:** `XiaomiCsvImporter.kt` (mit `zip4j` & `BufferedReader.useLines`) sowie automatisierte Unit-Tests (`xiaomiCsvImport.test.ts`) direkt gegen die echte Beispieldatei `BEISPIEL_hlth_center_fitness_data.csv`. **Vom Nutzer freigegeben (10.12.2026).**

### Schritt 8 – Health Connect (SPEC 3.7)
- **Native Android-Integration (`androidx.health.connect:connect-client`):** `HealthConnectManager.kt`, `PermissionsRationaleActivity.kt`, `AndroidManifest.xml` (5 Leserechte `READ_STEPS`, `READ_SLEEP`, `READ_EXERCISE`, optional `READ_RESTING_HEART_RATE` & `READ_HEART_RATE_VARIABILITY`, `<queries>` für Health Connect & Mi Fitness, Pflicht-Datenschutz-Activity inkl. Android-14+ `ViewPermissionUsageActivity`-Alias, weiterhin **keine** `INTERNET`-Berechtigung) und `android/app/build.gradle.kts`.
- **Vordergrund-Sync beim App-Start & per Button:** `MainActivity.onStart()` bzw. „Jetzt synchronisieren“ im Screen **Import & Sync**, inkl. Pflicht-Hinweis **„Erst Mi Fitness öffnen und Band synchronisieren“** + Button zum Öffnen von Mi Fitness und Status-Anzeige (*Health Connect fehlt* / *Berechtigung fehlt* / *Letzter Sync*).
- **Aggregationsregeln & Einzel-Trainings (`healthConnectTypes.ts`, `healthConnectRepository.ts`, `CardioTypesSettingsSection.tsx`, `DailyTrackerView.tsx`):** Schritte = Tagessumme (`Europe/Berlin`), Schlaf = Hauptschlaf pro Aufwach-Datum, Cardio = Summe der in **Einstellungen → Health Connect · Cardio-Typen** angehakten Typen (Krafttraining standardmäßig abgewählt), alle einzelnen Band-Trainings in der Tagesansicht unter *Aktivität* sichtbar. Manuelle Werte werden niemals überschrieben; Änderungen der Cardio-Häkchen berechnen synchronisierte Tage ohne Überschreibung manueller Werte neu.
- **Unit-Tests:** `healthConnectSync.test.ts` prüft Tagessummen, Hauptschlaf vs. Nickerchen, Cardio-Filter + Neuberechnung, Einzel-Sessions, optionales RHR/HRV mit Plausibilitätsfilter und manuellen Überschreibschutz. **Vom Nutzer freigegeben (10.12.2026).**

### Schritt 9 – Backup (SQLite lokal) (SPEC 3.11) *(wartet auf OK)*
- **„Backup exportieren“ (`backupRepository.ts`, `BackupSettingsSection.tsx`, `DatabaseBackupManager.kt`):** Exportiert die komplette lokale SQLite-Datenbank als eigenständige `.db`-Datei (`eisen_biofeedback_backup_JJJJ-MM-TT_HHMM.db`) nach `PRAGMA wal_checkpoint(FULL)` über das Teilen-Menü (Android `FileProvider` + `cacheDir/backups`, Web Share API / lokaler Download, weiterhin **keine** `INTERNET`-Berechtigung).
- **Strenge Validierung vor dem Einspielen:** Prüft jede gewählte Datei isoliert vor jeglicher Änderung auf SQLite-3-Header, `PRAGMA quick_check`, `PRAGMA foreign_key_check`, kompatible Schema-Version, alle 15 App-Tabellen, Pflichtspalten sowie `app_settings (id = 1)`. Fremde, beschädigte oder inkompatible Dateien werden sauber abgelehnt, ohne die aktuellen Daten anzutasten.
- **„Backup einspielen“ mit Warnung, Bestätigung & App-Neustart:** Zeigt nach bestandener Prüfung den Backup-Inhalt (Tageslogs, Workouts, Sätze, Übungen, Setups, Gesamtzeilen), eine deutliche Überschreibungs-Warnung und eine Pflicht-Checkbox; erst danach wird die Datenbank atomar ersetzt (auf Android inkl. automatischem Rollback-Schutz) und die App sauber neu gestartet (`Intent.makeRestartActivityTask` / Reload).
- **Unit-Tests:** `backupRepository.test.ts` verifiziert gültiges App-Backup sowie Ablehnung von leeren, Nicht-SQLite-, Fremd-App-, Future-Schema-, unvollständigen und beschädigten Dateien.

---

## Offen

### Nächste Design-Mockups (erst Design-Freigabe, dann Logik)
- [ ] Mockups für die übrigen Kern-Screens im finalen Theme:
  - `Verlauf` (Progress je Übung/Setup, Wochenblöcke Fr–Do, Gewicht/HRV/Schlaf-Kurven)
  - `Import & Sync` (Health Connect Status + Xiaomi-CSV-Import mit Vorschau)
  - `Einstellungen` (Cardio-Typen, Export-Spalten per Drag & Drop, SQLite-Backup)

### Offene Fachfragen / [PRÜFEN] (siehe SPEC Abschnitt 6)
- [ ] Butterfly Kurzhanteln „Unten“: Bedeutung klären (lengthened partials?)
- [x] Anhang B Mapping Plan → Katalog (`Schräge Brustpresse`, `Flys Maschine`: als Stack/Pin bestätigt)
- [ ] Export: Einfüge-Modus mit Leerspalten für bestehendes Google Sheet ja/nein?
- [ ] Health Connect: Bestätigung, welche Typen Mi Fitness schreibt (Training/Cardio, Ruhepuls, HRV)
- [ ] Plate Loaded Standard: Gewicht gesamt oder pro Seite?
- [ ] Xiaomi-ZIP direkt in der App entschlüsseln (`zip4j`) oder nur entpackte CSV?
- [ ] Excel-Export (`.xlsx`) oder zunächst nur CSV?
- [ ] Weitere Muskelgruppen-Listen (Rücken, Schultern, Arme, Beine)

### Spätere Umsetzungsschritte (nach jeweiliger Design-Freigabe)
- [x] Schritt 2: Room-Datenbankschema (Bereiche A, B, C) + Seed-Daten + Debug-Screen in Einstellungen *(freigegeben)*
- [x] Schritt 3: Bereich A – Übungskatalog (3-Tap), Maschinen, versionierte Setups & globale/lokale Feld-Sichtbarkeit + RIR/RPE *(freigegeben)*
- [x] Schritt 4: Bereich A – Trainingspläne & aktives Workout-Logging *(freigegeben)*
- [x] Schritt 5: Bereich B – Daily Tracker (echte Logik, Quellen-Vorrang & Wochenansicht Fr–Do) *(freigegeben)*
- [x] Schritt 6: Export (.xlsx mit „Täglich“ + „Wochen“, deutsches CSV, Training-Export, Drag-&-Drop-Spalten & FileProvider) *(freigegeben)*
- [x] Schritt 7: Bereich C – Xiaomi-CSV-Import (AES-ZIP, Streaming-Parser, Vorschau, Protokoll & Unit-Tests auf `BEISPIEL_hlth_center_fitness_data.csv`) *(freigegeben)*
- [x] Schritt 8: Health Connect (`androidx.health.connect:connect-client`, 5 Leserechte, Datenschutz-Activity, Cardio-Filter, Einzel-Sessions & App-Start-Sync) *(freigegeben)*
- [x] Schritt 9: Lokales SQLite-Backup (Export über Teilen-Menü, strenge Validierung, Warnung + Bestätigung & App-Neustart) *(freigegeben)*
- [x] Schritt 10: Clean-Dark-OLED-Redesign (C24-inspiriert: rahmenlose Charcoal-Karten, schwebendes Glas-Dock, Fluted-Hero mit 4 Schnellaktionen) + echter SQLite-Verlauf-Screen (Biofeedback- & Kraft-Charts) *(wartet auf OK)*
