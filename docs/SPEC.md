# TEIL C – Fachspezifikation (für docs/SPEC.md)

## 1. Rolle & Tech-Stack
Du bist Senior Android-Entwickler (Kotlin, Jetpack Compose, Room, Health Connect). Greenfield-Projekt, Architektur mit dem Nutzer abgestimmt.

| Bereich | Technik |
|---|---|
| UI | Kotlin + Jetpack Compose + Material 3, eigenes Dark Theme (OLED-Schwarz), Theme-Werte nur in ui/theme |
| Architektur | Single-Activity, ViewModels, Repository-Schicht je Bereich (A/B/C) |
| Datenbank | Room (SQLite) lokal, Migrationen versioniert |
| Health Connect | `androidx.health.connect:connect-client` direkt |
| CSV-Import | robuster CSV-Parser mit Quote-Handling (z. B. kotlin-csv oder Apache Commons CSV), JSON über `org.json` oder kotlinx.serialization |
| ZIP (optional) | zip4j für passwortgeschützte Xiaomi-ZIPs **[PRÜFEN]** |
| Excel-Export | schlanke .xlsx-Bibliothek, sonst CSV **[PRÜFEN]** |
| Dateien | Storage Access Framework (Öffnen), FileProvider + Sharesheet (Teilen) |
| Berechtigungen | Health-Connect-Leserechte. **Keine** INTERNET-Berechtigung |

**Design-Regel:** Kein Screen mit echter Logik ohne freigegebenes Design. Erst Beispieldaten im Emulator, dann OK, dann Logik.

## 2. Architektur: Strikte Datentrennung

* **Bereich A (Training):** Übungskatalog, Maschinen, Übungs-Setups, Trainingspläne, Workouts, Sätze.
* **Bereich B (Daily Tracker):** Körpergewicht, Ernährung, Aktivität, Schlaf, Biofeedback, Biometrie.
* **Bereich C (Import):** Rohdaten aus Xiaomi-CSV und Sync-Protokoll. Schreibt nur über eine definierte Service-Schicht in Bereich B.
* **Einzige Brücke A↔B:** `workouts.daily_log_id` → `daily_logs.id` (1:N). Trainingsbezeichnung, Bewertung (1–5) und Hinweise erscheinen automatisch im Daily-Tracker-Export.

---

## 3. Fachlogik

### 3.1 Konfigurierbare Felder (unverändert aus v1)

* Globale Standard-Schalter im Einstellungsmenü für sichtbare Felder (Baujahr, Cam-Setting, Sitzhöhe, Griffart, Griffhöhe, Griffbreite, Kabelzug, Tempo, Pausenzeit, Intensitätstechnik) und Standard-Metrik `RIR` oder `RPE`.
* Überschreibbar pro Maschine und pro Übungs-Setup (`field_overrides` JSON, `effort_type_override`).
* Sätze speichern `effort_type` + `effort_value` → Umschalten verfälscht nie historische Daten.

### 3.2 Optionale Felder mit NULL (unverändert)
`cam_setting`, `grip_height`, `grip_width`, `manufacture_year`, `seat_height`, `cable_specs` dürfen explizit NULL sein = „nicht vorhanden / nicht bestimmbar“. In der UI als eigener Zustand sichtbar (nicht „leer vergessen“).

### 3.3 Setup-Versionierung (unverändert)
Änderung an einem `exercise_setup` → alte Zeile `is_active = 0`, neue Zeile mit `version + 1`. Alte Workouts behalten ihr damaliges Setup.

### 3.4 Unilaterale Übungen (unverändert)
`bilateral` / `unilateral`; bei unilateral `arm` (Linker/Rechter Arm), `leg` (Linkes/Rechtes Bein) oder `custom` (eigene Labels).

### 3.5 Übungskatalog: Bewegung × Equipment × Variante
Die Übungsliste des Nutzers ist nach einem festen Muster aufgebaut, z. B.:
`Butterfly – Kabelzug – Sitzend – oben` / `Flachbankdrücken – Maschine – Plate Loaded` / `Kurzhantel – Schrägbankdrücken`.
Daraus wird ein **strukturierter Katalog** statt Freitext:

| Merkmal | Werte |
|---|---|
| Bewegung | Flachbankdrücken, Schrägbankdrücken, Negativbankdrücken, Butterfly, Incline Fly, Decline Fly, … (erweiterbar) |
| Muskelgruppe (primär) | Brust, Rücken, Schultern, Bizeps, Trizeps, Quadrizeps, Beinbeuger, Gesäß, Waden, Adduktoren, Bauch |
| Equipment | Kurzhantel, Langhantel, Maschine, Kabelzug, Multipresse, Körpergewicht |
| Ladeart | frei, Plate Loaded, Stack/Pin Loaded, Kabel |
| Bankwinkel | flach, schräg, negativ, NULL |
| Körperposition | sitzend, stehend, liegend, NULL |
| Kabelhöhe | oben, mitte, unten, NULL |
| Varianten-Zusatz | Freitext, z. B. „Unten“ **[PRÜFEN: was bedeutet „Unten“ bei Butterfly Kurzhanteln – Teilbewegung im unteren Bereich (lengthened partials)?]** |

* Anzeigename wird aus den Merkmalen generiert, ist aber überschreibbar.
* Filter in der UI: Muskelgruppe → Bewegung → Equipment → Variante (max. 3 Taps bis zur Übung).
* **Gewichtslogik je Ladeart:** Stack/Pin = Steckgewicht; Plate Loaded = aufgelegte Scheiben; Kurzhantel = Gewicht pro Hantel; Kabel = Steckgewicht am Kabelturm. Bei Plate Loaded pro Maschine einstellbar: Eingabe „gesamt“ oder „pro Seite“ (`plate_entry_mode`).
* Seed-Daten Brust: siehe Anhang A.

### 3.6 Trainingsplan & Rotation
Abgeleitet aus dem aktuellen Plan des Nutzers (Google Sheet, Reiter „Training A“ / „Training B“):

* **Programm/Phase:** z. B. „Diät“, Start 15.05.2026.
* **Blöcke:** Push A, Pull A, Beine A, Push B, Pull B, Beine B.
* **Pro Übung im Block:** Reihenfolge, Ziel-Sätze, Wiederholungsbereich (min–max), Pause (min–max), Anmerkungen/Ausführungshinweise, Video-Link.
* **Sonderformat Wiederholungen:** „6-8 / 8-10“ = 1. Satz Top-Set 6–8, 2. Satz Backoff 8–10 → wird pro Satz als `set_type` (`top_set` / `backoff`) mit eigenem Zielbereich hinterlegt.
* **Trainingstage (korrigiert am 10.12.2026):** Beispielplan besteht aus den 6 Einheiten **PULL A, PUSH A, LEGS A, PULL B, PUSH B, LEGS B** (nicht „Full Body“). Jeder Trainingstag bzw. jede Trainingseinheit kann vom Nutzer jederzeit frei benannt und umbenannt werden (`rotation_days.label` / `workouts.title`). Ein Trainingstag kann weiterhin frei aus Blöcken zusammengestellt werden – nichts fest verdrahten.
* **Rotation: aktuell keine feste Reihenfolge.** Der Nutzer wählt den Trainingstag beim Start frei. Die Tabellen `rotation_days` / `rotation_day_templates` bleiben, werden aber nur als Liste der Trainingstage genutzt (`day_index` = Sortierung). Eine automatische „Heute dran“-Logik ist optional und standardmäßig **aus** (Schalter in den Einstellungen für später).
* **Progressions-Hilfe (nur Hinweis, keine Automatik):** Beim Loggen werden die letzten 2 Einheiten derselben Übung/Setup angezeigt (entspricht den Spalten Woche 1/Woche 2 im Sheet). Erreichen alle Arbeitssätze das obere Ende des Wdh.-Bereichs → Hinweis „Gewicht erhöhen“.
* **Einmal-Import des bestehenden Plans** als JSON-Seed (Anhang B), keine Live-Verbindung zum Google Sheet.

