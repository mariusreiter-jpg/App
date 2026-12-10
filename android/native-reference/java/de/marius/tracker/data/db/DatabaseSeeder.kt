package de.marius.tracker.data.db

import androidx.room.withTransaction
import de.marius.tracker.data.db.entity.AppSettingsEntity
import de.marius.tracker.data.db.entity.ExerciseEntity
import de.marius.tracker.data.db.entity.MuscleGroupEntity
import de.marius.tracker.data.db.entity.ProgramEntity
import de.marius.tracker.data.db.entity.RotationDayEntity
import de.marius.tracker.data.db.entity.RotationDayTemplateEntity
import de.marius.tracker.data.db.entity.TemplateItemEntity
import de.marius.tracker.data.db.entity.WorkoutTemplateEntity

/**
 * Erststart-Seeder für Schritt 2 (idempotent, läuft in einer Transaktion):
 * 1. app_settings mit Standardwerten (RIR, mmol/L, sheet-Datumsformat, Feld- & Export-Konfiguration)
 * 2. 11 Muskelgruppen (SPEC 3.5)
 * 3. Übungskatalog Brust – alle 30 Übungen aus Anhang A + referenzierte Plan-Übungen aus Anhang B
 * 4. Programm „Diät“ (Start 15.05.2026) mit allen 6 Blöcken & 33 Template-Items (Anhang B)
 *    sowie 6 frei umbenennbare Beispiel-Trainingstage (PULL A, PUSH A, LEGS A, PULL B, PUSH B, LEGS B)
 */
object DatabaseSeeder {

    private const val DEFAULT_FIELD_CONFIG_JSON =
        """{"manufacture_year":false,"cam_setting":true,"seat_height":true,"grip_type":true,"grip_height":false,"grip_width":false,"cable_specs":true,"tempo":false,"rest_seconds":true,"intensity_technique":false,"auto_rotation_enabled":false}"""

    private const val DEFAULT_CARDIO_TYPES_JSON =
        """["BIKING","BIKING_STATIONARY","ELLIPTICAL","RUNNING","WALKING","ROWING_MACHINE","STAIR_CLIMBING"]"""

    private const val DEFAULT_EXPORT_COLUMNS_JSON =
        """["log_date","bodyweight_kg","weigh_in_time","hunger_score","cravings_text","off_plan_meals_text","digestion_issues_text","steps","cardio_minutes","workout_title","strength_performance_rating","workout_notes","sleep_duration_minutes","sleep_quality_score","bedtime","waketime","energy_score","mood_score","stress_score","recovery_score","soreness","resting_hr_bpm","hrv_ms","blood_pressure","blood_glucose"]"""

    private const val TOP_BACKOFF_SCHEME =
        """[{"set_type":"top_set","rep_min":6,"rep_max":8},{"set_type":"backoff","rep_min":8,"rep_max":10}]"""

