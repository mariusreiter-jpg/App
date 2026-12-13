import type { Database } from 'sql.js';
import { buildExerciseDisplayName } from './seed';

/**
 * Zusätzlicher Übungs- und Trainingsplan-Katalog aus Marius' 21 persönlichen
 * Excel-Trainingsplänen (bereinigt von Duplikaten, Schreibfehlern und Excel-Datumsfehlern).
 *
 * Wird einmalig & nicht-destruktiv über `syncBuiltInCatalogAndPlans(db)` in jede
 * bestehende oder neu angelegte lokale SQLite-Datenbank eingespielt:
 * - Bestehende Übungen, Setups, Workouts, Tageswerte und der aktive Plan (z. B. „Diät“)
 *   bleiben zu 100 % unverändert.
 * - Der Pack-Marker in `app_settings.design_overrides_json` stellt sicher, dass später
 *   bewusst gelöschte oder umbenannte Splits nicht erneut angelegt werden.
 */

export const EXCEL_CATALOG_PACK_ID = 'excel_plaene_v1';

interface AdditionalExerciseDef {
  /** Interner stabiler Schlüssel für die Zuordnung in den Plan-Vorlagen */
  key: string;
  movement: string;
  muscleGroup: string;
  equipment:
    | 'kurzhantel'
    | 'langhantel'
    | 'maschine'
    | 'kabelzug'
    | 'multipresse'
    | 'koerpergewicht';
  loadType: 'frei' | 'plate_loaded' | 'stack_loaded' | 'kabel';
  benchAngle?: 'flach' | 'schraeg' | 'negativ' | null;
  bodyPosition?: 'sitzend' | 'stehend' | 'liegend' | null;
  cableHeight?: 'oben' | 'mitte' | 'unten' | null;
  variantNote?: string | null;
  displayName: string;
}

interface PlanItemDef {
  /** Entweder ein Key aus ADDITIONAL_EXERCISES oder ein normalisierter Name aus dem Basis-Seed */
  exerciseRef: string;
  targetSets: number;
  repMin: number;
  repMax: number;
  restMin?: number | null;
  restMax?: number | null;
  cues?: string | null;
}

interface PlanDayDef {
  label: string;
  blockName?: string;
  items: ReadonlyArray<PlanItemDef>;
}

interface BuiltInPlanDef {
  name: string;
  notes: string;
  days: ReadonlyArray<PlanDayDef>;
}

/**
 * 61 zusätzliche, deduplizierte Übungen aus allen 21 Excel-Dateien (ergänzen die 55 Basis-Übungen
 * auf insgesamt 116 Übungen über alle 11 Muskelgruppen).
 */