### 3.7 Datenquellen Daily Tracker (Xiaomi Smart Band 11)

| Feld | Quelle | Weg |
|---|---|---|
| `steps` | Health Connect | `StepsRecord`, Tagessumme (lokales Datum) |
| `sleep_duration_minutes`, `bedtime`, `waketime` | Health Connect | `SleepSessionRecord`, Hauptschlaf der Nacht |
| `cardio_minutes` | Health Connect | `ExerciseSessionRecord` (am Band gestartete Trainings wie Radfahren, Crosstrainer, Laufen). Summe der Dauer aller Sessions mit Cardio-Typ, z. B. `BIKING`, `BIKING_STATIONARY`, `ELLIPTICAL`, `RUNNING`, `WALKING`, `ROWING_MACHINE`, `STAIR_CLIMBING` – Liste in den Einstellungen per Häkchen konfigurierbar. Krafttraining-Sessions zählen nicht. Zusätzlich die einzelnen Sessions (Typ, Start, Dauer) in der Tagesansicht anzeigen. **[PRÜFEN: Nutzer bestätigt, dass Mi Fitness „Training“ in Health Connect schreibt. Falls nein: Fallback manuell bzw. später aus Xiaomi-Export]** |
| `hrv_ms` | **Xiaomi-CSV-Import** (Key `sleep` → `avg_hrv`, siehe 3.8) | zusätzlich aus Health Connect lesen, falls vorhanden; sonst manuell |
| `resting_hr_bpm` | Health Connect `RestingHeartRateRecord`, falls vorhanden; sonst **Xiaomi-CSV** (Key `resting_heart_rate`) oder manuell | |
| Gewicht + Wiegezeit, Blutdruck, Blutzucker | **nur manuell** | |
| Alle Scores (Hunger, Schlafqualität, Energie, Stimmung, Stress, Erholung), Muskelkater, Texte | manuell | |

**Zuordnungsregel Nacht → Datum:** Schlaf und nächtliche HRV gehören zum **Datum des Aufwachens** (Session endet z. B. 06:30 am 11.12. → `log_date` 11.12.). Lokale Zeitzone Europe/Berlin.

**Health Connect – Regeln:**

* Berechtigungen: `READ_STEPS`, `READ_SLEEP`, `READ_EXERCISE`, optional `READ_RESTING_HEART_RATE`, `READ_HEART_RATE_VARIABILITY`.
* Sync im Vordergrund: beim App-Start und per Button „Jetzt synchronisieren“. Kein Hintergrund-Sync in v1.
* Mi Fitness schreibt nach Health Connect zuverlässig erst, wenn die Mi-Fitness-App geöffnet war. Im Sync-Screen Hinweis anzeigen: „Erst Mi Fitness öffnen und Band synchronisieren, dann hier synchronisieren“ (optional Button, der Mi Fitness öffnet).
* Health Connect gibt Daten von vor der ersten Berechtigung nur begrenzt rückwirkend her (ca. 30 Tage). Ersten Sync daher früh machen.
* Status sichtbar machen: Health Connect fehlt / Berechtigung fehlt / letzter Sync.

### 3.8 Xiaomi-CSV-Import (HRV, Ruhepuls, Schlaf) – geprüft am echten Export vom 10.12.2026
Export: account.xiaomi.com → Datenschutz → Meine Daten verwalten → Mi Fitness. ZIP mit AES-Passwort (Passwort kommt mit dem Download).
Dateinamen: `<JJJJMMTT>_<Konto-ID>_MiFitness_<tabelle>.csv` → Dateien **über die Endung** erkennen, nicht über den vollen Namen.

**Relevante Datei:** `..._hlth_center_fitness_data.csv` (ca. 12,5 MB, > 100.000 Zeilen)
Spalten: `Uid, Sid, Key, Time, Value, UpdateTime`. `Value` ist JSON mit Kommas und Anführungszeichen → robuster CSV-Parser mit Quote-Handling, **zeilenweise streamen**, nur benötigte Keys verarbeiten.

**WICHTIG – es gibt KEINEN Key „hrv“.** Die HRV steckt im Schlaf-Datensatz:

| Ziel-Feld | Key | Feld in `Value` | Regel |
|---|---|---|---|
| `hrv_ms` | `sleep` | `avg_hrv` (ms) | ein Wert pro Nacht; Zusatzfelder `hrv_median`, `min_hrv`, `max_hrv`, `hrv_lower_quantile`, `hrv_upper_quantile` mit in `hrv_samples` speichern (nur Anzeige) |
| `resting_hr_bpm` | `resting_heart_rate` | `bpm` | Datum = `date_time` als **UTC-Datum** (Wert ist 00:00 UTC) |
| `sleep_duration_minutes` | `sleep` | `duration` (Minuten) | **nicht** `sleep_duration` verwenden (enthält andere Werte) |
| `bedtime` / `waketime` | `sleep` | `bedtime` / `wake_up_time` (Unix-Sekunden) | in Lokalzeit umrechnen |
| (Info) | `sleep` | `sleep_deep_duration`, `sleep_light_duration`, `sleep_rem_duration`, `sleep_efficiency`, `avg_hr`, `avg_spo2` | optional in der Tagesansicht |

**Regeln Schlaf/HRV:**
* Zeitzone steht im Datensatz: `timezone` in Viertelstunden (4 = UTC+1, 8 = UTC+2). Lokalzeit = UTC + `timezone` × 15 min. Fehlt das Feld → Europe/Berlin.
* `log_date` = lokales Datum von `wake_up_time`.
* Mehrere `sleep`-Datensätze am selben Datum kommen vor (Nickerchen): **Hauptschlaf = längste `duration`**; HRV nur aus dem Hauptschlaf.
* Ältere Nächte (anderes Band, andere `Sid`) haben **kein** `avg_hrv` → HRV leer lassen, Schlaf trotzdem nutzbar.
* `is_uncomplete = true` → Nacht im Import-Protokoll markieren, nicht automatisch übernehmen.
* Plausibilitätsfilter HRV 5–250 ms.

