/**
 * Fachmodelle und Konfigurationsregeln für Bereich A (SPEC 3.1–3.5):
 * - Konfigurierbare Feld-Sichtbarkeit (Global → Maschine → Setup)
 * - Standard-Metrik RIR / RPE (Global → Setup-Override)
 * - Übungskatalog (Bewegung × Equipment × Variante)
 * - Maschinen (inkl. Plate Loaded gesamt / pro Seite)
 * - Versionierte Übungs-Setups mit explizitem NULL-Zustand ("nicht vorhanden")
 */

export type EffortType = 'RIR' | 'RPE';

export type EquipmentType =
  | 'kurzhantel'
  | 'langhantel'
  | 'maschine'
  | 'kabelzug'
  | 'multipresse'
  | 'koerpergewicht';

export type ExerciseLoadType = 'frei' | 'plate_loaded' | 'stack_loaded' | 'kabel';
export type MachineLoadType = 'plate_loaded' | 'stack_loaded' | 'kabel';
export type PlateEntryMode = 'total' | 'per_side';
export type BenchAngle = 'flach' | 'schraeg' | 'negativ';
export type BodyPosition = 'sitzend' | 'stehend' | 'liegend';
export type CableHeight = 'oben' | 'mitte' | 'unten';
export type ExecutionType = 'bilateral' | 'unilateral';
export type UnilateralLimb = 'arm' | 'leg' | 'custom';

export type ConfigurableFieldKey =
  | 'effort_input'
  | 'set_type'
  | 'manufacture_year'
  | 'cam_setting'
  | 'seat_height'
  | 'grip_type'
  | 'grip_height'
  | 'grip_width'
  | 'cable_specs'
  | 'tempo'
  | 'rest_seconds'
  | 'intensity_technique';

export type SetupOptionalFieldKey =
  | 'cam_setting'
  | 'seat_height'
  | 'grip_type'
  | 'grip_height'
  | 'grip_width'
  | 'cable_specs';

export type GlobalFieldConfig = Record<ConfigurableFieldKey, boolean> & {
  auto_rotation_enabled?: boolean;
};

/** undefined = von darüberliegender Ebene vererbt; true/false = explizit überschrieben */
export type FieldOverridesMap = Partial<Record<ConfigurableFieldKey, boolean>>;

export interface ConfigurableFieldMeta {
  key: ConfigurableFieldKey;
  label: string;
  hint: string;
  scope: 'maschine' | 'setup' | 'satz';
  placeholder: string;
}

export const CONFIGURABLE_FIELDS: ReadonlyArray<ConfigurableFieldMeta> = [
  {
    key: 'effort_input',
    label: 'RIR / RPE anzeigen',
    hint: 'Satz-Logging · Anstrengung (RIR oder RPE) pro Satz',
    scope: 'satz',
    placeholder: 'z. B. 1 RIR',
  },
  {
    key: 'set_type',
    label: 'Satztypen anzeigen',
    hint: 'Satz-Logging · Arbeitssatz, Top, Back-off, Feeder, Warm-up',
    scope: 'satz',
    placeholder: 'Arbeitssatz',
  },
  {
    key: 'manufacture_year',
    label: 'Baujahr',
    hint: 'Maschine · z. B. 2018',
    scope: 'maschine',
    placeholder: 'z. B. 2018',
  },
  {
    key: 'cam_setting',
    label: 'Cam-Setting',
    hint: 'Setup · Widerstandskurve / Exzenter',
    scope: 'setup',
    placeholder: 'z. B. Stufe 3 / kurz',
  },
  {
    key: 'seat_height',
    label: 'Sitzhöhe',
    hint: 'Setup · Lochung / Position',
    scope: 'setup',
    placeholder: 'z. B. Loch 4',
  },
  {
    key: 'grip_type',
    label: 'Griffart',
    hint: 'Setup · Neutral, Proniert, MAG …',
    scope: 'setup',
    placeholder: 'z. B. Neutral / MAG eng',
  },
  {
    key: 'grip_height',
    label: 'Griffhöhe',
    hint: 'Setup · Höhe der Griffe / Polster',
    scope: 'setup',
    placeholder: 'z. B. Stufe 2',
  },
  {
    key: 'grip_width',
    label: 'Griffbreite',
    hint: 'Setup · Schulterbreit, Ringe …',
    scope: 'setup',
    placeholder: 'z. B. 1 Finger am Ring',
  },
  {
    key: 'cable_specs',
    label: 'Kabelzug',
    hint: 'Setup · Übersetzung, Turmhöhe, Befestigung',
    scope: 'setup',
    placeholder: 'z. B. Höhe 8 · 2:1 · DaisyChain',
  },
  {
    key: 'tempo',
    label: 'Tempo',
    hint: 'Satz-Logging · z. B. 3-1-1-0',
    scope: 'satz',
    placeholder: 'z. B. 3-1-1-0',
  },
  {
    key: 'rest_seconds',
    label: 'Pausenzeit',
    hint: 'Satz-Logging · Satzpause in Sek.',
    scope: 'satz',
    placeholder: 'z. B. 120',
  },
  {
    key: 'intensity_technique',
    label: 'Intensitätstechnik',
    hint: 'Satz-Logging · Rest-Pause, Dropset …',
    scope: 'satz',
    placeholder: 'z. B. Myo-Reps',
  },
];