export const ADDITIONAL_CATALOG_EXERCISES: ReadonlyArray<AdditionalExerciseDef> = [
  // Brust (+2; Bankdrücken/Schrägbank/Butterfly/Cable Flys sind bereits im 30er-Brustkatalog)
  {
    key: 'dips_brust',
    muscleGroup: 'Brust',
    movement: 'Dips',
    equipment: 'koerpergewicht',
    loadType: 'frei',
    displayName: 'Dips (Brust)',
  },
  {
    key: 'floor_press_kh',
    muscleGroup: 'Brust',
    movement: 'Floor Press',
    equipment: 'kurzhantel',
    loadType: 'frei',
    benchAngle: 'flach',
    bodyPosition: 'liegend',
    displayName: 'Floor Press Kurzhantel',
  },

  // Rücken & Trapez (+16)
  {
    key: 'latzug',
    muscleGroup: 'Rücken',
    movement: 'Latzug',
    equipment: 'kabelzug',
    loadType: 'kabel',
    bodyPosition: 'sitzend',
    cableHeight: 'oben',
    displayName: 'Latzug',
  },
  {
    key: 'latzug_weit',
    muscleGroup: 'Rücken',
    movement: 'Latzug weit',
    equipment: 'kabelzug',
    loadType: 'kabel',
    bodyPosition: 'sitzend',
    cableHeight: 'oben',
    displayName: 'Latzug weit',
  },
  {
    key: 'latzug_eng',
    muscleGroup: 'Rücken',
    movement: 'Latzug eng',
    equipment: 'kabelzug',
    loadType: 'kabel',
    bodyPosition: 'sitzend',
    cableHeight: 'oben',
    displayName: 'Latzug eng',
  },
  {
    key: 'latzug_einarmig',
    muscleGroup: 'Rücken',
    movement: 'Latzug einarmig',
    equipment: 'kabelzug',
    loadType: 'kabel',
    bodyPosition: 'sitzend',
    cableHeight: 'oben',
    displayName: 'Latzug einarmig',
  },
  {
    key: 'latzug_maschine',
    muscleGroup: 'Rücken',
    movement: 'Latzugmaschine',
    equipment: 'maschine',
    loadType: 'plate_loaded',
    bodyPosition: 'sitzend',
    displayName: 'Latzugmaschine',
  },
  {
    key: 'rudern_bauch',
    muscleGroup: 'Rücken',
    movement: 'Rudern zum Bauch',
    equipment: 'kabelzug',
    loadType: 'kabel',
    bodyPosition: 'sitzend',
    cableHeight: 'mitte',
    displayName: 'Rudern zum Bauch',
  },
  {
    key: 'rudern_brust',
    muscleGroup: 'Rücken',
    movement: 'Rudern zur Brust',
    equipment: 'maschine',
    loadType: 'stack_loaded',
    bodyPosition: 'sitzend',
    displayName: 'Rudern zur Brust',
  },
  {
    key: 'rudern_bauch_kh',
    muscleGroup: 'Rücken',
    movement: 'Rudern zum Bauch',
    equipment: 'kurzhantel',
    loadType: 'frei',
    bodyPosition: 'stehend',
    displayName: 'Rudern zum Bauch (Kurzhantel)',
  },
  {
    key: 'rudern_brust_kh',
    muscleGroup: 'Rücken',
    movement: 'Rudern zur Brust',
    equipment: 'kurzhantel',
    loadType: 'frei',
    bodyPosition: 'stehend',
    displayName: 'Rudern zur Brust (Kurzhantel)',
  },
  {
    key: 'high_row_brust',
    muscleGroup: 'Rücken',
    movement: 'High Row zur Brust',
    equipment: 'maschine',
    loadType: 'plate_loaded',
    bodyPosition: 'sitzend',
    displayName: 'High Row zur Brust',
  },
  {
    key: 'low_row_brust',
    muscleGroup: 'Rücken',
    movement: 'Low Row zur Brust',
    equipment: 'maschine',
    loadType: 'plate_loaded',
    bodyPosition: 'sitzend',
    displayName: 'Low Row zur Brust',
  },
  {
    key: 'pendlay_rows',
    muscleGroup: 'Rücken',
    movement: 'Pendlay Rows',
    equipment: 'langhantel',
    loadType: 'frei',
    bodyPosition: 'stehend',
    displayName: 'Pendlay Rows',
  },
  {
    key: 'pull_overs',
    muscleGroup: 'Rücken',
    movement: 'Pull Overs (Überzüge)',
    equipment: 'kabelzug',
    loadType: 'kabel',
    bodyPosition: 'stehend',
    cableHeight: 'oben',
    displayName: 'Pull Overs (Überzüge)',
  },
  {
    key: 'klimmzuege_frei',
    muscleGroup: 'Rücken',
    movement: 'Klimmzüge',
    equipment: 'koerpergewicht',
    loadType: 'frei',
    displayName: 'Klimmzüge',
  },
  {
    key: 'kreuzheben_lh',
    muscleGroup: 'Rücken',
    movement: 'Kreuzheben',
    equipment: 'langhantel',
    loadType: 'frei',
    bodyPosition: 'stehend',
    displayName: 'Kreuzheben (Langhantel)',
  },
  {
    key: 'shrugs',
    muscleGroup: 'Rücken',
    movement: 'Shrugs',
    equipment: 'kurzhantel',
    loadType: 'frei',
    bodyPosition: 'stehend',
    variantNote: 'Trapez',
    displayName: 'Shrugs (Trapez)',
  },

  // Schultern (+8)
  {
    key: 'seitheben_kh',
    muscleGroup: 'Schultern',
    movement: 'Seitheben',
    equipment: 'kurzhantel',
    loadType: 'frei',
    bodyPosition: 'stehend',
    displayName: 'Seitheben Kurzhantel',
  },
  {
    key: 'seitheben_vorgebeugt',
    muscleGroup: 'Schultern',
    movement: 'Vorgebeugtes Seitheben',
    equipment: 'kurzhantel',
    loadType: 'frei',
    bodyPosition: 'stehend',
    variantNote: 'Hintere Schulter',
    displayName: 'Vorgebeugtes Seitheben',
  },
  {
    key: 'facepulls',
    muscleGroup: 'Schultern',
    movement: 'Facepulls',
    equipment: 'kabelzug',
    loadType: 'kabel',
    bodyPosition: 'stehend',
    cableHeight: 'oben',
    variantNote: 'Hintere Schulter',
    displayName: 'Facepulls',
  },
  {
    key: 'reverse_cable_cross',
    muscleGroup: 'Schultern',
    movement: 'Reverse Cable Cross',
    equipment: 'kabelzug',
    loadType: 'kabel',
    bodyPosition: 'stehend',
    cableHeight: 'oben',
    variantNote: 'Hintere Schulter',
    displayName: 'Reverse Cable Cross',
  },
  {
    key: 'military_press',
    muscleGroup: 'Schultern',
    movement: 'Military Press',
    equipment: 'langhantel',
    loadType: 'frei',
    bodyPosition: 'stehend',
    displayName: 'Military Press (Langhantel)',
  },
  {
    key: 'schulterdruecken_kh',
    muscleGroup: 'Schultern',
    movement: 'Schulterdrücken',
    equipment: 'kurzhantel',
    loadType: 'frei',
    bodyPosition: 'sitzend',
    displayName: 'Schulterdrücken Kurzhantel',
  },
  {
    key: 'schulterdruecken_maschine',
    muscleGroup: 'Schultern',
    movement: 'Schulterdrücken',
    equipment: 'maschine',
    loadType: 'stack_loaded',
    bodyPosition: 'sitzend',
    displayName: 'Schulterdrücken Maschine',
  },
  {
    key: 'frontheben',
    muscleGroup: 'Schultern',
    movement: 'Frontheben',
    equipment: 'kurzhantel',
    loadType: 'frei',
    bodyPosition: 'stehend',
    variantNote: 'Vordere Schulter',
    displayName: 'Frontheben',
  },

  // Bizeps (+9)
  {
    key: 'bizeps_curls_kh',
    muscleGroup: 'Bizeps',
    movement: 'Bizeps Curls',
    equipment: 'kurzhantel',
    loadType: 'frei',
    bodyPosition: 'stehend',
    displayName: 'Bizeps Curls Kurzhantel',
  },
  {
    key: 'bizeps_curls_lh',
    muscleGroup: 'Bizeps',
    movement: 'Bizeps Curls',
    equipment: 'langhantel',
    loadType: 'frei',
    bodyPosition: 'stehend',
    displayName: 'Bizeps Curls Langhantel',
  },
  {
    key: 'bizeps_curls_maschine',
    muscleGroup: 'Bizeps',
    movement: 'Bizeps Curls',
    equipment: 'maschine',
    loadType: 'stack_loaded',
    bodyPosition: 'sitzend',
    displayName: 'Bizeps Curls Maschine',
  },
  {
    key: 'bizeps_curls_vor_koerper',
    muscleGroup: 'Bizeps',
    movement: 'Bizeps Curls vor dem Körper',
    equipment: 'kabelzug',
    loadType: 'kabel',
    bodyPosition: 'stehend',
    cableHeight: 'unten',
    displayName: 'Bizeps Curls vor dem Körper',
  },
  {
    key: 'bizeps_curls_hinter_koerper',
    muscleGroup: 'Bizeps',
    movement: 'Bizeps Curls hinter dem Körper',
    equipment: 'kabelzug',
    loadType: 'kabel',
    bodyPosition: 'stehend',
    cableHeight: 'unten',
    displayName: 'Bizeps Curls hinter dem Körper',
  },
  {
    key: 'hammer_curls',
    muscleGroup: 'Bizeps',
    movement: 'Hammer Curls',
    equipment: 'kurzhantel',
    loadType: 'frei',
    bodyPosition: 'stehend',
    displayName: 'Hammer Curls',
  },
  {
    key: 'hammer_curls_vor_koerper',
    muscleGroup: 'Bizeps',
    movement: 'Hammer Curls vor dem Körper',
    equipment: 'kabelzug',
    loadType: 'kabel',
    bodyPosition: 'stehend',
    cableHeight: 'unten',
    displayName: 'Hammer Curls vor dem Körper',
  },
  {
    key: 'hammer_curls_hinter_koerper',
    muscleGroup: 'Bizeps',
    movement: 'Hammer Curls hinter dem Körper',
    equipment: 'kabelzug',
    loadType: 'kabel',
    bodyPosition: 'stehend',
    cableHeight: 'unten',
    displayName: 'Hammer Curls hinter dem Körper',
  },
  {
    key: 'spider_curls',
    muscleGroup: 'Bizeps',
    movement: 'Spider Curls',
    equipment: 'kurzhantel',
    loadType: 'frei',
    bodyPosition: 'liegend',
    displayName: 'Spider Curls',
  },

  // Trizeps (+4)
  {
    key: 'trizeps_strecken',
    muscleGroup: 'Trizeps',
    movement: 'Trizepsstrecken',
    equipment: 'kabelzug',
    loadType: 'kabel',
    bodyPosition: 'stehend',
    cableHeight: 'oben',
    displayName: 'Trizepsstrecken am Kabel',
  },
  {
    key: 'trizeps_ueberkopf',
    muscleGroup: 'Trizeps',
    movement: 'Trizepsstrecken Überkopf',
    equipment: 'kabelzug',
    loadType: 'kabel',
    bodyPosition: 'stehend',
    cableHeight: 'unten',
    displayName: 'Trizepsstrecken Überkopf',
  },
  {
    key: 'enges_bankdruecken',
    muscleGroup: 'Trizeps',
    movement: 'Enges Bankdrücken',
    equipment: 'langhantel',
    loadType: 'frei',
    benchAngle: 'flach',
    bodyPosition: 'liegend',
    displayName: 'Enges Bankdrücken',
  },
  {
    key: 'french_press_kh',
    muscleGroup: 'Trizeps',
    movement: 'French Press',
    equipment: 'kurzhantel',
    loadType: 'frei',
    bodyPosition: 'liegend',
    displayName: 'French Press Kurzhantel',
  },

  // Quadrizeps (+7)
  {
    key: 'kniebeuge_lh',
    muscleGroup: 'Quadrizeps',
    movement: 'Kniebeuge',
    equipment: 'langhantel',
    loadType: 'frei',
    bodyPosition: 'stehend',
    displayName: 'Kniebeuge Langhantel',
  },
  {
    key: 'kniebeuge_maschine',
    muscleGroup: 'Quadrizeps',
    movement: 'Kniebeuge',
    equipment: 'maschine',
    loadType: 'plate_loaded',
    bodyPosition: 'stehend',
    displayName: 'Kniebeuge Maschine',
  },
  {
    key: 'frontbeuge',
    muscleGroup: 'Quadrizeps',
    movement: 'Frontbeuge',
    equipment: 'langhantel',
    loadType: 'frei',
    bodyPosition: 'stehend',
    displayName: 'Frontbeuge',
  },
  {
    key: 'v_squat',
    muscleGroup: 'Quadrizeps',
    movement: 'V-Squat',
    equipment: 'maschine',
    loadType: 'plate_loaded',
    bodyPosition: 'stehend',
    displayName: 'V-Squat',
  },
  {
    key: 'bulgarian_split_squats',
    muscleGroup: 'Quadrizeps',
    movement: 'Bulgarian Split Squats',
    equipment: 'kurzhantel',
    loadType: 'frei',
    bodyPosition: 'stehend',
    displayName: 'Bulgarian Split Squats',
  },
  {
    key: 'ausfallschritte_kh',
    muscleGroup: 'Quadrizeps',
    movement: 'Ausfallschritte',
    equipment: 'kurzhantel',
    loadType: 'frei',
    bodyPosition: 'stehend',
    displayName: 'Ausfallschritte (Kurzhantel)',
  },
  {
    key: 'sissy_squats',
    muscleGroup: 'Quadrizeps',
    movement: 'Sissy Squats',
    equipment: 'koerpergewicht',
    loadType: 'frei',
    bodyPosition: 'stehend',
    displayName: 'Sissy Squats',
  },

  // Beinbeuger (+7)
  {
    key: 'beinbeuger_sitzend',
    muscleGroup: 'Beinbeuger',
    movement: 'Beinbeuger',
    equipment: 'maschine',
    loadType: 'stack_loaded',
    bodyPosition: 'sitzend',
    displayName: 'Beinbeuger sitzend',
  },
  {
    key: 'rdl_lh',
    muscleGroup: 'Beinbeuger',
    movement: 'Rumänisches Kreuzheben',
    equipment: 'langhantel',
    loadType: 'frei',
    bodyPosition: 'stehend',
    displayName: 'Rumänisches Kreuzheben Langhantel',
  },
  {
    key: 'rdl_kh',
    muscleGroup: 'Beinbeuger',
    movement: 'Rumänisches Kreuzheben',
    equipment: 'kurzhantel',
    loadType: 'frei',
    bodyPosition: 'stehend',
    displayName: 'Rumänisches Kreuzheben Kurzhantel',
  },
  {
    key: 'sumo_kreuzheben',
    muscleGroup: 'Beinbeuger',
    movement: 'Sumo Kreuzheben',
    equipment: 'langhantel',
    loadType: 'frei',
    bodyPosition: 'stehend',
    displayName: 'Sumo Kreuzheben',
  },
  {
    key: 'hex_bar_kreuzheben',
    muscleGroup: 'Beinbeuger',
    movement: 'Hex Bar Kreuzheben',
    equipment: 'langhantel',
    loadType: 'frei',
    bodyPosition: 'stehend',
    displayName: 'Hex Bar Kreuzheben',
  },
  {
    key: 'hyperextensions',
    muscleGroup: 'Beinbeuger',
    movement: 'Hyperextensions',
    equipment: 'koerpergewicht',
    loadType: 'frei',
    displayName: 'Hyperextensions',
  },
  {
    key: 'nordic_ham_curls',
    muscleGroup: 'Beinbeuger',
    movement: 'Nordic Ham Curls',
    equipment: 'koerpergewicht',
    loadType: 'frei',
    displayName: 'Nordic Ham Curls',
  },

  // Gesäß (+3)
  {
    key: 'hip_thrust_einbeinig',
    muscleGroup: 'Gesäß',
    movement: 'Hip Thrust einbeinig',
    equipment: 'kurzhantel',
    loadType: 'frei',
    bodyPosition: 'liegend',
    displayName: 'Hip Thrust (einbeinig)',
  },
  {
    key: 'abduktorenmaschine',
    muscleGroup: 'Gesäß',
    movement: 'Abduktoren',
    equipment: 'maschine',
    loadType: 'stack_loaded',
    bodyPosition: 'sitzend',
    displayName: 'Abduktorenmaschine',
  },
  {
    key: 'kickbacks_kabel',
    muscleGroup: 'Gesäß',
    movement: 'Kickbacks',
    equipment: 'kabelzug',
    loadType: 'kabel',
    bodyPosition: 'stehend',
    cableHeight: 'unten',
    displayName: 'Kickbacks am Kabel',
  },

  // Waden (+2)
  {
    key: 'wadenheben_stehend',
    muscleGroup: 'Waden',
    movement: 'Wadenheben',
    equipment: 'maschine',
    loadType: 'stack_loaded',
    bodyPosition: 'stehend',
    displayName: 'Wadenheben stehend',
  },
  {
    key: 'wadenheben_einbeinig',
    muscleGroup: 'Waden',
    movement: 'Wadenheben einbeinig',
    equipment: 'kurzhantel',
    loadType: 'frei',
    bodyPosition: 'stehend',
    displayName: 'Wadenheben (einbeinig)',
  },

  // Bauch (+3)
  {
    key: 'beinheben',
    muscleGroup: 'Bauch',
    movement: 'Beinheben',
    equipment: 'koerpergewicht',
    loadType: 'frei',
    bodyPosition: 'stehend',
    displayName: 'Beinheben',
  },
  {
    key: 'ab_roller',
    muscleGroup: 'Bauch',
    movement: 'Ab Roller',
    equipment: 'koerpergewicht',
    loadType: 'frei',
    bodyPosition: 'liegend',
    displayName: 'Ab Roller',
  },
  {
    key: 'reverse_crunches',
    muscleGroup: 'Bauch',
    movement: 'Reverse Crunches',
    equipment: 'koerpergewicht',
    loadType: 'frei',
    bodyPosition: 'liegend',
    displayName: 'Reverse Crunches',
  },
];