    suspend fun seedIfEmpty(db: TrackerDatabase) {
        val settingsDao = db.settingsDao()
        val trainingDao = db.trainingDao()

        db.withTransaction {
            if (settingsDao.getSettings() == null) {
                settingsDao.upsertSettings(
                    AppSettingsEntity(
                        id = 1,
                        athleteName = "",
                        defaultEffortType = "RIR",
                        fieldConfigJson = DEFAULT_FIELD_CONFIG_JSON,
                        exportColumnsJson = DEFAULT_EXPORT_COLUMNS_JSON,
                        cardioExerciseTypesJson = DEFAULT_CARDIO_TYPES_JSON,
                        designOverridesJson = """{"theme":"referenz_volt_carbon","heute_density":"compact","workout_input":"wheel"}""",
                        glucoseUnit = "mmol/L",
                        exportDateFormat = "sheet"
                    )
                )
            }

            if (trainingDao.findMuscleGroupByName("Brust") != null) {
                return@withTransaction
            }

            // 1. Muskelgruppen (11)
            val mgNames = listOf(
                "Brust", "Rücken", "Schultern", "Bizeps", "Trizeps",
                "Quadrizeps", "Beinbeuger", "Gesäß", "Waden", "Adduktoren", "Bauch"
            )
            val mgIds = mutableMapOf<String, Long>()
            mgNames.forEachIndexed { index, name ->
                mgIds[name] = trainingDao.insertMuscleGroup(
                    MuscleGroupEntity(name = name, sortOrder = index + 1)
                )
            }
            val brustId = mgIds.getValue("Brust")

            // 2. Anhang A – alle 30 Brust-Übungen
            val chestExercises = listOf(
                ExerciseEntity(movement = "Schrägbankdrücken", primaryMuscleGroupId = brustId, equipment = "kurzhantel", loadType = "frei", benchAngle = "schraeg", bodyPosition = "liegend"),
                ExerciseEntity(movement = "Flachbankdrücken", primaryMuscleGroupId = brustId, equipment = "kurzhantel", loadType = "frei", benchAngle = "flach", bodyPosition = "liegend"),
                ExerciseEntity(movement = "Negativbankdrücken", primaryMuscleGroupId = brustId, equipment = "kurzhantel", loadType = "frei", benchAngle = "negativ", bodyPosition = "liegend"),
                ExerciseEntity(movement = "Schrägbankdrücken", primaryMuscleGroupId = brustId, equipment = "langhantel", loadType = "frei", benchAngle = "schraeg", bodyPosition = "liegend"),
                ExerciseEntity(movement = "Flachbankdrücken", primaryMuscleGroupId = brustId, equipment = "langhantel", loadType = "frei", benchAngle = "flach", bodyPosition = "liegend"),
                ExerciseEntity(movement = "Negativbankdrücken", primaryMuscleGroupId = brustId, equipment = "langhantel", loadType = "frei", benchAngle = "negativ", bodyPosition = "liegend"),
                ExerciseEntity(movement = "Flachbankdrücken", primaryMuscleGroupId = brustId, equipment = "maschine", loadType = "plate_loaded", benchAngle = "flach"),
                ExerciseEntity(movement = "Schrägbankdrücken", primaryMuscleGroupId = brustId, equipment = "maschine", loadType = "plate_loaded", benchAngle = "schraeg"),
                ExerciseEntity(movement = "Negativbankdrücken", primaryMuscleGroupId = brustId, equipment = "maschine", loadType = "plate_loaded", benchAngle = "negativ"),
                ExerciseEntity(movement = "Flachbankdrücken", primaryMuscleGroupId = brustId, equipment = "maschine", loadType = "stack_loaded", benchAngle = "flach"),
                ExerciseEntity(movement = "Schrägbankdrücken", primaryMuscleGroupId = brustId, equipment = "maschine", loadType = "stack_loaded", benchAngle = "schraeg"),
                ExerciseEntity(movement = "Negativbankdrücken", primaryMuscleGroupId = brustId, equipment = "maschine", loadType = "stack_loaded", benchAngle = "negativ"),
                ExerciseEntity(movement = "Butterfly", primaryMuscleGroupId = brustId, equipment = "kabelzug", loadType = "kabel", bodyPosition = "sitzend", cableHeight = "oben"),
                ExerciseEntity(movement = "Butterfly", primaryMuscleGroupId = brustId, equipment = "kabelzug", loadType = "kabel", bodyPosition = "sitzend", cableHeight = "mitte"),
                ExerciseEntity(movement = "Butterfly", primaryMuscleGroupId = brustId, equipment = "kabelzug", loadType = "kabel", bodyPosition = "sitzend", cableHeight = "unten"),
                ExerciseEntity(movement = "Butterfly", primaryMuscleGroupId = brustId, equipment = "kabelzug", loadType = "kabel", bodyPosition = "stehend", cableHeight = "oben"),
                ExerciseEntity(movement = "Butterfly", primaryMuscleGroupId = brustId, equipment = "kabelzug", loadType = "kabel", bodyPosition = "stehend", cableHeight = "mitte"),
                ExerciseEntity(movement = "Butterfly", primaryMuscleGroupId = brustId, equipment = "kabelzug", loadType = "kabel", bodyPosition = "stehend", cableHeight = "unten"),
                ExerciseEntity(movement = "Butterfly", primaryMuscleGroupId = brustId, equipment = "maschine", loadType = "stack_loaded"),
                ExerciseEntity(movement = "Butterfly", primaryMuscleGroupId = brustId, equipment = "maschine", loadType = "plate_loaded"),
                ExerciseEntity(movement = "Incline Fly", primaryMuscleGroupId = brustId, equipment = "maschine", loadType = "stack_loaded"),
                ExerciseEntity(movement = "Incline Fly", primaryMuscleGroupId = brustId, equipment = "maschine", loadType = "plate_loaded"),
                ExerciseEntity(movement = "Decline Fly", primaryMuscleGroupId = brustId, equipment = "maschine", loadType = "stack_loaded"),
                ExerciseEntity(movement = "Decline Fly", primaryMuscleGroupId = brustId, equipment = "maschine", loadType = "plate_loaded"),
                ExerciseEntity(movement = "Butterfly", primaryMuscleGroupId = brustId, equipment = "kurzhantel", loadType = "frei", benchAngle = "schraeg", bodyPosition = "liegend", variantNote = "Unten"),
                ExerciseEntity(movement = "Butterfly", primaryMuscleGroupId = brustId, equipment = "kurzhantel", loadType = "frei", benchAngle = "flach", bodyPosition = "liegend", variantNote = "Unten"),
                ExerciseEntity(movement = "Butterfly", primaryMuscleGroupId = brustId, equipment = "kurzhantel", loadType = "frei", benchAngle = "negativ", bodyPosition = "liegend", variantNote = "Unten"),
                ExerciseEntity(movement = "Butterfly", primaryMuscleGroupId = brustId, equipment = "kurzhantel", loadType = "frei", benchAngle = "schraeg", bodyPosition = "liegend"),
                ExerciseEntity(movement = "Butterfly", primaryMuscleGroupId = brustId, equipment = "kurzhantel", loadType = "frei", benchAngle = "flach", bodyPosition = "liegend"),
                ExerciseEntity(movement = "Butterfly", primaryMuscleGroupId = brustId, equipment = "kurzhantel", loadType = "frei", benchAngle = "negativ", bodyPosition = "liegend")
            )
            val chestIds = chestExercises.map { trainingDao.insertExercise(it) }
            val schraegeBrustpresseId = chestIds[10] // #11 Schrägbankdrücken Maschine Stack/Pin
            val butterflyMaschineId = chestIds[18]   // #19 Butterfly Maschine Stack/Pin
            val flachbankMaschineId = chestIds[9]    // #10 Flachbankdrücken Maschine Stack/Pin

            // Plan-Übungen der übrigen Muskelgruppen aus Anhang B
            suspend fun addEx(
                mg: String,
                movement: String,
                equipment: String,
                loadType: String,
                displayName: String,
                bodyPosition: String? = null
            ): Long = trainingDao.insertExercise(
                ExerciseEntity(
                    movement = movement,
                    primaryMuscleGroupId = mgIds.getValue(mg),
                    equipment = equipment,
                    loadType = loadType,
                    bodyPosition = bodyPosition,
                    displayName = displayName
                )
            )

            val seithebenKabelId = addEx("Schultern", "Seitheben", "kabelzug", "kabel", "Seitheben am Kabel einarmig", "stehend")
            val dipsMaschineId = addEx("Trizeps", "Dips", "maschine", "stack_loaded", "Dips Maschine", "sitzend")
            val trizepsKabelEinarmigId = addEx("Trizeps", "Trizepsdrücken", "kabelzug", "kabel", "Trizepsdrücken am Kabel einarmig", "stehend")
            val crunchesKabelId = addEx("Bauch", "Crunches", "kabelzug", "kabel", "Crunches am Kabel")
            val preacherCurlsId = addEx("Bizeps", "Preacher Curls", "maschine", "stack_loaded", "Preacher Curls", "sitzend")
            val klimmzuegeId = addEx("Rücken", "Klimmzüge", "koerpergewicht", "frei", "Klimmzüge in Klimmzugstation")
            val illiacLatId = addEx("Rücken", "Illiac Lat Pulldown", "kabelzug", "kabel", "Illiac Lat Pulldown", "sitzend")
            val tBarRudernId = addEx("Rücken", "T-Bar Rudern", "maschine", "plate_loaded", "T Bar Rudern")
            val reversePecDeckId = addEx("Schultern", "Reverse Pec Deck", "maschine", "stack_loaded", "Reverse Pec Deck", "sitzend")
            val wadenBeinpresseId = addEx("Waden", "Wadenheben", "maschine", "plate_loaded", "Wadenheben Beinpresse")
            val beinbeugerLiegendId = addEx("Beinbeuger", "Beinbeuger", "maschine", "stack_loaded", "Beinbeuger liegend", "liegend")
            val adduktorId = addEx("Adduktoren", "Adduktor", "maschine", "stack_loaded", "Adduktor", "sitzend")
            val beinstreckerId = addEx("Quadrizeps", "Beinstrecker", "maschine", "stack_loaded", "Beinstrecker", "sitzend")
            val hackenschmidtId = addEx("Quadrizeps", "Hackenschmidt", "maschine", "plate_loaded", "Hackenschmidt")
            val hipThrustId = addEx("Gesäß", "Hip Thrust", "maschine", "plate_loaded", "Hip Thrust")
            val seithebenMaschineId = addEx("Schultern", "Seitheben", "maschine", "stack_loaded", "Seitheben Maschine", "sitzend")
            val schulterMultipresseId = addEx("Schultern", "Schulterdrücken", "multipresse", "plate_loaded", "Schulterdrücken Multipresse", "sitzend")
            val trizepsDaisyId = addEx("Trizeps", "Trizepsdrücken", "kabelzug", "kabel", "Trizepsdrücken am Kabel sitzend mit DaisyChains", "sitzend")
            val crunchesMaschineId = addEx("Bauch", "Crunches", "maschine", "stack_loaded", "Crunches Maschine", "sitzend")
            val curlsKabel2Id = addEx("Bizeps", "Curls", "kabelzug", "kabel", "Curls am Kabel 2", "stehend")
            val draxLatEinarmigId = addEx("Rücken", "Latpulldown einarmig", "maschine", "plate_loaded", "Drax Latpulldown einarmig", "sitzend")
            val einarmigRudernId = addEx("Rücken", "Einarmig Rudern", "maschine", "plate_loaded", "Einarmig Rudern Maschine", "sitzend")
            val breitesRudernId = addEx("Rücken", "Breites Rudern", "maschine", "plate_loaded", "Breites Rudern Maschine", "sitzend")
            val gestrKreuzhebenId = addEx("Beinbeuger", "Gestrecktes Kreuzheben", "langhantel", "frei", "Gestrecktes Kreuzheben", "stehend")
            val beinpresseId = addEx("Quadrizeps", "Beinpresse", "maschine", "plate_loaded", "Beinpresse", "sitzend")

            // 3. Programm „Diät“ (Start 15.05.2026) & alle 6 Blöcke aus Anhang B
            val programId = trainingDao.insertProgram(
                ProgramEntity(
                    name = "Diät",
                    startDate = "2026-05-15",
                    isActive = 1,
                    notes = "Start-Trainingsplan laut Anhang B (frei anpassbar)"
                )
            )

            val pushAId = trainingDao.insertWorkoutTemplate(WorkoutTemplateEntity(programId = programId, name = "Push A", sortOrder = 1))
            val pullAId = trainingDao.insertWorkoutTemplate(WorkoutTemplateEntity(programId = programId, name = "Pull A", sortOrder = 2))
            val beineAId = trainingDao.insertWorkoutTemplate(WorkoutTemplateEntity(programId = programId, name = "Beine A", sortOrder = 3))
            val pushBId = trainingDao.insertWorkoutTemplate(WorkoutTemplateEntity(programId = programId, name = "Push B", sortOrder = 4))
            val pullBId = trainingDao.insertWorkoutTemplate(WorkoutTemplateEntity(programId = programId, name = "Pull B", sortOrder = 5))
            val beineBId = trainingDao.insertWorkoutTemplate(WorkoutTemplateEntity(programId = programId, name = "Beine B", sortOrder = 6))

            // 6 frei umbenennbare Beispiel-Trainingstage (PULL A, PUSH A, LEGS A, PULL B, PUSH B, LEGS B)
            val dayPairs = listOf(
                Triple(1, "PULL A", pullAId),
                Triple(2, "PUSH A", pushAId),
                Triple(3, "LEGS A", beineAId),
                Triple(4, "PULL B", pullBId),
                Triple(5, "PUSH B", pushBId),
                Triple(6, "LEGS B", beineBId)
            )
            dayPairs.forEach { (idx, label, tmplId) ->
                val dayId = trainingDao.insertRotationDay(
                    RotationDayEntity(programId = programId, dayIndex = idx, label = label, isRestDay = 0)
                )
                trainingDao.insertRotationDayTemplate(
                    RotationDayTemplateEntity(rotationDayId = dayId, templateId = tmplId, sortOrder = 1)
                )
            }

            // 33 Template-Items aus Anhang B
            val items = listOf(
                // Push A (6)
                TemplateItemEntity(templateId = pushAId, itemOrder = 1, exerciseId = seithebenKabelId, targetSets = 3, repMin = 10, repMax = 12, restMinSeconds = 60, restMaxSeconds = 120, cues = "Kabel auf Hüfthöhe einstellen"),
                TemplateItemEntity(templateId = pushAId, itemOrder = 2, exerciseId = schraegeBrustpresseId, targetSets = 2, repMin = 8, repMax = 10, restMinSeconds = 120, restMaxSeconds = 180, cues = "Oberarm zur Körpermitte führen // Kein Hohlkreuz // Brustbein aufrecht halten"),
                TemplateItemEntity(templateId = pushAId, itemOrder = 3, exerciseId = butterflyMaschineId, targetSets = 2, repMin = 10, repMax = 12, restMinSeconds = 60, restMaxSeconds = 120, cues = "Oberarm in die Brust drücken, Arme in der Kontraktion ausstrecken"),
                TemplateItemEntity(templateId = pushAId, itemOrder = 4, exerciseId = dipsMaschineId, targetSets = 2, repMin = 8, repMax = 10, restMinSeconds = 120, restMaxSeconds = 180),
                TemplateItemEntity(templateId = pushAId, itemOrder = 5, exerciseId = trizepsKabelEinarmigId, targetSets = 2, repMin = 10, repMax = 12, restMinSeconds = 60, restMaxSeconds = 120, cues = "Oberarm neutral neben dem Körper // nur Unterarm bewegt sich"),
                TemplateItemEntity(templateId = pushAId, itemOrder = 6, exerciseId = crunchesKabelId, targetSets = 2, repMin = 10, repMax = 12, restMinSeconds = 60, restMaxSeconds = 120, cues = "Bauch fest anspannen & einziehen // Beugung in der LWS, nicht im Hüftgelenk"),
                // Pull A (5)
                TemplateItemEntity(templateId = pullAId, itemOrder = 1, exerciseId = preacherCurlsId, targetSets = 2, repMin = 8, repMax = 10, restMinSeconds = 60, restMaxSeconds = 120, cues = "Ellenbogen auf Höhe des Drehgelenks der Maschine"),
                TemplateItemEntity(templateId = pullAId, itemOrder = 2, exerciseId = klimmzuegeId, targetSets = 2, repMin = 8, repMax = 10, restMinSeconds = 120, restMaxSeconds = 180),
                TemplateItemEntity(templateId = pullAId, itemOrder = 3, exerciseId = illiacLatId, targetSets = 2, repMin = 8, repMax = 10, restMinSeconds = 120, restMaxSeconds = 180, cues = "Schulterblätter fixiert in neutraler Position // Ellenbogen Richtung Hüfte"),
                TemplateItemEntity(templateId = pullAId, itemOrder = 4, exerciseId = tBarRudernId, targetSets = 2, repMin = 8, repMax = 10, restMinSeconds = 120, restMaxSeconds = 180, cues = "Voller Stretch & Kontraktion // Arme 60-90° abspreizen // Fest am Polster"),
                TemplateItemEntity(templateId = pullAId, itemOrder = 5, exerciseId = reversePecDeckId, targetSets = 2, repMin = 10, repMax = 12, restMinSeconds = 60, restMaxSeconds = 120, cues = "Faust in die Wand drücken, Schulter runter, wie Brustschwimmen nach außen"),
                // Beine A (6)
                TemplateItemEntity(templateId = beineAId, itemOrder = 1, exerciseId = wadenBeinpresseId, targetSets = 2, repMin = 6, repMax = 8, restMinSeconds = 60, restMaxSeconds = 120),
                TemplateItemEntity(templateId = beineAId, itemOrder = 2, exerciseId = beinbeugerLiegendId, targetSets = 2, repMin = 10, repMax = 12, restMinSeconds = 120, restMaxSeconds = 180),
                TemplateItemEntity(templateId = beineAId, itemOrder = 3, exerciseId = adduktorId, targetSets = 1, repMin = 10, repMax = 12),
                TemplateItemEntity(templateId = beineAId, itemOrder = 4, exerciseId = beinstreckerId, targetSets = 2, repMin = 10, repMax = 12, restMinSeconds = 60, restMaxSeconds = 120),
                TemplateItemEntity(templateId = beineAId, itemOrder = 5, exerciseId = hackenschmidtId, targetSets = 2, repMin = 6, repMax = 10, restMinSeconds = 180, restMaxSeconds = 240, cues = "Schulterbreiter Stand // Füße leicht nach außen // so tief wie möglich, Fersen bleiben auf der Plattform"),
                TemplateItemEntity(templateId = beineAId, itemOrder = 6, exerciseId = hipThrustId, targetSets = 2, repMin = 8, repMax = 10, restMinSeconds = 120, restMaxSeconds = 180),
                // Push B (6)
                TemplateItemEntity(templateId = pushBId, itemOrder = 1, exerciseId = seithebenMaschineId, targetSets = 2, repMin = 8, repMax = 10, restMinSeconds = 60, restMaxSeconds = 120, cues = "Ellenbogen bis Schulterhöhe heben"),
                TemplateItemEntity(templateId = pushBId, itemOrder = 2, exerciseId = flachbankMaschineId, targetSets = 2, repMin = 6, repMax = 10, setSchemeJson = TOP_BACKOFF_SCHEME, restMinSeconds = 180, restMaxSeconds = 240, cues = "Drax Vertical Presse Neutral · Oberarm zur Körpermitte // Kein Hohlkreuz // Brustbein aufrecht"),
                TemplateItemEntity(templateId = pushBId, itemOrder = 3, exerciseId = schulterMultipresseId, targetSets = 2, repMin = 8, repMax = 10, restMinSeconds = 120, restMaxSeconds = 180, cues = "Bank NICHT auf 90° einstellen, Ellenbogen unter der Stange"),
                TemplateItemEntity(templateId = pushBId, itemOrder = 4, exerciseId = butterflyMaschineId, targetSets = 1, repMin = 8, repMax = 10, cues = "Oberarm in die Brust drücken, Arme in der Kontraktion ausstrecken"),
                TemplateItemEntity(templateId = pushBId, itemOrder = 5, exerciseId = trizepsDaisyId, targetSets = 2, repMin = 10, repMax = 12, restMinSeconds = 60, restMaxSeconds = 120),
                TemplateItemEntity(templateId = pushBId, itemOrder = 6, exerciseId = crunchesMaschineId, targetSets = 2, repMin = 10, repMax = 12, restMinSeconds = 60, restMaxSeconds = 120),
                // Pull B (5)
                TemplateItemEntity(templateId = pullBId, itemOrder = 1, exerciseId = curlsKabel2Id, targetSets = 2, repMin = 8, repMax = 10, restMinSeconds = 60, restMaxSeconds = 120, cues = "Rücken zum Kabel"),
                TemplateItemEntity(templateId = pullBId, itemOrder = 2, exerciseId = draxLatEinarmigId, targetSets = 2, repMin = 8, repMax = 10, restMinSeconds = 120, restMaxSeconds = 180, cues = "Schulterblätter fixiert in neutraler Position // Ellenbogen Richtung Hüfte"),
                TemplateItemEntity(templateId = pullBId, itemOrder = 3, exerciseId = einarmigRudernId, targetSets = 2, repMin = 8, repMax = 10, restMinSeconds = 120, restMaxSeconds = 180, cues = "Eng am Körper, kein Hohlkreuz, Ellenbogen nicht hinter den Körper"),
                TemplateItemEntity(templateId = pullBId, itemOrder = 4, exerciseId = breitesRudernId, targetSets = 2, repMin = 8, repMax = 10, restMinSeconds = 120, restMaxSeconds = 180, cues = "Voller Stretch & Kontraktion // Arme 60-90° abspreizen // Fest am Polster"),
                TemplateItemEntity(templateId = pullBId, itemOrder = 5, exerciseId = reversePecDeckId, targetSets = 1, repMin = 10, repMax = 12, cues = "wie Pull A"),
                // Beine B (5)
                TemplateItemEntity(templateId = beineBId, itemOrder = 1, exerciseId = wadenBeinpresseId, targetSets = 2, repMin = 6, repMax = 10, setSchemeJson = TOP_BACKOFF_SCHEME, restMinSeconds = 60, restMaxSeconds = 120),
                TemplateItemEntity(templateId = beineBId, itemOrder = 2, exerciseId = beinbeugerLiegendId, targetSets = 2, repMin = 8, repMax = 10, restMinSeconds = 120, restMaxSeconds = 180),
                TemplateItemEntity(templateId = beineBId, itemOrder = 3, exerciseId = gestrKreuzhebenId, targetSets = 2, repMin = 8, repMax = 10, restMinSeconds = 120, restMaxSeconds = 180, cues = "Knie sind durchgestreckt"),
                TemplateItemEntity(templateId = beineBId, itemOrder = 4, exerciseId = beinstreckerId, targetSets = 2, repMin = 10, repMax = 12, restMinSeconds = 60, restMaxSeconds = 120),
                TemplateItemEntity(templateId = beineBId, itemOrder = 5, exerciseId = beinpresseId, targetSets = 2, repMin = 10, repMax = 12, restMinSeconds = 180, restMaxSeconds = 240, cues = "Schulterbreiter Stand // Füße leicht nach außen // so tief wie möglich, Fersen bleiben auf der Plattform")
            )
            items.forEach { trainingDao.insertTemplateItem(it) }
        }
    }
}