**Weitere Dateien im ZIP (für später):** `..._hlth_center_sport_record.csv` (Spalten `Uid, Sid, Key, Time, Category, Value, UpdateTime`; Key = Sportart, `Value.duration` in Sekunden) → möglicher Fallback für Cardio, falls Health Connect keine Trainings liefert. `..._hlth_center_aggregated_fitness_data.csv` (Tageszusammenfassungen, Spalte `Tag` = z. B. `daily_report`) wird nicht benötigt.

**Ablauf:**
1. Nutzer wählt ZIP (Passwortabfrage, z. B. zip4j) oder die entpackte `..._hlth_center_fitness_data.csv`.
2. Parser liest nur `sleep` und `resting_heart_rate`.
3. Vorschau: „X Nächte gefunden, Y mit HRV, Z neu, W aktualisiert, V übersprungen“ → erst nach OK in `daily_logs` schreiben.
4. Duplikatschutz über (`Time`, `Key`); überlappende Exporte sind normal (Export enthält immer die komplette Historie).
5. Manuelle Werte nie überschreiben (3.9). Health-Connect-Werte haben Vorrang vor CSV, falls beide da sind.

**Testdaten:** pseudonymisierte Beispieldateien `BEISPIEL_hlth_center_fitness_data.csv` und `BEISPIEL_hlth_center_aggregated_fitness_data.csv` (IDs ersetzt, Zeiten um feste Anzahl Tage verschoben, Messwerte ±15 % verändert, Struktur echt). Unit-Tests darauf aufbauen.

### 3.9 Quellen-Vorrang (wichtig)

* **Manuell eingetragene Werte werden nie von einem Sync oder Import überschrieben.**
* Jede Feldquelle wird gemerkt (`manual` / `health_connect` / `xiaomi_csv`), UI zeigt ein kleines Quellen-Icon am Wert.
* Nutzer kann einen Wert „zurück auf automatisch“ setzen.

### 3.10 Export

* Excel (.xlsx) und CSV. CSV deutsch: Trennzeichen `;`, Dezimalkomma, Datum `TT.MM.JJJJ`.
* **Spaltenreihenfolge in den Einstellungen per Drag & Drop konfigurierbar** und ein-/ausblendbar.
* **Standard-Reihenfolge = Reiter „Täglicher Tracker“ im Google Sheet des Nutzers** (aus Screenshots übernommen, Stand 10.12.2026):

| # | Gruppe | Spaltenkopf (wie im Sheet) | DB-Feld | Format im Export |
|---|---|---|---|---|
| 1 | – | Datum | `log_date` | `Fr. 15/5/26` (wie Sheet) bzw. `TT.MM.JJJJ` – umschaltbar |
| 2 | – | Körpergewicht (kg) | `bodyweight_kg` | 104,4 |
| 3 | – | Zeit des Wiegens (std:min) | `weigh_in_time` | 6:38 |
| 4 | Ernährung | Hunger (Skala 1-5) | `hunger_score` | 1–5 |
| 5 | Ernährung | Heißhunger | `cravings_text` | Text, leer = „-“ |
| 6 | Ernährung | Außerhalb von Plan Mahlzeiten | `off_plan_meals_text` | Text, leer = „-“ |
| 7 | Ernährung | Irgendwelche Verdauungsprobleme? | `digestion_issues_text` | Text, leer = „-“ |
| 8 | Aktivität | Schritte | `steps` | 15964 |
| 9 | Aktivität | Cardio (min) | `cardio_minutes` | 20 |
| 10 | Aktivität | Was wurde trainiert? / Krafttraining | `workouts.title` | z. B. „Pull 2“ |
| 11 | Aktivität | Stärke und Leistung (Skala 1-5) | `workouts.strength_performance_rating` | 1–5 |
| 12 | Aktivität | Irgendwelche Hinweise zum Training? | `workouts.workout_notes` | z. B. Progress / Regress / Wiedereinstieg |
| 13 | Schlaf | Schlafdauer (std:min) | `sleep_duration_minutes` | 08:16 |
| 14 | Schlaf | Qualität (Schlaf-Score oder Skala 1-5) | `sleep_quality_score` | 1–5 |
| 15 | Schlaf | Schlafenszeit (std:min) | `bedtime` | 22:17 |
| 16 | Schlaf | Weckzeit (std:min) | `waketime` | 6:36 |
| 17 | Biofeedback | Energie (1-5) | `energy_score` | 1–5 |
| 18 | Biofeedback | Stimmung (1-5) | `mood_score` | 1–5 |
| 19 | Biofeedback | Stress (1-5) | `stress_score` | 1–5 |
| 20 | Biofeedback | Regeneration (1-5) | `recovery_score` | 1–5 |
| 21 | Biofeedback | Muskelkater (Ja/Nein) | `soreness` | Ja / Nein |
| 22 | Biometrie | Ruhepuls (bpm) | `resting_hr_bpm` | 55 |
| 23 | Biometrie | Herzfrequenzvariabilität (ms) | `hrv_ms` | 42 (ganzzahlig gerundet) |
| 24 | Biometrie | Blutdruck (mmHg) | `bp_systolic` + `bp_diastolic` | **eine Zelle** „122/72“ |
| 25 | Biometrie | Nüchternblutzucker (mmol/L) | `blood_glucose` | **Einheit mmol/L** (siehe Schema) |

* **Wochenblöcke wie im Sheet:** Programmwochen starten am Wochentag des Programmstarts (15.05.2026 = Freitag → Woche läuft Fr–Do). Wochennummer = volle Wochen seit Programmstart + 1. Export-Reiter „Wochen“ mit 7 Tageszeilen + Zeile **DURCHSCHNITT** je Woche; dazu Reiter „Täglich“ als flache Liste (eine Zeile pro Tag, gleiche Spalten).
* **Wochenzeile – Rechenregeln:**
  * Durchschnitt: Gewicht, Hunger, Schritte, Stärke/Leistung, Schlafdauer, Schlafqualität, Weckzeit, Energie, Stimmung, Stress, Regeneration, Ruhepuls, HRV, Blutzucker
  * Summe: Cardio (min)
  * Anzahl: Krafttrainings (Tage mit Workout), Muskelkater = Anzahl „Ja“-Tage
  * **Schlafenszeit über Mitternacht richtig mitteln** (Zeiten vor 12:00 als +24 h rechnen, dann mitteln). Im Google Sheet kommt hier aktuell z. B. „19:33“ heraus, weil 22:17 und 0:05 normal gemittelt werden.
  * Leere Tage zählen nicht mit (kein 0-Wert in den Durchschnitt).