/**
 * Referenzen auf bereits im Basis-Seed vorhandene Übungen (per DisplayName).
 */
const BASE_REF = {
  lhBank: 'Flachbankdrücken · Langhantel',
  lhSchraeg: 'Schrägbankdrücken · Langhantel',
  khBank: 'Flachbankdrücken · Kurzhantel',
  khSchraeg: 'Schrägbankdrücken · Kurzhantel',
  butterflyMaschine: 'Butterfly · Maschine · Stack/Pin',
  cableCrossMitte: 'Butterfly · Kabelzug · stehend · mitte',
  cableFlysUnten: 'Butterfly · Kabelzug · stehend · unten',
  khFliegendeFlach: 'Butterfly · Kurzhantel · flach',
  khFliegendeUnten: 'Butterfly · Kurzhantel · schräg · Unten',
  seithebenKabel: 'Seitheben am Kabel einarmig',
  reversePecDeck: 'Reverse Pec Deck',
  crunchesKabel: 'Crunches am Kabel',
  beinpresse: 'Beinpresse',
  beinstrecker: 'Beinstrecker',
  beinbeugerLiegend: 'Beinbeuger liegend',
  adduktor: 'Adduktor',
  hipThrust: 'Hip Thrust',
} as const;

/**
 * 13 deduplizierte, vollständige Trainingspläne aus allen 21 Excel-Dateien.
 */