export const SETUP_OPTIONAL_FIELDS: ReadonlyArray<
  ConfigurableFieldMeta & { key: SetupOptionalFieldKey }
> = CONFIGURABLE_FIELDS.filter(
  (f): f is ConfigurableFieldMeta & { key: SetupOptionalFieldKey } =>
    f.scope === 'setup'
);

export const DEFAULT_GLOBAL_FIELD_CONFIG: GlobalFieldConfig = {
  effort_input: true,
  set_type: true,
  manufacture_year: false,
  cam_setting: true,
  seat_height: true,
  grip_type: true,
  grip_height: false,
  grip_width: false,
  cable_specs: true,
  tempo: false,
  rest_seconds: true,
  intensity_technique: false,
  auto_rotation_enabled: false,
};

export interface CatalogSettings {
  defaultEffortType: EffortType;
  fieldConfig: GlobalFieldConfig;
}

export interface MuscleGroup {
  id: number;
  name: string;
  sortOrder: number;
}

export interface ExerciseRecord {
  id: number;
  movement: string;
  primaryMuscleGroupId: number;
  muscleGroupName: string;
  equipment: EquipmentType;
  loadType: ExerciseLoadType;
  benchAngle: BenchAngle | null;
  bodyPosition: BodyPosition | null;
  cableHeight: CableHeight | null;
  variantNote: string | null;
  displayName: string | null;
  autoDisplayName: string;
  resolvedDisplayName: string;
  isArchived: boolean;
  createdAt: string;
  activeSetupCount: number;
}

export interface ExerciseInput {
  movement: string;
  primaryMuscleGroupId: number;
  equipment: EquipmentType;
  loadType: ExerciseLoadType;
  benchAngle: BenchAngle | null;
  bodyPosition: BodyPosition | null;
  cableHeight: CableHeight | null;
  variantNote: string | null;
  displayName: string | null;
}

export interface MachineRecord {
  id: number;
  name: string;
  manufacturer: string | null;
  manufactureYear: number | null;
  loadType: MachineLoadType | null;
  plateEntryMode: PlateEntryMode | null;
  hasAdjustableCam: boolean;
  fieldOverrides: FieldOverridesMap;
  notes: string | null;
  createdAt: string;
}

export interface MachineInput {
  name: string;
  manufacturer: string | null;
  manufactureYear: number | null;
  loadType: MachineLoadType | null;
  plateEntryMode: PlateEntryMode | null;
  hasAdjustableCam: boolean;
  fieldOverrides: FieldOverridesMap;
  notes: string | null;
}

export interface ExerciseSetupRecord {
  id: number;
  exerciseId: number;
  machineId: number | null;
  machineName: string | null;
  setupLabel: string | null;
  executionType: ExecutionType;
  unilateralLimb: UnilateralLimb | null;
  customLeftLabel: string | null;
  customRightLabel: string | null;
  effortTypeOverride: EffortType | null;
  fieldOverrides: FieldOverridesMap;
  camSetting: string | null;
  seatHeight: string | null;
  gripType: string | null;
  gripHeight: string | null;
  gripWidth: string | null;
  cableSpecs: string | null;
  rootSetupId: number | null;
  version: number;
  isActive: boolean;
  createdAt: string;
}