* Darstellung in der App: dieselben Gruppen (Ernährung, Aktivität, Schlaf, Biofeedback, Biometrie) als Abschnitte der Tagesansicht, Scores farbig (1 rot → 5 grün; bei **Stress und Hunger** umgekehrt: 1 grün = niedrig, 5 rot = hoch).
* **[PRÜFEN: Soll der Export direkt in das bestehende Google Sheet einfügbar sein? Das Sheet hat ausgeblendete Spalten und Trennspalten (z. B. F–L, N, R, V, X, Z) – dann braucht es einen „Einfüge-Modus“ mit exakten Leerspalten. Standard bis zur Klärung: saubere Tabelle in gleicher Reihenfolge.]**
* Bei mehreren Workouts pro Tag: Titel mit „ + “ verbinden, Bewertung als Durchschnitt, Notizen mit „ | “.
* Zweiter Export „Training“: eine Zeile pro Satz (Datum, Block, Übung, Setup-Version, Seite, Satztyp, Gewicht, Wdh., Partials, RIR/RPE, Tempo, Pause, Technik).

### 3.11 Backup
Local-First heißt: Datenverlust bei Handywechsel vermeiden. Menüpunkt „Backup exportieren“ (SQLite-Datei über Share-Dialog) und „Backup einspielen“ (mit Warnung + Bestätigung).

---

## 4. Datenbankschema (SQL als Referenz – als Room-Entities umsetzen)