export const BUILT_IN_EXCEL_PLANS: ReadonlyArray<BuiltInPlanDef> = [
  // 1. Arnold Split V2 (6 Tage)
  {
    name: 'Arnold Split V2 (6er)',
    notes: '6-Tage Antagonisten-Split: Brust/Rücken · Schultern/Arme · Beine (2×/Woche)',
    days: [
      {
        label: 'Tag 1 · Brust & Rücken',
        items: [
          { exerciseRef: BASE_REF.lhBank, targetSets: 3, repMin: 6, repMax: 10 },
          { exerciseRef: BASE_REF.cableCrossMitte, targetSets: 2, repMin: 10, repMax: 15 },
          { exerciseRef: BASE_REF.cableFlysUnten, targetSets: 2, repMin: 10, repMax: 15 },
          { exerciseRef: 'latzug_einarmig', targetSets: 3, repMin: 8, repMax: 12 },
          { exerciseRef: 'rudern_bauch', targetSets: 3, repMin: 8, repMax: 12 },
          { exerciseRef: 'pull_overs', targetSets: 3, repMin: 10, repMax: 15 },
        ],
      },
      {
        label: 'Tag 2 · Schultern & Arme',
        items: [
          { exerciseRef: BASE_REF.crunchesKabel, targetSets: 3, repMin: 10, repMax: 15 },
          { exerciseRef: 'beinheben', targetSets: 3, repMin: 10, repMax: 15 },
          { exerciseRef: 'seitheben_kh', targetSets: 3, repMin: 12, repMax: 15 },
          { exerciseRef: 'schulterdruecken_kh', targetSets: 3, repMin: 8, repMax: 12 },
          { exerciseRef: BASE_REF.reversePecDeck, targetSets: 3, repMin: 12, repMax: 15 },
          { exerciseRef: 'hammer_curls_vor_koerper', targetSets: 4, repMin: 10, repMax: 15 },
          { exerciseRef: 'bizeps_curls_hinter_koerper', targetSets: 3, repMin: 10, repMax: 15 },
          { exerciseRef: 'trizeps_strecken', targetSets: 2, repMin: 10, repMax: 15 },
          { exerciseRef: 'enges_bankdruecken', targetSets: 2, repMin: 8, repMax: 12 },
          { exerciseRef: 'trizeps_ueberkopf', targetSets: 3, repMin: 10, repMax: 15 },
        ],
      },
      {
        label: 'Tag 3 · Beine A',
        items: [
          { exerciseRef: 'seitheben_kh', targetSets: 4, repMin: 12, repMax: 15 },
          { exerciseRef: BASE_REF.adduktor, targetSets: 3, repMin: 10, repMax: 15 },
          { exerciseRef: 'kniebeuge_lh', targetSets: 3, repMin: 6, repMax: 10 },
          { exerciseRef: 'rdl_lh', targetSets: 3, repMin: 8, repMax: 12 },
          { exerciseRef: BASE_REF.beinstrecker, targetSets: 4, repMin: 10, repMax: 15 },
          { exerciseRef: 'beinbeuger_sitzend', targetSets: 4, repMin: 10, repMax: 15 },
          { exerciseRef: 'wadenheben_stehend', targetSets: 5, repMin: 10, repMax: 15 },
        ],
      },
      {
        label: 'Tag 4 · Brust & Rücken B',
        items: [
          { exerciseRef: BASE_REF.crunchesKabel, targetSets: 3, repMin: 10, repMax: 15 },
          { exerciseRef: 'beinheben', targetSets: 3, repMin: 10, repMax: 15 },
          { exerciseRef: BASE_REF.lhSchraeg, targetSets: 3, repMin: 8, repMax: 12 },
          { exerciseRef: BASE_REF.cableFlysUnten, targetSets: 2, repMin: 10, repMax: 15 },
          { exerciseRef: BASE_REF.cableCrossMitte, targetSets: 2, repMin: 10, repMax: 15 },
          { exerciseRef: 'high_row_brust', targetSets: 3, repMin: 8, repMax: 12 },
          { exerciseRef: 'low_row_brust', targetSets: 3, repMin: 8, repMax: 12 },
          { exerciseRef: 'latzug', targetSets: 3, repMin: 8, repMax: 12 },
        ],
      },
      {
        label: 'Tag 5 · Schultern & Arme B',
        items: [
          { exerciseRef: 'seitheben_kh', targetSets: 3, repMin: 12, repMax: 15 },
          { exerciseRef: 'schulterdruecken_kh', targetSets: 3, repMin: 8, repMax: 12 },
          { exerciseRef: BASE_REF.reversePecDeck, targetSets: 3, repMin: 12, repMax: 15 },
          { exerciseRef: 'bizeps_curls_vor_koerper', targetSets: 4, repMin: 10, repMax: 15 },
          { exerciseRef: 'hammer_curls_hinter_koerper', targetSets: 3, repMin: 10, repMax: 15 },
          { exerciseRef: 'trizeps_strecken', targetSets: 2, repMin: 10, repMax: 15 },
          { exerciseRef: 'enges_bankdruecken', targetSets: 2, repMin: 8, repMax: 12 },
          { exerciseRef: 'trizeps_ueberkopf', targetSets: 3, repMin: 10, repMax: 15 },
        ],
      },
      {
        label: 'Tag 6 · Beine B',
        items: [
          { exerciseRef: BASE_REF.crunchesKabel, targetSets: 3, repMin: 10, repMax: 15 },
          { exerciseRef: 'beinheben', targetSets: 3, repMin: 10, repMax: 15 },
          { exerciseRef: 'seitheben_kh', targetSets: 4, repMin: 12, repMax: 15 },
          { exerciseRef: BASE_REF.adduktor, targetSets: 3, repMin: 10, repMax: 15 },
          { exerciseRef: BASE_REF.beinpresse, targetSets: 3, repMin: 8, repMax: 12 },
          { exerciseRef: 'rdl_kh', targetSets: 3, repMin: 8, repMax: 12 },
          { exerciseRef: BASE_REF.beinstrecker, targetSets: 4, repMin: 10, repMax: 15 },
          { exerciseRef: 'beinbeuger_sitzend', targetSets: 4, repMin: 10, repMax: 15 },
          { exerciseRef: 'wadenheben_stehend', targetSets: 5, repMin: 10, repMax: 15 },
        ],
      },
    ],
  },

  // 2. Ganzkörper 3×/Woche
  {
    name: 'Ganzkörper (3×/Woche)',
    notes: '3-Tage Ganzkörper-Plan mit Wellen-Periodisierung (6 / 8 / 10 Wdh.)',
    days: [
      {
        label: 'GK A1',
        items: [
          { exerciseRef: 'kniebeuge_lh', targetSets: 3, repMin: 6, repMax: 6 },
          { exerciseRef: BASE_REF.lhBank, targetSets: 3, repMin: 6, repMax: 6 },
          { exerciseRef: 'rudern_brust', targetSets: 3, repMin: 6, repMax: 6 },
          { exerciseRef: 'rdl_lh', targetSets: 4, repMin: 6, repMax: 6 },
          { exerciseRef: 'latzug', targetSets: 3, repMin: 6, repMax: 6 },
          { exerciseRef: BASE_REF.butterflyMaschine, targetSets: 2, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'seitheben_kh', targetSets: 5, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_strecken', targetSets: 3, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_lh', targetSets: 4, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'wadenheben_stehend', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.crunchesKabel, targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
        ],
      },
      {
        label: 'GK A2',
        items: [
          { exerciseRef: BASE_REF.lhSchraeg, targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: 'rudern_bauch', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.beinpresse, targetSets: 4, repMin: 8, repMax: 8 },
          { exerciseRef: 'latzug', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.beinbeugerLiegend, targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.butterflyMaschine, targetSets: 2, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'facepulls', targetSets: 5, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_ueberkopf', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_lh', targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'wadenheben_stehend', targetSets: 4, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.crunchesKabel, targetSets: 3, repMin: 12, repMax: 12, cues: 'RIR 2' },
        ],
      },
      {
        label: 'GK A3',
        items: [
          { exerciseRef: 'kniebeuge_lh', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.lhBank, targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: 'rudern_brust', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.lhSchraeg, targetSets: 2, repMin: 10, repMax: 10 },
          { exerciseRef: 'latzug', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.beinbeugerLiegend, targetSets: 3, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'seitheben_kh', targetSets: 5, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_strecken', targetSets: 3, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_lh', targetSets: 3, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'wadenheben_stehend', targetSets: 3, repMin: 15, repMax: 15, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.crunchesKabel, targetSets: 4, repMin: 15, repMax: 15, cues: 'RIR 2' },
        ],
      },
    ],
  },

  // 3. Kurzhantel Ganzkörper (3×/Woche)
  {
    name: 'Kurzhantel Ganzkörper (3×/Woche)',
    notes: 'Reiner Kurzhantel- & Körpergewichts-GK – ideal für Home-Gym oder Reisen',
    days: [
      {
        label: 'KH GK A1',
        items: [
          { exerciseRef: 'bulgarian_split_squats', targetSets: 3, repMin: 6, repMax: 6 },
          { exerciseRef: BASE_REF.khBank, targetSets: 3, repMin: 6, repMax: 6 },
          { exerciseRef: 'rudern_brust_kh', targetSets: 3, repMin: 6, repMax: 6 },
          { exerciseRef: 'rdl_kh', targetSets: 4, repMin: 6, repMax: 6 },
          { exerciseRef: 'klimmzuege_frei', targetSets: 3, repMin: 6, repMax: 6 },
          { exerciseRef: BASE_REF.khFliegendeFlach, targetSets: 2, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'seitheben_kh', targetSets: 5, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'french_press_kh', targetSets: 3, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_kh', targetSets: 4, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'wadenheben_einbeinig', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.crunchesKabel, targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
        ],
      },
      {
        label: 'KH GK A2',
        items: [
          { exerciseRef: BASE_REF.khSchraeg, targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: 'rudern_bauch_kh', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: 'ausfallschritte_kh', targetSets: 4, repMin: 8, repMax: 8 },
          { exerciseRef: 'klimmzuege_frei', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: 'nordic_ham_curls', targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.khFliegendeUnten, targetSets: 2, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'seitheben_vorgebeugt', targetSets: 5, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_ueberkopf', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'hammer_curls', targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'wadenheben_einbeinig', targetSets: 4, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'beinheben', targetSets: 3, repMin: 12, repMax: 12, cues: 'RIR 2' },
        ],
      },
      {
        label: 'KH GK A3',
        items: [
          { exerciseRef: 'bulgarian_split_squats', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.khBank, targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: 'rudern_brust_kh', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.khSchraeg, targetSets: 2, repMin: 10, repMax: 10 },
          { exerciseRef: 'klimmzuege_frei', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: 'rdl_kh', targetSets: 3, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'seitheben_kh', targetSets: 5, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'french_press_kh', targetSets: 3, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_kh', targetSets: 3, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'wadenheben_einbeinig', targetSets: 3, repMin: 15, repMax: 15, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.crunchesKabel, targetSets: 4, repMin: 15, repMax: 15, cues: 'RIR 2' },
        ],
      },
    ],
  },

  // 4. OK / UK 4×/Woche
  {
    name: 'OK / UK (4×/Woche)',
    notes: '4-Tage Oberkörper / Unterkörper Split für Fortgeschrittene (8 & 10 Wdh.)',
    days: [
      {
        label: 'OK 1',
        items: [
          { exerciseRef: BASE_REF.lhBank, targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: 'rudern_brust', targetSets: 4, repMin: 8, repMax: 8 },
          { exerciseRef: 'latzug', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.butterflyMaschine, targetSets: 3, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'seitheben_kh', targetSets: 5, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'facepulls', targetSets: 5, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_strecken', targetSets: 4, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_kh', targetSets: 4, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'shrugs', targetSets: 4, repMin: 8, repMax: 8, cues: 'RIR 2' },
        ],
      },
      {
        label: 'UK 1',
        items: [
          { exerciseRef: 'kniebeuge_lh', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.beinpresse, targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: 'rdl_lh', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.beinbeugerLiegend, targetSets: 3, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'wadenheben_stehend', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.crunchesKabel, targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
        ],
      },
      {
        label: 'OK 2',
        items: [
          { exerciseRef: BASE_REF.lhBank, targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: 'rudern_bauch', targetSets: 4, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.lhSchraeg, targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: 'latzug', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.reversePecDeck, targetSets: 5, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_kh', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_ueberkopf', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'seitheben_kh', targetSets: 5, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'shrugs', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
        ],
      },
      {
        label: 'UK 2',
        items: [
          { exerciseRef: 'kniebeuge_lh', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.beinpresse, targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: 'rdl_lh', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.beinbeugerLiegend, targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'wadenheben_stehend', targetSets: 4, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.crunchesKabel, targetSets: 4, repMin: 12, repMax: 12, cues: 'RIR 2' },
        ],
      },
    ],
  },

  // 5. OK / UK 5–6×/Woche
  {
    name: 'OK / UK (5–6×/Woche)',
    notes: '6-Tage Oberkörper / Unterkörper Split mit 3× Frequenz (6 / 8 / 10 Wdh.)',
    days: [
      {
        label: 'OK 1',
        items: [
          { exerciseRef: BASE_REF.lhBank, targetSets: 3, repMin: 6, repMax: 6 },
          { exerciseRef: 'rudern_brust', targetSets: 3, repMin: 6, repMax: 6 },
          { exerciseRef: 'latzug', targetSets: 3, repMin: 6, repMax: 6 },
          { exerciseRef: BASE_REF.butterflyMaschine, targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'seitheben_kh', targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'facepulls', targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_strecken', targetSets: 3, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_kh', targetSets: 3, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'shrugs', targetSets: 4, repMin: 8, repMax: 8, cues: 'RIR 2' },
        ],
      },
      {
        label: 'UK 1',
        items: [
          { exerciseRef: 'kniebeuge_lh', targetSets: 3, repMin: 6, repMax: 6 },
          { exerciseRef: BASE_REF.beinpresse, targetSets: 2, repMin: 6, repMax: 6 },
          { exerciseRef: 'rdl_lh', targetSets: 2, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.beinbeugerLiegend, targetSets: 2, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'wadenheben_stehend', targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.crunchesKabel, targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
        ],
      },
      {
        label: 'OK 2',
        items: [
          { exerciseRef: BASE_REF.lhSchraeg, targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: 'rudern_bauch', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: 'military_press', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: 'latzug', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.butterflyMaschine, targetSets: 2, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.reversePecDeck, targetSets: 3, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_kh', targetSets: 4, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_ueberkopf', targetSets: 3, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'seitheben_kh', targetSets: 3, repMin: 8, repMax: 8, cues: 'RIR 2' },
        ],
      },
      {
        label: 'UK 2',
        items: [
          { exerciseRef: 'kniebeuge_lh', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.beinpresse, targetSets: 2, repMin: 8, repMax: 8 },
          { exerciseRef: 'rdl_lh', targetSets: 2, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.beinbeugerLiegend, targetSets: 2, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'wadenheben_stehend', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.crunchesKabel, targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
        ],
      },
      {
        label: 'OK 3',
        items: [
          { exerciseRef: BASE_REF.lhBank, targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: 'rudern_brust', targetSets: 2, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.lhSchraeg, targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: 'latzug', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: 'seitheben_kh', targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.reversePecDeck, targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_kh', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_strecken', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'shrugs', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
        ],
      },
      {
        label: 'UK 3',
        items: [
          { exerciseRef: 'kniebeuge_lh', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.beinpresse, targetSets: 2, repMin: 10, repMax: 10 },
          { exerciseRef: 'rdl_lh', targetSets: 2, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.beinbeugerLiegend, targetSets: 2, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'wadenheben_stehend', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.crunchesKabel, targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
        ],
      },
    ],
  },

  // 6. OK / UK + Push / Pull / Beine Hybrid (5×/Woche)
  {
    name: 'OK / UK + PPL (5×/Woche)',
    notes: '5-Tage Hybrid-Split: OK · UK · Push · Pull · Beine',
    days: [
      {
        label: 'OK 1',
        items: [
          { exerciseRef: BASE_REF.lhBank, targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: 'rudern_brust', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: 'latzug', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.butterflyMaschine, targetSets: 3, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'seitheben_kh', targetSets: 5, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'facepulls', targetSets: 4, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_strecken', targetSets: 4, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_maschine', targetSets: 4, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'shrugs', targetSets: 3, repMin: 8, repMax: 8, cues: 'RIR 2' },
        ],
      },
      {
        label: 'UK 1',
        items: [
          { exerciseRef: 'kniebeuge_lh', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.beinpresse, targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: 'rdl_lh', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.beinbeugerLiegend, targetSets: 3, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'wadenheben_stehend', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.crunchesKabel, targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Push',
        items: [
          { exerciseRef: BASE_REF.lhBank, targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.lhSchraeg, targetSets: 2, repMin: 10, repMax: 10 },
          { exerciseRef: 'schulterdruecken_kh', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.butterflyMaschine, targetSets: 2, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'seitheben_kh', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_strecken', targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_ueberkopf', targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Pull',
        items: [
          { exerciseRef: 'rudern_bauch', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: 'latzug', targetSets: 2, repMin: 10, repMax: 10 },
          { exerciseRef: 'rudern_brust', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.reversePecDeck, targetSets: 5, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'shrugs', targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_lh', targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_maschine', targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Beine',
        items: [
          { exerciseRef: 'kniebeuge_lh', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.beinpresse, targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: 'rdl_lh', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.beinbeugerLiegend, targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'wadenheben_stehend', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.crunchesKabel, targetSets: 4, repMin: 12, repMax: 12, cues: 'RIR 2' },
        ],
      },
    ],
  },

  // 7. Push / Pull / Beine Klassik (5–6×/Woche)
  {
    name: 'Push / Pull / Beine Klassik (5–6×)',
    notes: '6-Tage PPL mit Grundübungs-Fokus (Bankdrücken, Kreuzheben, Kniebeuge, Ausfallschritte)',
    days: [
      {
        label: 'Push A1',
        items: [
          { exerciseRef: BASE_REF.lhBank, targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.khSchraeg, targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: 'schulterdruecken_maschine', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.cableCrossMitte, targetSets: 2, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'seitheben_kh', targetSets: 4, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_strecken', targetSets: 2, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_ueberkopf', targetSets: 2, repMin: 8, repMax: 8, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Pull A1',
        items: [
          { exerciseRef: 'kreuzheben_lh', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: 'klimmzuege_frei', targetSets: 2, repMin: 8, repMax: 8 },
          { exerciseRef: 'rudern_bauch', targetSets: 2, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.reversePecDeck, targetSets: 3, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'seitheben_vorgebeugt', targetSets: 4, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_lh', targetSets: 2, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_maschine', targetSets: 2, repMin: 8, repMax: 8, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Beine A1',
        items: [
          { exerciseRef: 'kniebeuge_lh', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.beinstrecker, targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: 'rdl_lh', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.beinbeugerLiegend, targetSets: 3, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'wadenheben_stehend', targetSets: 5, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'ausfallschritte_kh', targetSets: 2, repMin: 10, repMax: 10, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Push A2',
        items: [
          { exerciseRef: BASE_REF.lhBank, targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.khSchraeg, targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: 'schulterdruecken_maschine', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.cableCrossMitte, targetSets: 2, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'seitheben_kh', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_strecken', targetSets: 2, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_ueberkopf', targetSets: 2, repMin: 10, repMax: 10, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Pull A2',
        items: [
          { exerciseRef: 'kreuzheben_lh', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: 'klimmzuege_frei', targetSets: 2, repMin: 10, repMax: 10 },
          { exerciseRef: 'rudern_bauch', targetSets: 2, repMin: 10, repMax: 10 },
          { exerciseRef: 'facepulls', targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'seitheben_vorgebeugt', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_lh', targetSets: 2, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_maschine', targetSets: 2, repMin: 10, repMax: 10, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Beine A2',
        items: [
          { exerciseRef: 'kniebeuge_lh', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.beinstrecker, targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: 'rdl_lh', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.beinbeugerLiegend, targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'wadenheben_stehend', targetSets: 5, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'ausfallschritte_kh', targetSets: 2, repMin: 12, repMax: 12, cues: 'RIR 2' },
        ],
      },
    ],
  },

  // 8. Push / Pull / Beine V2 (PPB Neuer Plan)
  {
    name: 'Push / Pull / Beine V2 (6er)',
    notes: '6-Tage PPL-Variante mit Pull Overs, Dips, Frontbeuge, Bulgarian Split Squats & Ab Roller',
    days: [
      {
        label: 'Push A1',
        items: [
          { exerciseRef: BASE_REF.lhBank, targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.lhSchraeg, targetSets: 2, repMin: 8, repMax: 8 },
          { exerciseRef: 'schulterdruecken_kh', targetSets: 2, repMin: 10, repMax: 10 },
          { exerciseRef: 'seitheben_kh', targetSets: 2, repMin: 15, repMax: 15, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.cableCrossMitte, targetSets: 2, repMin: 15, repMax: 15, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_strecken', targetSets: 2, repMin: 15, repMax: 15, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_ueberkopf', targetSets: 2, repMin: 15, repMax: 15, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Pull A1',
        items: [
          { exerciseRef: 'latzug', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: 'rudern_bauch', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: 'pull_overs', targetSets: 2, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.reversePecDeck, targetSets: 4, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'shrugs', targetSets: 4, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_lh', targetSets: 4, repMin: 15, repMax: 15, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Beine A1',
        items: [
          { exerciseRef: 'kreuzheben_lh', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: 'kniebeuge_lh', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.beinbeugerLiegend, targetSets: 3, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'bulgarian_split_squats', targetSets: 3, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'ab_roller', targetSets: 3, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'wadenheben_stehend', targetSets: 5, repMin: 10, repMax: 12, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Push A2',
        items: [
          { exerciseRef: BASE_REF.lhSchraeg, targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.lhBank, targetSets: 2, repMin: 8, repMax: 8 },
          { exerciseRef: 'schulterdruecken_kh', targetSets: 2, repMin: 10, repMax: 10 },
          { exerciseRef: 'seitheben_kh', targetSets: 2, repMin: 15, repMax: 15, cues: 'RIR 2' },
          { exerciseRef: 'dips_brust', targetSets: 2, repMin: 15, repMax: 15, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_strecken', targetSets: 2, repMin: 15, repMax: 15, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_ueberkopf', targetSets: 2, repMin: 15, repMax: 15, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Pull A2',
        items: [
          { exerciseRef: 'latzug', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: 'rudern_brust', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: 'pull_overs', targetSets: 2, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'facepulls', targetSets: 4, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'shrugs', targetSets: 4, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_maschine', targetSets: 4, repMin: 15, repMax: 15, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Beine A2',
        items: [
          { exerciseRef: 'frontbeuge', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: 'rdl_lh', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.beinstrecker, targetSets: 3, repMin: 15, repMax: 15, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.beinbeugerLiegend, targetSets: 3, repMin: 15, repMax: 15, cues: 'RIR 2' },
          { exerciseRef: 'ab_roller', targetSets: 3, repMin: 15, repMax: 15, cues: 'RIR 2' },
          { exerciseRef: 'wadenheben_stehend', targetSets: 5, repMin: 10, repMax: 15, cues: 'RIR 2' },
        ],
      },
    ],
  },

  // 9. Push / Pull (4×/Woche)
  {
    name: 'Push / Pull (4×/Woche)',
    notes: '4-Tage Ganzkörper Push/Pull Split (Beine in Push/Pull integriert)',
    days: [
      {
        label: 'Push A1',
        items: [
          { exerciseRef: 'kniebeuge_lh', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.khBank, targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.beinpresse, targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.butterflyMaschine, targetSets: 3, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'seitheben_kh', targetSets: 5, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_strecken', targetSets: 4, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'wadenheben_stehend', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Pull A1',
        items: [
          { exerciseRef: 'rdl_lh', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: 'rudern_bauch', targetSets: 4, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.beinbeugerLiegend, targetSets: 3, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'latzug', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: 'facepulls', targetSets: 5, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_kh', targetSets: 4, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'shrugs', targetSets: 4, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.crunchesKabel, targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Push A2',
        items: [
          { exerciseRef: BASE_REF.khBank, targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: 'kniebeuge_lh', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.lhSchraeg, targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.beinstrecker, targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'seitheben_kh', targetSets: 5, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_ueberkopf', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'wadenheben_stehend', targetSets: 4, repMin: 12, repMax: 12, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Pull A2',
        items: [
          { exerciseRef: 'rudern_brust', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: 'rdl_lh', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: 'latzug', targetSets: 4, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.beinbeugerLiegend, targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.reversePecDeck, targetSets: 5, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_kh', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'shrugs', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.crunchesKabel, targetSets: 4, repMin: 12, repMax: 12, cues: 'RIR 2' },
        ],
      },
    ],
  },

  // 10. Push / Pull (5–6×/Woche)
  {
    name: 'Push / Pull (5–6×/Woche)',
    notes: '6-Tage Hochfrequenz Push/Pull Split (6 / 8 / 10 Wdh.)',
    days: [
      {
        label: 'Push A1',
        items: [
          { exerciseRef: 'kniebeuge_lh', targetSets: 3, repMin: 6, repMax: 6 },
          { exerciseRef: BASE_REF.lhBank, targetSets: 2, repMin: 6, repMax: 6 },
          { exerciseRef: BASE_REF.beinpresse, targetSets: 2, repMin: 6, repMax: 6 },
          { exerciseRef: BASE_REF.butterflyMaschine, targetSets: 2, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'seitheben_kh', targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_strecken', targetSets: 4, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'wadenheben_stehend', targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Pull A1',
        items: [
          { exerciseRef: 'rdl_lh', targetSets: 2, repMin: 6, repMax: 6 },
          { exerciseRef: 'rudern_bauch', targetSets: 2, repMin: 6, repMax: 6 },
          { exerciseRef: BASE_REF.beinbeugerLiegend, targetSets: 2, repMin: 6, repMax: 6, cues: 'RIR 2' },
          { exerciseRef: 'latzug', targetSets: 3, repMin: 6, repMax: 6 },
          { exerciseRef: 'facepulls', targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_kh', targetSets: 3, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'shrugs', targetSets: 3, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.crunchesKabel, targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Push A2',
        items: [
          { exerciseRef: BASE_REF.lhSchraeg, targetSets: 2, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.beinpresse, targetSets: 2, repMin: 8, repMax: 8 },
          { exerciseRef: 'military_press', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.beinstrecker, targetSets: 2, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.butterflyMaschine, targetSets: 2, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'seitheben_kh', targetSets: 3, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_ueberkopf', targetSets: 4, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'wadenheben_stehend', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Pull A2',
        items: [
          { exerciseRef: 'rdl_lh', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: 'rudern_brust', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.beinbeugerLiegend, targetSets: 2, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'latzug', targetSets: 2, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.reversePecDeck, targetSets: 3, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_kh', targetSets: 4, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: 'shrugs', targetSets: 3, repMin: 8, repMax: 8, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.crunchesKabel, targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Push A3',
        items: [
          { exerciseRef: BASE_REF.lhBank, targetSets: 2, repMin: 10, repMax: 10 },
          { exerciseRef: 'kniebeuge_lh', targetSets: 2, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.lhSchraeg, targetSets: 2, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.beinstrecker, targetSets: 2, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'seitheben_kh', targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_strecken', targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'wadenheben_stehend', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Pull A3',
        items: [
          { exerciseRef: 'rudern_bauch', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: 'rdl_lh', targetSets: 2, repMin: 10, repMax: 10 },
          { exerciseRef: 'latzug', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.beinbeugerLiegend, targetSets: 2, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'facepulls', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_kh', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'shrugs', targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.crunchesKabel, targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
        ],
      },
    ],
  },

  // 11. Booty Fokus Push / Pull (4×/Woche)
  {
    name: 'Booty Fokus Push / Pull (4×/Woche)',
    notes: '4-Tage Push/Pull mit Gesäß- & Bein-Spezialisierung (Hip Thrust, Kickbacks, Bulgarian Split Squats, Sumo)',
    days: [
      {
        label: 'Push A1',
        items: [
          { exerciseRef: 'kniebeuge_lh', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.lhSchraeg, targetSets: 4, repMin: 8, repMax: 8 },
          { exerciseRef: 'bulgarian_split_squats', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: 'seitheben_kh', targetSets: 5, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.beinstrecker, targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_strecken', targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'wadenheben_stehend', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Pull A1',
        items: [
          { exerciseRef: 'rdl_lh', targetSets: 4, repMin: 8, repMax: 8 },
          { exerciseRef: 'latzug', targetSets: 4, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.hipThrust, targetSets: 4, repMin: 8, repMax: 8 },
          { exerciseRef: 'rudern_bauch', targetSets: 3, repMin: 8, repMax: 8 },
          { exerciseRef: BASE_REF.beinbeugerLiegend, targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'facepulls', targetSets: 4, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'kickbacks_kabel', targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_kh', targetSets: 3, repMin: 10, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.crunchesKabel, targetSets: 5, repMin: 10, repMax: 10, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Push A2',
        items: [
          { exerciseRef: 'kniebeuge_lh', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.lhSchraeg, targetSets: 4, repMin: 10, repMax: 10 },
          { exerciseRef: 'bulgarian_split_squats', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: 'seitheben_kh', targetSets: 5, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.beinstrecker, targetSets: 3, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_ueberkopf', targetSets: 3, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'wadenheben_stehend', targetSets: 4, repMin: 12, repMax: 12, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Pull A2',
        items: [
          { exerciseRef: 'sumo_kreuzheben', targetSets: 4, repMin: 10, repMax: 10 },
          { exerciseRef: 'latzug', targetSets: 4, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.hipThrust, targetSets: 4, repMin: 10, repMax: 10 },
          { exerciseRef: 'rudern_brust', targetSets: 3, repMin: 10, repMax: 10 },
          { exerciseRef: BASE_REF.reversePecDeck, targetSets: 4, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.beinbeugerLiegend, targetSets: 3, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_kh', targetSets: 3, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'kickbacks_kabel', targetSets: 3, repMin: 12, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.crunchesKabel, targetSets: 5, repMin: 12, repMax: 12, cues: 'RIR 2' },
        ],
      },
    ],
  },

  // 12. Arnold / PPL Hybrid (Johannes Plan – Blatt 1)
  {
    name: 'Arnold / PPL Hybrid (6er)',
    notes: '6-Tage Hybrid aus Arnold-Split (Tag 1–3) und Push/Pull/Beine (Tag 4–6)',
    days: [
      {
        label: 'Brust & Rücken',
        items: [
          { exerciseRef: BASE_REF.lhBank, targetSets: 3, repMin: 8, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'latzug', targetSets: 3, repMin: 8, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.lhSchraeg, targetSets: 3, repMin: 8, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'rudern_bauch', targetSets: 2, repMin: 10, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'rudern_brust', targetSets: 2, repMin: 10, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.cableCrossMitte, targetSets: 3, repMin: 15, repMax: 20, cues: 'RIR 2' },
          { exerciseRef: 'pull_overs', targetSets: 3, repMin: 15, repMax: 20, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Schultern & Arme',
        items: [
          { exerciseRef: 'seitheben_kh', targetSets: 3, repMin: 15, repMax: 20, cues: 'RIR 2' },
          { exerciseRef: 'schulterdruecken_kh', targetSets: 3, repMin: 8, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.reversePecDeck, targetSets: 3, repMin: 15, repMax: 20, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_vor_koerper', targetSets: 2, repMin: 15, repMax: 20, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_strecken', targetSets: 2, repMin: 15, repMax: 20, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_hinter_koerper', targetSets: 2, repMin: 15, repMax: 20, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_ueberkopf', targetSets: 2, repMin: 15, repMax: 20, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Beine 1',
        items: [
          { exerciseRef: 'kniebeuge_lh', targetSets: 2, repMin: 8, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'rdl_lh', targetSets: 3, repMin: 8, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.beinstrecker, targetSets: 2, repMin: 10, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'beinbeuger_sitzend', targetSets: 3, repMin: 10, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.crunchesKabel, targetSets: 5, repMin: 12, repMax: 15, cues: 'RIR 2' },
          { exerciseRef: 'wadenheben_stehend', targetSets: 5, repMin: 10, repMax: 15, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Push',
        items: [
          { exerciseRef: BASE_REF.lhSchraeg, targetSets: 3, repMin: 10, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'dips_brust', targetSets: 3, repMin: 10, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.cableCrossMitte, targetSets: 3, repMin: 10, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'seitheben_kh', targetSets: 3, repMin: 12, repMax: 15, cues: 'RIR 2' },
          { exerciseRef: 'schulterdruecken_kh', targetSets: 3, repMin: 10, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_strecken', targetSets: 2, repMin: 12, repMax: 15, cues: 'RIR 2' },
          { exerciseRef: 'trizeps_ueberkopf', targetSets: 2, repMin: 12, repMax: 15, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Pull',
        items: [
          { exerciseRef: 'rudern_bauch', targetSets: 2, repMin: 8, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'rudern_brust', targetSets: 2, repMin: 8, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'latzug', targetSets: 3, repMin: 10, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: 'facepulls', targetSets: 3, repMin: 15, repMax: 20, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_vor_koerper', targetSets: 2, repMin: 12, repMax: 15, cues: 'RIR 2' },
          { exerciseRef: 'bizeps_curls_hinter_koerper', targetSets: 2, repMin: 12, repMax: 15, cues: 'RIR 2' },
        ],
      },
      {
        label: 'Beine 2',
        items: [
          { exerciseRef: BASE_REF.beinpresse, targetSets: 2, repMin: 8, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'sumo_kreuzheben', targetSets: 2, repMin: 8, repMax: 10, cues: 'RIR 2' },
          { exerciseRef: 'bulgarian_split_squats', targetSets: 3, repMin: 10, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.beinbeugerLiegend, targetSets: 3, repMin: 10, repMax: 12, cues: 'RIR 2' },
          { exerciseRef: BASE_REF.crunchesKabel, targetSets: 5, repMin: 12, repMax: 15, cues: 'RIR 2' },
          { exerciseRef: 'wadenheben_stehend', targetSets: 3, repMin: 12, repMax: 15, cues: 'RIR 2' },
        ],
      },
    ],
  },

  // 13. Push / Pull / Beine Fokus (Johannes Plan – Blatt 2)
  {
    name: 'Push / Pull / Beine Fokus (6er)',
    notes: '6-Tage PPL mit V-Squat, Hyperextensions, Abduktoren/Adduktoren & engem/weitem Latzug',
    days: [
      {
        label: 'Push 1',
        items: [
          { exerciseRef: BASE_REF.lhSchraeg, targetSets: 2, repMin: 8, repMax: 10 },
          { exerciseRef: 'dips_brust', targetSets: 2, repMin: 8, repMax: 10 },
          { exerciseRef: BASE_REF.cableCrossMitte, targetSets: 3, repMin: 8, repMax: 10 },
          { exerciseRef: 'seitheben_kh', targetSets: 3, repMin: 10, repMax: 12 },
          { exerciseRef: BASE_REF.seithebenKabel, targetSets: 3, repMin: 10, repMax: 12 },
          { exerciseRef: 'trizeps_strecken', targetSets: 3, repMin: 10, repMax: 12 },
          { exerciseRef: 'trizeps_ueberkopf', targetSets: 3, repMin: 10, repMax: 12 },
        ],
      },
      {
        label: 'Pull 1',
        items: [
          { exerciseRef: 'latzug_eng', targetSets: 2, repMin: 8, repMax: 10 },
          { exerciseRef: 'latzug_weit', targetSets: 2, repMin: 8, repMax: 10 },
          { exerciseRef: 'rudern_bauch', targetSets: 2, repMin: 10, repMax: 12 },
          { exerciseRef: 'rudern_brust', targetSets: 2, repMin: 10, repMax: 12 },
          { exerciseRef: 'facepulls', targetSets: 3, repMin: 15, repMax: 20 },
          { exerciseRef: 'bizeps_curls_vor_koerper', targetSets: 3, repMin: 10, repMax: 12 },
          { exerciseRef: 'bizeps_curls_hinter_koerper', targetSets: 3, repMin: 10, repMax: 12 },
        ],
      },
      {
        label: 'Beine 1',
        items: [
          { exerciseRef: 'hyperextensions', targetSets: 3, repMin: 8, repMax: 10 },
          { exerciseRef: 'beinbeuger_sitzend', targetSets: 4, repMin: 10, repMax: 12 },
          { exerciseRef: BASE_REF.beinpresse, targetSets: 3, repMin: 8, repMax: 10 },
          { exerciseRef: BASE_REF.beinstrecker, targetSets: 3, repMin: 10, repMax: 12 },
          { exerciseRef: 'abduktorenmaschine', targetSets: 2, repMin: 12, repMax: 20, cues: 'AMRAP' },
          { exerciseRef: BASE_REF.adduktor, targetSets: 2, repMin: 12, repMax: 20, cues: 'AMRAP' },
          { exerciseRef: BASE_REF.crunchesKabel, targetSets: 3, repMin: 12, repMax: 15 },
          { exerciseRef: 'wadenheben_stehend', targetSets: 3, repMin: 12, repMax: 15 },
        ],
      },
      {
        label: 'Push 2',
        items: [
          { exerciseRef: BASE_REF.lhBank, targetSets: 2, repMin: 8, repMax: 10 },
          { exerciseRef: 'dips_brust', targetSets: 2, repMin: 8, repMax: 10 },
          { exerciseRef: BASE_REF.cableCrossMitte, targetSets: 3, repMin: 8, repMax: 10 },
          { exerciseRef: 'frontheben', targetSets: 3, repMin: 10, repMax: 12 },
          { exerciseRef: BASE_REF.seithebenKabel, targetSets: 3, repMin: 10, repMax: 12 },
          { exerciseRef: 'trizeps_strecken', targetSets: 3, repMin: 10, repMax: 12 },
          { exerciseRef: 'trizeps_ueberkopf', targetSets: 3, repMin: 10, repMax: 12 },
        ],
      },
      {
        label: 'Pull 2',
        items: [
          { exerciseRef: 'rudern_bauch', targetSets: 2, repMin: 8, repMax: 10 },
          { exerciseRef: 'rudern_brust', targetSets: 2, repMin: 8, repMax: 10 },
          { exerciseRef: 'latzug_eng', targetSets: 2, repMin: 10, repMax: 12 },
          { exerciseRef: 'latzug_weit', targetSets: 2, repMin: 10, repMax: 12 },
          { exerciseRef: 'facepulls', targetSets: 5, repMin: 15, repMax: 20 },
          { exerciseRef: 'bizeps_curls_vor_koerper', targetSets: 3, repMin: 12, repMax: 15 },
          { exerciseRef: 'bizeps_curls_hinter_koerper', targetSets: 3, repMin: 12, repMax: 15 },
        ],
      },
      {
        label: 'Beine 2',
        items: [
          { exerciseRef: 'v_squat', targetSets: 3, repMin: 8, repMax: 10 },
          { exerciseRef: 'bulgarian_split_squats', targetSets: 4, repMin: 10, repMax: 12 },
          { exerciseRef: 'hyperextensions', targetSets: 3, repMin: 8, repMax: 10 },
          { exerciseRef: BASE_REF.beinbeugerLiegend, targetSets: 3, repMin: 10, repMax: 12 },
          { exerciseRef: 'abduktorenmaschine', targetSets: 2, repMin: 12, repMax: 20, cues: 'AMRAP' },
          { exerciseRef: BASE_REF.adduktor, targetSets: 2, repMin: 12, repMax: 20, cues: 'AMRAP' },
          { exerciseRef: BASE_REF.crunchesKabel, targetSets: 3, repMin: 12, repMax: 15 },
          { exerciseRef: 'wadenheben_stehend', targetSets: 3, repMin: 12, repMax: 15 },
        ],
      },
    ],
  },
];

function getLastInsertId(db: Database): number {
  const res = db.exec('SELECT last_insert_rowid()');
  return Number(res[0]?.values[0]?.[0] ?? 0);
}

function normalizeLookupKey(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

function parseDesignOverrides(raw: string | null | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Fallback auf leeres Objekt
  }
  return {};
}

export interface CatalogPackSyncResult {
  applied: boolean;
  addedExercises: number;
  addedPrograms: number;
}

/**
 * Spielt das Excel-Übungs- und Trainingsplan-Paket einmalig & nicht-destruktiv ein.
 * Funktioniert sowohl bei einer brandneuen DB als auch bei einer bereits genutzten
 * Smartphone-Datenbank (ohne bestehende Workouts, Tageswerte oder den aktiven Split anzufassen).
 */
export function syncBuiltInCatalogAndPlans(db: Database): CatalogPackSyncResult {
  const settingsRes = db.exec(
    'SELECT design_overrides_json FROM app_settings WHERE id = 1 LIMIT 1'
  );
  const rawOverrides = settingsRes[0]?.values[0]?.[0];
  const overrides = parseDesignOverrides(
    rawOverrides !== null && rawOverrides !== undefined ? String(rawOverrides) : null
  );
  const appliedPacks = Array.isArray(overrides.catalog_packs)
    ? overrides.catalog_packs.map((entry) => String(entry))
    : [];

  if (appliedPacks.includes(EXCEL_CATALOG_PACK_ID)) {
    return { applied: false, addedExercises: 0, addedPrograms: 0 };
  }

  let addedExercises = 0;
  let addedPrograms = 0;

  db.run('BEGIN TRANSACTION');
  try {
    // 1. Muskelgruppen-Map aufbauen (fehlende Gruppen ggf. ergänzen)
    const mgRes = db.exec('SELECT id, name FROM muscle_groups');
    const mgIds = new Map<string, number>();
    for (const row of mgRes[0]?.values ?? []) {
      mgIds.set(normalizeLookupKey(String(row[1])), Number(row[0]));
    }

    const ensureMuscleGroup = (name: string): number => {
      const key = normalizeLookupKey(name);
      const existing = mgIds.get(key);
      if (existing) return existing;
      const maxRes = db.exec('SELECT COALESCE(MAX(sort_order), 0) FROM muscle_groups');
      const nextOrder = Number(maxRes[0]?.values[0]?.[0] ?? 0) + 1;
      db.run('INSERT INTO muscle_groups (name, sort_order) VALUES (?, ?)', [
        name,
        nextOrder,
      ]);
      const id = getLastInsertId(db);
      mgIds.set(key, id);
      return id;
    };

    // 2. Bestehende Übungen nach aufgelöstem Anzeigenamen indexieren
    const exRes = db.exec(`
      SELECT id, movement, equipment, load_type, bench_angle, body_position, cable_height, variant_note, display_name
      FROM exercises
    `);
    const exerciseByDisplayName = new Map<string, number>();
    for (const row of exRes[0]?.values ?? []) {
      const id = Number(row[0]);
      const resolved = buildExerciseDisplayName({
        movement: String(row[1]),
        equipment: String(row[2]),
        load_type: String(row[3]),
        bench_angle: row[4] ? String(row[4]) : null,
        body_position: row[5] ? String(row[5]) : null,
        cable_height: row[6] ? String(row[6]) : null,
        variant_note: row[7] ? String(row[7]) : null,
        display_name: row[8] ? String(row[8]) : null,
      });
      exerciseByDisplayName.set(normalizeLookupKey(resolved), id);
      if (row[8]) {
        exerciseByDisplayName.set(normalizeLookupKey(String(row[8])), id);
      }
    }

    // 3. Zusätzliche Übungen aus den 21 Excel-Plänen einfügen (nur wenn noch nicht vorhanden)
    const exerciseByKey = new Map<string, number>();
    for (const def of ADDITIONAL_CATALOG_EXERCISES) {
      const normName = normalizeLookupKey(def.displayName);
      const existingId = exerciseByDisplayName.get(normName);
      if (existingId) {
        exerciseByKey.set(def.key, existingId);
        continue;
      }

      const mgId = ensureMuscleGroup(def.muscleGroup);
      db.run(
        `INSERT INTO exercises (
          movement, primary_muscle_group_id, equipment, load_type,
          bench_angle, body_position, cable_height, variant_note, display_name
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          def.movement,
          mgId,
          def.equipment,
          def.loadType,
          def.benchAngle ?? null,
          def.bodyPosition ?? null,
          def.cableHeight ?? null,
          def.variantNote ?? null,
          def.displayName,
        ]
      );
      const newId = getLastInsertId(db);
      exerciseByKey.set(def.key, newId);
      exerciseByDisplayName.set(normName, newId);
      addedExercises++;
    }

    const resolveExerciseId = (ref: string): number | null => {
      const byKey = exerciseByKey.get(ref);
      if (byKey) return byKey;
      const byName = exerciseByDisplayName.get(normalizeLookupKey(ref));
      if (byName) return byName;
      return null;
    };

    // 4. Bestehende Programme nach Name laden (aktive Auswahl bleibt unberührt!)
    const progRes = db.exec('SELECT name FROM programs');
    const existingProgramNames = new Set<string>(
      (progRes[0]?.values ?? []).map((row) => normalizeLookupKey(String(row[0])))
    );

    const hasActiveRes = db.exec('SELECT COUNT(*) FROM programs WHERE is_active = 1');
    const hasActiveProgram = Number(hasActiveRes[0]?.values[0]?.[0] ?? 0) > 0;

    // 5. Neue Trainingspläne einfügen (immer inaktiv, solange bereits ein aktiver Plan existiert)
    const todayIso = new Date().toISOString().slice(0, 10);
    for (const plan of BUILT_IN_EXCEL_PLANS) {
      const normPlanName = normalizeLookupKey(plan.name);
      if (existingProgramNames.has(normPlanName)) {
        continue;
      }

      db.run(
        'INSERT INTO programs (name, start_date, is_active, notes) VALUES (?, ?, ?, ?)',
        [plan.name, todayIso, hasActiveProgram ? 0 : 1, plan.notes]
      );
      const programId = getLastInsertId(db);
      existingProgramNames.add(normPlanName);
      addedPrograms++;

      plan.days.forEach((day, dayIdx) => {
        const blockName = day.blockName ?? day.label;
        db.run(
          'INSERT INTO workout_templates (program_id, name, sort_order) VALUES (?, ?, ?)',
          [programId, blockName, dayIdx + 1]
        );
        const templateId = getLastInsertId(db);

        db.run(
          'INSERT INTO rotation_days (program_id, day_index, label, is_rest_day) VALUES (?, ?, ?, 0)',
          [programId, dayIdx + 1, day.label]
        );
        const rotationDayId = getLastInsertId(db);

        db.run(
          'INSERT INTO rotation_day_templates (rotation_day_id, template_id, sort_order) VALUES (?, ?, 1)',
          [rotationDayId, templateId]
        );

        let itemOrder = 1;
        for (const item of day.items) {
          const exerciseId = resolveExerciseId(item.exerciseRef);
          if (!exerciseId) {
            throw new Error(
              `Übungsreferenz im Katalog-Seed nicht gefunden: ${item.exerciseRef} (Plan: ${plan.name})`
            );
          }
          db.run(
            `INSERT INTO template_items (
              template_id, item_order, exercise_id, default_setup_id,
              target_sets, rep_min, rep_max, set_scheme_json,
              rest_min_seconds, rest_max_seconds, cues, video_url
            ) VALUES (?, ?, ?, NULL, ?, ?, ?, NULL, ?, ?, ?, NULL)`,
            [
              templateId,
              itemOrder++,
              exerciseId,
              item.targetSets,
              item.repMin,
              item.repMax,
              item.restMin ?? null,
              item.restMax ?? null,
              item.cues ?? null,
            ]
          );
        }
      });
    }

    // 6. Pack-Marker in app_settings.design_overrides_json speichern
    const nextOverrides = {
      ...overrides,
      catalog_packs: [...appliedPacks, EXCEL_CATALOG_PACK_ID],
    };
    db.run('UPDATE app_settings SET design_overrides_json = ? WHERE id = 1', [
      JSON.stringify(nextOverrides),
    ]);

    db.run('COMMIT');
    return { applied: true, addedExercises, addedPrograms };
  } catch (error) {
    db.run('ROLLBACK');
    throw error;
  }
}