export interface ExerciseSetupInput {
  exerciseId: number;
  machineId: number | null;
  setupLabel: string | null;
  executionType: ExecutionType;
  unilateralLimb: UnilateralLimb | null;
  customLeftLabel: string | null;
  customRightLabel: string | null;
  effortTypeOverride: EffortType | null;
  fieldOverrides: FieldOverridesMap;
  camSetting: string | null;
  seatHeight: string | null;
  gripType: string | null;
  gripHeight: string | null;
  gripWidth: string | null;
  cableSpecs: string | null;
}

export interface SetupVersionGroup {
  rootId: number;
  active: ExerciseSetupRecord;
  /** Alle Versionen absteigend sortiert (neueste zuerst) */
  versions: ExerciseSetupRecord[];
}

export const EQUIPMENT_OPTIONS: ReadonlyArray<{
  value: EquipmentType;
  label: string;
  defaultLoadType: ExerciseLoadType;
}> = [
  { value: 'kurzhantel', label: 'Kurzhantel', defaultLoadType: 'frei' },
  { value: 'langhantel', label: 'Langhantel', defaultLoadType: 'frei' },
  { value: 'maschine', label: 'Maschine', defaultLoadType: 'stack_loaded' },
  { value: 'kabelzug', label: 'Kabelzug', defaultLoadType: 'kabel' },
  { value: 'multipresse', label: 'Multipresse', defaultLoadType: 'plate_loaded' },
  { value: 'koerpergewicht', label: 'Körpergewicht', defaultLoadType: 'frei' },
];

export const EXERCISE_LOAD_OPTIONS: ReadonlyArray<{
  value: ExerciseLoadType;
  label: string;
  weightLogicHint: string;
}> = [
  {
    value: 'frei',
    label: 'Frei',
    weightLogicHint: 'Kurzhantel = pro Hantel · Langhantel/Körpergewicht = Gesamtgewicht',
  },
  {
    value: 'plate_loaded',
    label: 'Plate Loaded',
    weightLogicHint: 'Aufgelegte Scheiben · je Maschine „gesamt“ oder „pro Seite“',
  },
  {
    value: 'stack_loaded',
    label: 'Stack / Pin',
    weightLogicHint: 'Steckgewicht am Gewichtsturm',
  },
  {
    value: 'kabel',
    label: 'Kabel',
    weightLogicHint: 'Steckgewicht am Kabelturm',
  },
];

export const MACHINE_LOAD_OPTIONS: ReadonlyArray<{
  value: MachineLoadType;
  label: string;
}> = [
  { value: 'plate_loaded', label: 'Plate Loaded' },
  { value: 'stack_loaded', label: 'Stack / Pin' },
  { value: 'kabel', label: 'Kabel' },
];

export const BENCH_ANGLE_OPTIONS: ReadonlyArray<{
  value: BenchAngle;
  label: string;
}> = [
  { value: 'flach', label: 'Flach' },
  { value: 'schraeg', label: 'Schräg' },
  { value: 'negativ', label: 'Negativ' },
];

export const BODY_POSITION_OPTIONS: ReadonlyArray<{
  value: BodyPosition;
  label: string;
}> = [
  { value: 'sitzend', label: 'Sitzend' },
  { value: 'stehend', label: 'Stehend' },
  { value: 'liegend', label: 'Liegend' },
];

export const CABLE_HEIGHT_OPTIONS: ReadonlyArray<{
  value: CableHeight;
  label: string;
}> = [
  { value: 'oben', label: 'Oben' },
  { value: 'mitte', label: 'Mitte' },
  { value: 'unten', label: 'Unten' },
];

export function labelEquipment(value: EquipmentType): string {
  return EQUIPMENT_OPTIONS.find((o) => o.value === value)?.label ?? value;
}

export function labelLoadType(value: ExerciseLoadType | MachineLoadType | null): string {
  if (!value) return 'Nicht angegeben';
  return EXERCISE_LOAD_OPTIONS.find((o) => o.value === value)?.label ?? value;
}

export function labelPlateEntryMode(mode: PlateEntryMode | null): string {
  if (mode === 'per_side') return 'Pro Seite';
  if (mode === 'total') return 'Gesamt';
  return 'Nicht festgelegt';
}

export function labelBenchAngle(value: BenchAngle | null): string | null {
  if (!value) return null;
  return BENCH_ANGLE_OPTIONS.find((o) => o.value === value)?.label ?? value;
}