```sql
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS app_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    athlete_name TEXT DEFAULT '',
    default_effort_type TEXT NOT NULL DEFAULT 'RIR' CHECK (default_effort_type IN ('RIR', 'RPE')),
    field_config_json TEXT NOT NULL,
    export_columns_json TEXT DEFAULT NULL,        -- Reihenfolge + Sichtbarkeit Export
    cardio_exercise_types_json TEXT DEFAULT NULL, -- HC-Exercise-Typen, die als Cardio zählen
    design_overrides_json TEXT DEFAULT NULL,      -- optionale Nutzer-Anpassungen (z. B. Akzentfarbe)
    glucose_unit TEXT NOT NULL DEFAULT 'mmol/L' CHECK (glucose_unit IN ('mmol/L', 'mg/dL')), -- wie im Sheet
    export_date_format TEXT NOT NULL DEFAULT 'sheet' CHECK (export_date_format IN ('sheet', 'de'))   -- 'Fr. 15/5/26' oder 'TT.MM.JJJJ'
);

-- ===== BEREICH A: TRAINING =====

-- Muskelgruppen
CREATE TABLE IF NOT EXISTS muscle_groups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0
);

-- Übungskatalog
CREATE TABLE IF NOT EXISTS exercises (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    movement TEXT NOT NULL,                       -- z. B. 'Butterfly'
    primary_muscle_group_id INTEGER NOT NULL REFERENCES muscle_groups(id),
    equipment TEXT NOT NULL CHECK (equipment IN ('kurzhantel','langhantel','maschine','kabelzug','multipresse','koerpergewicht')),
    load_type TEXT NOT NULL CHECK (load_type IN ('frei','plate_loaded','stack_loaded','kabel')),
    bench_angle TEXT DEFAULT NULL CHECK (bench_angle IN ('flach','schraeg','negativ') OR bench_angle IS NULL),
    body_position TEXT DEFAULT NULL CHECK (body_position IN ('sitzend','stehend','liegend') OR body_position IS NULL),
    cable_height TEXT DEFAULT NULL CHECK (cable_height IN ('oben','mitte','unten') OR cable_height IS NULL),
    variant_note TEXT DEFAULT NULL,
    display_name TEXT DEFAULT NULL,               -- NULL = automatisch generieren
    is_archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS machines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    manufacturer TEXT DEFAULT NULL,
    manufacture_year INTEGER DEFAULT NULL,
    load_type TEXT DEFAULT NULL CHECK (load_type IN ('plate_loaded','stack_loaded','kabel') OR load_type IS NULL), --
    plate_entry_mode TEXT DEFAULT NULL CHECK (plate_entry_mode IN ('total','per_side') OR plate_entry_mode IS NULL), --
    has_adjustable_cam INTEGER DEFAULT 0,
    field_overrides TEXT DEFAULT NULL,
    notes TEXT DEFAULT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS exercise_setups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    exercise_id INTEGER NOT NULL REFERENCES exercises(id),          -- ersetzt exercise_name
    machine_id INTEGER REFERENCES machines(id) ON DELETE SET NULL,
    setup_label TEXT DEFAULT NULL,                                   -- z. B. 'Drax Vertical Presse Neutral'
    execution_type TEXT NOT NULL DEFAULT 'bilateral' CHECK (execution_type IN ('bilateral', 'unilateral')),
    unilateral_limb TEXT DEFAULT NULL CHECK (unilateral_limb IN ('arm', 'leg', 'custom') OR unilateral_limb IS NULL),
    custom_left_label TEXT DEFAULT NULL,
    custom_right_label TEXT DEFAULT NULL,
    effort_type_override TEXT DEFAULT NULL CHECK (effort_type_override IN ('RIR', 'RPE') OR effort_type_override IS NULL),
    field_overrides TEXT DEFAULT NULL,
    cam_setting TEXT DEFAULT NULL,
    seat_height TEXT DEFAULT NULL,
    grip_type TEXT DEFAULT NULL,
    grip_height TEXT DEFAULT NULL,
    grip_width TEXT DEFAULT NULL,
    cable_specs TEXT DEFAULT NULL,
    root_setup_id INTEGER DEFAULT NULL REFERENCES exercise_setups(id), -- verbindet alle Versionen eines Setups
    version INTEGER NOT NULL DEFAULT 1,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Trainingsplan
CREATE TABLE IF NOT EXISTS programs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,                 -- z. B. 'Diät'
    start_date TEXT NOT NULL,           -- ISO
    is_active INTEGER NOT NULL DEFAULT 1,
    notes TEXT DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS workout_templates (   -- Blöcke: Push A, Pull A, Beine A …
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    program_id INTEGER NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS template_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    template_id INTEGER NOT NULL REFERENCES workout_templates(id) ON DELETE CASCADE,
    item_order INTEGER NOT NULL,
    exercise_id INTEGER NOT NULL REFERENCES exercises(id),
    default_setup_id INTEGER DEFAULT NULL REFERENCES exercise_setups(id),
    target_sets INTEGER NOT NULL DEFAULT 2,
    rep_min INTEGER DEFAULT NULL,
    rep_max INTEGER DEFAULT NULL,
    set_scheme_json TEXT DEFAULT NULL,  -- z. B. [{"set_type":"top_set","rep_min":6,"rep_max":8},{"set_type":"backoff","rep_min":8,"rep_max":10}]
    rest_min_seconds INTEGER DEFAULT NULL,
    rest_max_seconds INTEGER DEFAULT NULL,
    cues TEXT DEFAULT NULL,             -- Anmerkungen/Ausführung
    video_url TEXT DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS rotation_days (       -- Reihenfolge der Trainingstage
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    program_id INTEGER NOT NULL REFERENCES programs(id) ON DELETE CASCADE,
    day_index INTEGER NOT NULL,
    label TEXT NOT NULL,                -- z. B. 'Push FB A' oder 'Pause'
    is_rest_day INTEGER NOT NULL DEFAULT 0,
    UNIQUE (program_id, day_index)
);

CREATE TABLE IF NOT EXISTS rotation_day_templates ( -- ein Tag kann mehrere Blöcke haben
    rotation_day_id INTEGER NOT NULL REFERENCES rotation_days(id) ON DELETE CASCADE,
    template_id INTEGER NOT NULL REFERENCES workout_templates(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (rotation_day_id, template_id)
);

-- ===== BEREICH B: DAILY TRACKER =====
CREATE TABLE IF NOT EXISTS daily_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    log_date TEXT NOT NULL UNIQUE,
    bodyweight_kg REAL DEFAULT NULL,
    weigh_in_time TEXT DEFAULT NULL,
    hunger_score INTEGER DEFAULT NULL CHECK (hunger_score BETWEEN 1 AND 5 OR hunger_score IS NULL),
    cravings_text TEXT DEFAULT NULL,
    off_plan_meals_text TEXT DEFAULT NULL,
    digestion_issues_text TEXT DEFAULT NULL,
    steps INTEGER DEFAULT NULL,                    -- HC
    cardio_minutes INTEGER DEFAULT NULL,           -- HC [PRÜFEN]
    sleep_duration_minutes INTEGER DEFAULT NULL,   -- HC
    sleep_quality_score INTEGER DEFAULT NULL CHECK (sleep_quality_score BETWEEN 1 AND 5 OR sleep_quality_score IS NULL),
    bedtime TEXT DEFAULT NULL,                     -- HC
    waketime TEXT DEFAULT NULL,                    -- HC
    energy_score INTEGER DEFAULT NULL CHECK (energy_score BETWEEN 1 AND 5 OR energy_score IS NULL),
    mood_score INTEGER DEFAULT NULL CHECK (mood_score BETWEEN 1 AND 5 OR mood_score IS NULL),
    stress_score INTEGER DEFAULT NULL CHECK (stress_score BETWEEN 1 AND 5 OR stress_score IS NULL),
    recovery_score INTEGER DEFAULT NULL CHECK (recovery_score BETWEEN 1 AND 5 OR recovery_score IS NULL),
    soreness TEXT DEFAULT NULL CHECK (soreness IN ('Ja', 'Nein') OR soreness IS NULL),
    resting_hr_bpm INTEGER DEFAULT NULL,           -- HC [PRÜFEN] / manuell
    hrv_ms REAL DEFAULT NULL,                      -- Xiaomi-CSV (Tagesdurchschnitt)
    bp_systolic INTEGER DEFAULT NULL,              -- manuell
    bp_diastolic INTEGER DEFAULT NULL,             -- manuell
    blood_glucose REAL DEFAULT NULL,               -- manuell, nüchtern; Einheit aus app_settings.glucose_unit
    field_sources_json TEXT DEFAULT NULL,          -- {"steps":"health_connect","hrv_ms":"xiaomi_csv","resting_hr_bpm":"manual"}
    hc_last_synced_at TEXT DEFAULT NULL
);

-- ===== BRÜCKE A ↔ B =====
CREATE TABLE IF NOT EXISTS workouts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    daily_log_id INTEGER NOT NULL REFERENCES daily_logs(id) ON DELETE CASCADE,
    rotation_day_id INTEGER DEFAULT NULL REFERENCES rotation_days(id) ON DELETE SET NULL, --
    workout_date TEXT NOT NULL,
    title TEXT NOT NULL,
    strength_performance_rating INTEGER DEFAULT NULL CHECK (strength_performance_rating BETWEEN 1 AND 5 OR strength_performance_rating IS NULL),
    workout_notes TEXT DEFAULT NULL,
    started_at TEXT DEFAULT NULL,
    finished_at TEXT DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS workout_sets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    workout_id INTEGER NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
    setup_id INTEGER NOT NULL REFERENCES exercise_setups(id),
    template_item_id INTEGER DEFAULT NULL REFERENCES template_items(id) ON DELETE SET NULL, --
    set_order INTEGER NOT NULL,
    side TEXT NOT NULL DEFAULT 'both' CHECK (side IN ('both', 'left', 'right')),
    set_type TEXT NOT NULL DEFAULT 'working' CHECK (set_type IN ('warmup', 'feeder', 'working', 'top_set', 'backoff')),
    load_kg REAL NOT NULL DEFAULT 0,          -- umbenannt aus pin_weight_kg; Bedeutung je Ladeart (3.5)
    added_weight_kg REAL NOT NULL DEFAULT 0,
    reps_full INTEGER NOT NULL,
    reps_partials INTEGER NOT NULL DEFAULT 0,
    effort_type TEXT NOT NULL DEFAULT 'RIR' CHECK (effort_type IN ('RIR', 'RPE')),
    effort_value REAL DEFAULT NULL,
    tempo TEXT DEFAULT NULL,
    rest_seconds INTEGER DEFAULT NULL,
    intensity_technique TEXT DEFAULT NULL
);

-- ===== BEREICH C: IMPORT =====
CREATE TABLE IF NOT EXISTS import_batches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source TEXT NOT NULL CHECK (source IN ('xiaomi_csv', 'health_connect')),
    file_name TEXT DEFAULT NULL,
    imported_at TEXT DEFAULT CURRENT_TIMESTAMP,
    date_from TEXT DEFAULT NULL,
    date_to TEXT DEFAULT NULL,
    rows_total INTEGER DEFAULT 0,
    rows_used INTEGER DEFAULT 0,
    rows_rejected INTEGER DEFAULT 0,
    report_json TEXT DEFAULT NULL
);

CREATE TABLE IF NOT EXISTS hrv_samples (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    batch_id INTEGER NOT NULL REFERENCES import_batches(id) ON DELETE CASCADE,
    measured_at TEXT NOT NULL,          -- ISO lokal
    log_date TEXT NOT NULL,             -- Datum des Aufwachens
    source_key TEXT NOT NULL,           -- Xiaomi 'Key'
    hrv_ms REAL NOT NULL,
    UNIQUE (measured_at, source_key)
);

CREATE INDEX IF NOT EXISTS idx_sets_setup ON workout_sets(setup_id);
CREATE INDEX IF NOT EXISTS idx_workouts_date ON workouts(workout_date);
CREATE INDEX IF NOT EXISTS idx_hrv_date ON hrv_samples(log_date);
```

---

## 5. Design – Vorgaben & Entscheidungen des Nutzers

