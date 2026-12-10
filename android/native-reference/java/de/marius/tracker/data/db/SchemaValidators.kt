package de.marius.tracker.data.db

/**
 * Zentrale Validierung aller SQL-CHECK-Regeln aus docs/SPEC.md Abschnitt 4.
 * Ergänzt die SQLite-Fremdschlüssel- und Schema-Regeln auf Kotlin-/Room-Ebene.
 */
object SchemaValidators {
    val EFFORT_TYPES = setOf("RIR", "RPE")
    val GLUCOSE_UNITS = setOf("mmol/L", "mg/dL")
    val EXPORT_DATE_FORMATS = setOf("sheet", "de")
    val EQUIPMENT_TYPES = setOf(
        "kurzhantel", "langhantel", "maschine", "kabelzug", "multipresse", "koerpergewicht"
    )
    val LOAD_TYPES = setOf("frei", "plate_loaded", "stack_loaded", "kabel")
    val MACHINE_LOAD_TYPES = setOf("plate_loaded", "stack_loaded", "kabel")
    val BENCH_ANGLES = setOf("flach", "schraeg", "negativ")
    val BODY_POSITIONS = setOf("sitzend", "stehend", "liegend")
    val CABLE_HEIGHTS = setOf("oben", "mitte", "unten")
    val PLATE_ENTRY_MODES = setOf("total", "per_side")
    val EXECUTION_TYPES = setOf("bilateral", "unilateral")
    val UNILATERAL_LIMBS = setOf("arm", "leg", "custom")
    val SORENESS_VALUES = setOf("Ja", "Nein")
    val SET_SIDES = setOf("both", "left", "right")
    val SET_TYPES = setOf("warmup", "feeder", "working", "top_set", "backoff")
    val IMPORT_SOURCES = setOf("xiaomi_csv", "health_connect")

    fun requireIn(value: String, allowed: Set<String>, field: String) {
        require(value in allowed) {
            "Ungültiger Wert '$value' für $field (erlaubt: ${allowed.joinToString()})"
        }
    }

    fun requireNullableIn(value: String?, allowed: Set<String>, field: String) {
        if (value != null) {
            requireIn(value, allowed, field)
        }
    }

    fun requireNullableScore(value: Int?, field: String) {
        if (value != null) {
            require(value in 1..5) {
                "Ungültiger Score $value für $field (erlaubt: 1..5 oder NULL)"
            }
        }
    }
}