export function labelBodyPosition(value: BodyPosition | null): string | null {
  if (!value) return null;
  return BODY_POSITION_OPTIONS.find((o) => o.value === value)?.label ?? value;
}

export function labelCableHeight(value: CableHeight | null): string | null {
  if (!value) return null;
  return CABLE_HEIGHT_OPTIONS.find((o) => o.value === value)?.label ?? value;
}

export function formatUnilateralLabel(setup: {
  executionType: ExecutionType;
  unilateralLimb: UnilateralLimb | null;
  customLeftLabel: string | null;
  customRightLabel: string | null;
}): string {
  if (setup.executionType === 'bilateral') return 'Bilateral';
  if (setup.unilateralLimb === 'arm') return 'Unilateral · Linker / Rechter Arm';
  if (setup.unilateralLimb === 'leg') return 'Unilateral · Linkes / Rechtes Bein';
  const l = setup.customLeftLabel?.trim() || 'Links';
  const r = setup.customRightLabel?.trim() || 'Rechts';
  return `Unilateral · ${l} / ${r}`;
}

export function parseGlobalFieldConfig(raw: string | null): GlobalFieldConfig {
  if (!raw) return { ...DEFAULT_GLOBAL_FIELD_CONFIG };
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const merged: GlobalFieldConfig = { ...DEFAULT_GLOBAL_FIELD_CONFIG };
    for (const meta of CONFIGURABLE_FIELDS) {
      if (typeof parsed[meta.key] === 'boolean') {
        merged[meta.key] = parsed[meta.key] as boolean;
      }
    }
    if (typeof parsed.auto_rotation_enabled === 'boolean') {
      merged.auto_rotation_enabled = parsed.auto_rotation_enabled;
    }
    return merged;
  } catch {
    return { ...DEFAULT_GLOBAL_FIELD_CONFIG };
  }
}

export function parseFieldOverrides(raw: string | null): FieldOverridesMap {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: FieldOverridesMap = {};
    for (const meta of CONFIGURABLE_FIELDS) {
      if (typeof parsed[meta.key] === 'boolean') {
        clean[meta.key] = parsed[meta.key] as boolean;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function serializeFieldOverrides(overrides: FieldOverridesMap): string | null {
  const clean: Record<string, boolean> = {};
  for (const meta of CONFIGURABLE_FIELDS) {
    const v = overrides[meta.key];
    if (typeof v === 'boolean') {
      clean[meta.key] = v;
    }
  }
  return Object.keys(clean).length > 0 ? JSON.stringify(clean) : null;
}

export interface ResolvedFieldVisibility {
  visible: boolean;
  source: 'global' | 'maschine' | 'setup';
}

/**
 * Kaskade laut SPEC 3.1: Global → Maschine → Setup.
 */
export function resolveFieldVisibility(
  key: ConfigurableFieldKey,
  globalConfig: GlobalFieldConfig,
  machineOverrides?: FieldOverridesMap | null,
  setupOverrides?: FieldOverridesMap | null
): ResolvedFieldVisibility {
  if (setupOverrides && typeof setupOverrides[key] === 'boolean') {
    return { visible: setupOverrides[key] as boolean, source: 'setup' };
  }
  if (machineOverrides && typeof machineOverrides[key] === 'boolean') {
    return { visible: machineOverrides[key] as boolean, source: 'maschine' };
  }
  return { visible: Boolean(globalConfig[key]), source: 'global' };
}

export function resolveEffectiveEffortType(
  globalEffort: EffortType,
  setupOverride: EffortType | null
): { value: EffortType; isOverridden: boolean } {
  if (setupOverride) {
    return { value: setupOverride, isOverridden: true };
  }
  return { value: globalEffort, isOverridden: false };
}

export function getSetupFieldValue(
  setup: ExerciseSetupRecord,
  key: SetupOptionalFieldKey
): string | null {
  switch (key) {
    case 'cam_setting':
      return setup.camSetting;
    case 'seat_height':
      return setup.seatHeight;
    case 'grip_type':
      return setup.gripType;
    case 'grip_height':
      return setup.gripHeight;
    case 'grip_width':
      return setup.gripWidth;
    case 'cable_specs':
      return setup.cableSpecs;
  }
}