**Feste Basis:** OLED-Schwarz (#000) als Hintergrund, einhändige Bedienung (wichtige Aktionen im unteren Drittel), Touch-Ziele ≥ 48 px, große Zahlen beim Satz-Logging, gut lesbar mit verschwitzten Händen/im Gym-Licht.

**Kern-Screens für die Mockup-Runde (je 2–3 Varianten):**

1. **Heute** – Tageskarte: Gewicht, Scores, Sync-Status, gewählter Trainingstag
2. **Workout aktiv** – Satz-Logging mit Vorwoche, Zielbereich, Pausentimer
3. **Übung wählen** – Filter Muskelgruppe → Bewegung → Equipment → Variante
4. **Setup / Maschine** – Einstellungen inkl. „nicht vorhanden“-Zustand, Versionen
5. **Verlauf** – Progress pro Übung, Gewicht/HRV/Schlaf-Kurven
6. **Import & Sync** – Health Connect Status, CSV-Import mit Vorschau
7. **Einstellungen** – Feld-Schalter, RIR/RPE, Export-Spalten

**Festgelegte Design-Entscheidungen des Nutzers (Stand 10.12.2026, Schritt 1 abgeschlossen):**

| Thema | Entscheidung |
|---|---|
| Farbwelt & Akzent | Orientiert am Referenzbild auf OLED-Schwarz (`#000000`): Carbon-Karten (`#131A18`) mit feinem grünen Rahmen (`#32583C`), Eingabefelder (`#222D29`) mit leuchtend grünem Fokus-Rahmen (`#46E01D`), Primär-Akzent Volt-Grün (`#4CFF1A`, dunkler Text `#051104` auf grünen CTAs), Sekundär-Akzente Cyan (`#26C6DA`, z. B. Health Connect) & Orange (`#F59638`, z. B. Xiaomi-CSV / Hinweise) |
| Schrift | `Outfit` (Display/Überschriften) + `DM Sans` (UI-Text) + `IBM Plex Mono` / `JetBrains Mono` (`tabular-nums` für alle Messwerte & Zahlen) |
| Navigation | Kombi: 4 Haupt-Tabs unten (`Heute`, `Training`, `Übungen`, `Verlauf`) + einhändiges „Mehr“-Sheet im unteren Drittel (`Import & Sync`, `Einstellungen`), alle Touch-Ziele ≥ 48 dp |
| Screen „Heute“ | **Kompakte Dichte** (wie Variante B), **Zahlen-Buttons 1–5** für Scores (1 Rot → 5 Grün, Stress invertiert), Trainingstag frei wählbar und direkt umbenennbar |
| Screen „Workout aktiv“ | **Scroll-Rad (Walze)** für Gewicht / Wdh. / RIR (wie Variante C), **Vorwoche ausklappbar** (letzte 2 Einheiten), Pausentimer & Loggen-Button im unteren Drittel, Trainingsname direkt anpassbar |

---

## 6. Offene Punkte (beim Nutzer klären, nicht raten)

1. ~~Rotation~~ – geklärt: FB = Full Body, aktuell keine feste Rotation, Trainingstage frei wählbar.
2. Butterfly Kurzhanteln „Unten“: was ist gemeint?
3. ~~Mapping Plan → Katalog (Anhang B, markierte Zeilen)~~ – geklärt (10.12.2026): *Schräge Brustpresse* & *Flys Maschine* sind **Stack/Pin**.
4. ~~Kopfzeile „Täglicher Tracker“~~ – übernommen (3.10). Offen nur noch: Export direkt einfügbar ins bestehende Google Sheet (mit Leerspalten) ja/nein?
5. <del>Echte Xiaomi-CSV</del> – erledigt: Struktur geprüft (3.8), ZIP ist passwortgeschützt, Beispieldateien liegen vor.
6. Welche Datentypen Mi Fitness in Health Connect schreibt (Training? Ruhepuls? HRV?) – Nutzer prüft unter Mi Fitness → „Gesundheit, Fitness und Wellness“ (Berechtigung ist zugelassen).
7. Plate Loaded: Gewicht gesamt oder pro Seite eintragen?
8. Xiaomi-ZIP direkt in der App öffnen (zip4j) oder nur CSV?
9. Weitere Muskelgruppen-Listen (Rücken, Schultern, Arme, Beine) folgen vom Nutzer.

---

## Anhang A – Seed Übungskatalog Brust (aus Nutzer-Liste, bereinigt)
Bereinigt: Tippfehler „Negativbänkerücken“ → Negativbankdrücken; „Butterfly – Kabelzug – Stehend – unten“ stand doppelt → 1×. Ergebnis: 30 Übungen.

| # | Bewegung | Equipment | Ladeart | Bank | Position | Kabel | Zusatz |
|---|---|---|---|---|---|---|---|
| 1 | Schrägbankdrücken | Kurzhantel | frei | schräg | liegend | | |
| 2 | Flachbankdrücken | Kurzhantel | frei | flach | liegend | | |
| 3 | Negativbankdrücken | Kurzhantel | frei | negativ | liegend | | |
| 4 | Schrägbankdrücken | Langhantel | frei | schräg | liegend | | |
| 5 | Flachbankdrücken | Langhantel | frei | flach | liegend | | |
| 6 | Negativbankdrücken | Langhantel | frei | negativ | liegend | | |
| 7 | Flachbankdrücken | Maschine | Plate Loaded | flach | | | |
| 8 | Schrägbankdrücken | Maschine | Plate Loaded | schräg | | | |
| 9 | Negativbankdrücken | Maschine | Plate Loaded | negativ | | | |
| 10 | Flachbankdrücken | Maschine | Stack/Pin | flach | | | |
| 11 | Schrägbankdrücken | Maschine | Stack/Pin | schräg | | | |
| 12 | Negativbankdrücken | Maschine | Stack/Pin | negativ | | | |
| 13 | Butterfly | Kabelzug | Kabel | | sitzend | oben | |
| 14 | Butterfly | Kabelzug | Kabel | | sitzend | mitte | |
| 15 | Butterfly | Kabelzug | Kabel | | sitzend | unten | |
| 16 | Butterfly | Kabelzug | Kabel | | stehend | oben | |
| 17 | Butterfly | Kabelzug | Kabel | | stehend | mitte | |
| 18 | Butterfly | Kabelzug | Kabel | | stehend | unten | |
| 19 | Butterfly | Maschine | Stack/Pin | | | | |
| 20 | Butterfly | Maschine | Plate Loaded | | | | |
| 21 | Incline Fly | Maschine | Stack/Pin | | | | |
| 22 | Incline Fly | Maschine | Plate Loaded | | | | |
| 23 | Decline Fly | Maschine | Stack/Pin | | | | |
| 24 | Decline Fly | Maschine | Plate Loaded | | | | |
| 25 | Butterfly | Kurzhantel | frei | schräg | liegend | | Unten [PRÜFEN] |
| 26 | Butterfly | Kurzhantel | frei | flach | liegend | | Unten [PRÜFEN] |
| 27 | Butterfly | Kurzhantel | frei | negativ | liegend | | Unten [PRÜFEN] |
| 28 | Butterfly | Kurzhantel | frei | schräg | liegend | | |
| 29 | Butterfly | Kurzhantel | frei | flach | liegend | | |
| 30 | Butterfly | Kurzhantel | frei | negativ | liegend | | |

## Anhang B – Seed Trainingsplan (Programm „Diät“, Start 15.05.2026)
Trainingstage: **PULL A, PUSH A, LEGS A, PULL B, PUSH B, LEGS B** (jederzeit frei umbenennbar). Keine feste Rotation; welche Blöcke zu welchem Tag gehören, stellt der Nutzer in der App ein.
Pausen „1-2min“ → `rest_min_seconds` 60 / `rest_max_seconds` 120. Leere Pause = NULL.

**Push A**

| # | Übung (Sheet) | Sätze | Wdh. | Pause | Hinweis | Katalog-Mapping |
|---|---|---|---|---|---|---|
| 1 | Seitheben am Kabel einarmig | 3 | 10-12 | 1-2 min | Kabel auf Hüfthöhe einstellen · Video | Schultern, unilateral arm |
| 2 | Schräge Brustpresse | 2 | 8-10 | 2-3 min | Oberarm zur Körpermitte führen // Kein Hohlkreuz // Brustbein aufrecht halten | Schrägbankdrücken Maschine (Stack/Pin, bestätigt) |
| 3 | Flys Maschine | 2 | 10-12 | 1-2 min | Oberarm in die Brust drücken, Arme in der Kontraktion ausstrecken | Butterfly Maschine (Stack/Pin, bestätigt) |
| 4 | Dips Maschine | 2 | 8-10 | 2-3 min | | neu anlegen (Brust/Trizeps) |
| 5 | Trizepsdrücken am Kabel einarmig | 2 | 10-12 | 1-2 min | Oberarm neutral neben dem Körper // nur Unterarm bewegt sich · Video | Trizeps, unilateral arm |
| 6 | Crunches am Kabel | 2 | 10-12 | 1-2 min | Bauch fest anspannen & einziehen // Beugung in der LWS, nicht im Hüftgelenk | Bauch |

**Pull A**

| # | Übung | Sätze | Wdh. | Pause | Hinweis |
|---|---|---|---|---|---|
| 1 | Preacher Curls | 2 | 8-10 | 1-2 min | Ellenbogen auf Höhe des Drehgelenks der Maschine |
| 2 | Klimmzüge in Klimmzugstation | 2 | 8-10 | 2-3 min | |
| 3 | Illiac Lat Pulldown | 2 | 8-10 | 2-3 min | Schulterblätter fixiert in neutraler Position // Ellenbogen Richtung Hüfte · Video |
| 4 | T Bar Rudern | 2 | 8-10 | 2-3 min | Voller Stretch & Kontraktion // Arme 60-90° abspreizen // Fest am Polster · Video |
| 5 | Reverse Pec Deck | 2 | 10-12 | 1-2 min | Faust in die Wand drücken, Schulter runter, wie Brustschwimmen nach außen |

**Beine A**

| # | Übung | Sätze | Wdh. | Pause | Hinweis |
|---|---|---|---|---|---|
| 1 | Wadenheben Beinpresse | 2 | 6-8 | 1-2 min | |
| 2 | Beinbeuger liegend | 2 | 10-12 | 2-3 min | |
| 3 | Adduktor | 1 | 10-12 | – | |
| 4 | Beinstrecker | 2 | 10-12 | 1-2 min | |
| 5 | Hackenschmidt | 2 | 6-10 | 3-4 min | Schulterbreiter Stand // Füße leicht nach außen // so tief wie möglich, Fersen bleiben auf der Plattform |
| 6 | Hip Thrust | 2 | 8-10 | 2-3 min | |

**Push B**

| # | Übung | Sätze | Wdh. | Pause | Hinweis |
|---|---|---|---|---|---|
| 1 | Seitheben Maschine | 2 | 8-10 | 1-2 min | Ellenbogen bis Schulterhöhe heben |
| 2 | Drax Vertical Presse Neutral | 2 | 6-8 / 8-10 (Top + Backoff) | 3-4 min | Oberarm zur Körpermitte // Kein Hohlkreuz // Brustbein aufrecht |
| 3 | Schulterdrücken Multipresse | 2 | 8-10 | 2-3 min | Bank NICHT auf 90° einstellen, Ellenbogen unter der Stange |
| 4 | Flys Maschine | 1 | 8-10 | – | Oberarm in die Brust drücken, Arme in der Kontraktion ausstrecken |
| 5 | Trizepsdrücken am Kabel sitzend mit DaisyChains | 2 | 10-12 | 1-2 min | |
| 6 | Crunches Maschine | 2 | 10-12 | 1-2 min | |

**Pull B**

| # | Übung | Sätze | Wdh. | Pause | Hinweis |
|---|---|---|---|---|---|
| 1 | Curls am Kabel 2 | 2 | 8-10 | 1-2 min | Rücken zum Kabel · Video |
| 2 | Drax Latpulldown einarmig | 2 | 8-10 | 2-3 min | Schulterblätter fixiert in neutraler Position // Ellenbogen Richtung Hüfte |
| 3 | Einarmig Rudern Maschine | 2 | 8-10 | 2-3 min | Eng am Körper, kein Hohlkreuz, Ellenbogen nicht hinter den Körper |
| 4 | Breites Rudern Maschine | 2 | 8-10 | 2-3 min | Voller Stretch & Kontraktion // Arme 60-90° abspreizen // Fest am Polster |
| 5 | Reverse Pec Deck | 1 | 10-12 | – | wie Pull A |

**Beine B**

| # | Übung | Sätze | Wdh. | Pause | Hinweis |
|---|---|---|---|---|---|
| 1 | Wadenheben Beinpresse | 2 | 6-8 / 8-10 (Top + Backoff) | 1-2 min | |
| 2 | Beinbeuger liegend | 2 | 8-10 | 2-3 min | |
| 3 | Gestrecktes Kreuzheben | 2 | 8-10 | 2-3 min | Knie sind durchgestreckt · Video |
| 4 | Beinstrecker | 2 | 10-12 | 1-2 min | |
| 5 | Beinpresse | 2 | 10-12 | 3-4 min | Schulterbreiter Stand // Füße leicht nach außen // so tief wie möglich, Fersen bleiben auf der Plattform |

Video-Links: im Sheet hinterlegt, URLs beim Nutzer abfragen bzw. beim Import aus dem Sheet übernehmen.
Historische Satzwerte (Woche 1/2) werden **nicht** automatisch übernommen – optionaler Einmal-Import später.

## Anhang C – Beispieldatei BEISPIEL_hlth_center_fitness_data.csv (pseudonymisiert)
IDs ersetzt, alle Zeiten um eine feste Anzahl Tage verschoben, Messwerte ±15 % verändert, Schlafphasen (`items`) gekürzt. Struktur, Feldnamen und Datentypen sind echt.

```
Uid,Sid,Key,Time,Value,UpdateTime
1000000001,SID_1,heart_rate,1738574400,"{""time"":1738574400,""bpm"":83,""type"":0}",1738574625
1000000001,SID_1,heart_rate,1738574520,"{""time"":1738574520,""bpm"":85,""type"":0}",1738574625
1000000001,SID_1,resting_heart_rate,1738368000,"{""bpm"":60,""date_time"":1738368000}",1738435344
1000000001,SID_1,resting_heart_rate,1738454400,"{""bpm"":61,""date_time"":1738454400}",1738486737
1000000001,SID_1,resting_heart_rate,1738540800,"{""bpm"":57,""date_time"":1738540800}",1738574625
1000000001,SID_1,sleep,1681018920,"{""avg_hr"":70,""avg_spo2"":87,""bedtime"":1680990240,""sleep_deep_duration"":161,""device_bedtime"":1680990240,""device_wake_up_time"":1681018920,""sleep_light_duration"":185,""max_hr"":105,""max_spo2"":99,""min_hr"":50,""min_spo2"":81,""protoTime"":1681018920,""sleep_rem_duration"":111,""duration"":484,""items"":[{""end_time"":1680991263,""state"":3,""start_time"":1680990240},{""end_time"":1680993543,""state"":2,""start_time"":1680991263},{""end_time"":1680996183,""state"":4,""start_time"":1680993543}],""timezone"":4,""version"":2,""awake_count"":1,""sleep_awake_duration"":2,""wake_up_time"":1681018920}",1681104998
1000000001,SID_1,sleep,1738297440,"{""avg_breath"":20,""avg_hr"":50,""avg_hrv"":48,""avg_spo2"":106,""bedtime"":1738274040,""sleep_deep_duration"":71,""device_bedtime"":1738274040,""device_wake_up_time"":1738297440,""sleep_duration"":787,""bed_timestamp"":1738273140,""hrv_analysis_timestamp"":1738297260,""hrv_base_max"":0,""hrv_base_min"":0,""hrv_lower_quantile"":30,""hrv_median"":52,""hrv_std"":0,""hrv_upper_quantile"":66,""is_uncomplete"":false,""out_bed_timestamp"":1738297440,""sleep_light_duration"":264,""bed_duration"":27489,""max_hr"":63,""max_hrv"":66,""max_spo2"":93,""min_hr"":47,""min_hrv"":26,""min_spo2"":94,""protoTime"":1738297440,""sleep_rem_duration"":73,""duration"":374,""sleep_efficiency"":82,""items"":[{""end_time"":1738275420,""state"":3,""start_time"":1738274040},{""end_time"":1738275540,""state"":2,""start_time"":1738275420},{""end_time"":1738275900,""state"":3,""start_time"":1738275540}],""sleep_algorithm_version"":1,""timezone"":4,""version"":6,""awake_count"":2,""sleep_awake_duration"":4,""wake_up_time"":1738297440}",1738301103
1000000001,SID_1,sleep,1738389900,"{""avg_breath"":20,""avg_hr"":54,""avg_hrv"":54,""avg_spo2"":83,""bedtime"":1738359840,""sleep_deep_duration"":69,""device_bedtime"":1738359840,""device_wake_up_time"":1738389900,""sleep_duration"":709,""bed_timestamp"":1738359120,""hrv_analysis_timestamp"":1738389660,""hrv_base_max"":0,""hrv_base_min"":0,""hrv_lower_quantile"":34,""hrv_median"":44,""hrv_std"":0,""hrv_upper_quantile"":54,""is_uncomplete"":false,""out_bed_timestamp"":1738389900,""sleep_light_duration"":278,""bed_duration"":33915,""max_hr"":74,""max_hrv"":82,""max_spo2"":90,""min_hr"":57,""min_hrv"":24,""min_spo2"":82,""protoTime"":1738389900,""sleep_rem_duration"":131,""duration"":434,""sleep_efficiency"":102,""items"":[{""end_time"":1738361100,""state"":3,""start_time"":1738359840},{""end_time"":1738361580,""state"":2,""start_time"":1738361100},{""end_time"":1738366800,""state"":3,""start_time"":1738361580}],""sleep_algorithm_version"":1,""timezone"":4,""version"":6,""awake_count"":2,""sleep_awake_duration"":4,""wake_up_time"":1738389900}",1738393562
1000000001,SID_1,sleep,1738475220,"{""avg_breath"":20,""avg_hr"":70,""avg_hrv"":44,""avg_spo2"":107,""bedtime"":1738449660,""sleep_deep_duration"":65,""device_bedtime"":1738449660,""device_wake_up_time"":1738475220,""sleep_duration"":423,""bed_timestamp"":1738449240,""hrv_analysis_timestamp"":1738474860,""hrv_base_max"":0,""hrv_base_min"":0,""hrv_lower_quantile"":27,""hrv_median"":41,""hrv_std"":0,""hrv_upper_quantile"":71,""is_uncomplete"":false,""out_bed_timestamp"":1738475220,""sleep_light_duration"":269,""bed_duration"":23263,""max_hr"":65,""max_hrv"":92,""max_spo2"":108,""min_hr"":50,""min_hrv"":27,""min_spo2"":108,""protoTime"":1738475220,""sleep_rem_duration"":58,""duration"":405,""sleep_efficiency"":85,""items"":[{""end_time"":1738455600,""state"":3,""start_time"":1738449660},{""end_time"":1738457400,""state"":2,""start_time"":1738455600},{""end_time"":1738458540,""state"":3,""start_time"":1738457400}],""sleep_algorithm_version"":1,""timezone"":4,""version"":6,""awake_count"":3,""sleep_awake_duration"":8,""wake_up_time"":1738475220}",1738478883
1000000001,SID_1,sleep,1738563480,"{""avg_breath"":19,""avg_hr"":51,""avg_hrv"":61,""avg_spo2"":103,""bedtime"":1738538520,""sleep_deep_duration"":67,""device_bedtime"":1738538520,""device_wake_up_time"":1738563480,""sleep_duration"":481,""bed_timestamp"":1738538100,""hrv_analysis_timestamp"":1738561260,""hrv_base_max"":0,""hrv_base_min"":0,""hrv_lower_quantile"":32,""hrv_median"":65,""hrv_std"":0,""hrv_upper_quantile"":64,""is_uncomplete"":false,""out_bed_timestamp"":1738563480,""sleep_light_duration"":241,""bed_duration"":24424,""max_hr"":90,""max_hrv"":94,""max_spo2"":109,""min_hr"":48,""min_hrv"":21,""min_spo2"":103,""protoTime"":1738563480,""sleep_rem_duration"":107,""duration"":409,""sleep_efficiency"":104,""items"":[{""end_time"":1738540860,""state"":3,""start_time"":1738538520},{""end_time"":1738541820,""state"":4,""start_time"":1738540860},{""end_time"":1738544940,""state"":3,""start_time"":1738541820}],""sleep_algorithm_version"":1,""timezone"":4,""version"":6,""awake_count"":1,""sleep_awake_duration"":4,""wake_up_time"":1738563480}",1738567143
1000000001,SID_1,spo2,1738572360,"{""time"":1738572360,""spo2"":110}",1738574627
1000000001,SID_1,steps,1738576920,"{""time"":1738576920,""steps"":13,""distance"":9,""calories"":0.67}",1738578731
1000000001,SID_1,steps,1738577760,"{""time"":1738577760,""steps"":46,""distance"":29,""calories"":1.68}",1738578731
1000000001,SID_1,steps,1738578600,"{""time"":1738578600,""steps"":47,""distance"":23,""calories"":1.9}",1738578731
1000000001,SID_1,stress,1738569600,"{""time"":1738569600,""stress"":39}",1738574626
```
