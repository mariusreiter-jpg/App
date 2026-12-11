import type {
  EffortType,
  EquipmentType,
  ExerciseLoadType,
} from '../catalog/types';

export type SetType = 'warmup' | 'feeder' | 'working' | 'top_set' | 'backoff';
export type SetSide = 'both' | 'left' | 'right';

export interface SetSchemeEntry {
  set_type: SetType;
  rep_min: number;
  rep_max: number;
}

export const SET_TYPE_OPTIONS: ReadonlyArray<{
  value: SetType;
  label: string;
  shortLabel: string;
  countsAsWorking: boolean;
}> = [
  { value: 'working', label: 'Arbeitssatz', shortLabel: 'Arbeit', countsAsWorking: true },
  { value: 'top_set', label: 'Top-Set', shortLabel: 'Top-Set', countsAsWorking: true },
  { value: 'backoff', label: 'Backoff', shortLabel: 'Backoff', countsAsWorking: true },
  { value: 'feeder', label: 'Feeder', shortLabel: 'Feeder', countsAsWorking: false },
  { value: 'warmup', label: 'Aufwärmen', shortLabel: 'Warmup', countsAsWorking: false },
];

export function labelSetType(type: SetType): string {
  return SET_TYPE_OPTIONS.find((o) => o.value === type)?.label ?? type;
}

export function isWorkingSetType(type: SetType): boolean {
  return type === 'working' || type === 'top_set' || type === 'backoff';
}

export function parseSetScheme(raw: string | null): SetSchemeEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SetSchemeEntry =>
        item &&
        typeof item.set_type === 'string' &&
        typeof item.rep_min === 'number' &&
        typeof item.rep_max === 'number'
    );
  } catch {
    return [];
  }
}

export function formatRepTargetSummary(
  repMin: number | null,
  repMax: number | null,
  scheme: SetSchemeEntry[]
): string {
  if (scheme.length > 0) {
    return scheme
      .map(
        (s) => `${labelSetType(s.set_type)} ${s.rep_min}–${s.rep_max}`
      )
      .join(' / ');
  }
  if (repMin !== null && repMax !== null) {
    return repMin === repMax ? `${repMin} Wdh.` : `${repMin}–${repMax} Wdh.`;
  }
  if (repMin !== null) return `ab ${repMin} Wdh.`;
  if (repMax !== null) return `bis ${repMax} Wdh.`;
  return 'Wdh. frei';
}

export function formatRestRangeLabel(
  restMinSeconds: number | null,
  restMaxSeconds: number | null
): string {
  if (restMinSeconds === null && restMaxSeconds === null) {
    return 'Pause nach Gefühl';
  }
  const fmt = (sec: number) =>
    sec % 60 === 0 ? `${sec / 60} min` : `${sec} s`;
  if (restMinSeconds !== null && restMaxSeconds !== null) {
    if (restMinSeconds % 60 === 0 && restMaxSeconds % 60 === 0) {
      return `${restMinSeconds / 60}–${restMaxSeconds / 60} min`;
    }
    return `${fmt(restMinSeconds)}–${fmt(restMaxSeconds)}`;
  }
  return fmt(restMinSeconds ?? restMaxSeconds ?? 120);
}

export interface ProgramRecord {
  id: number;
  name: string;
  startDate: string;
  isActive: boolean;
  notes: string | null;
}

export interface TemplateItemRecord {
  id: number;
  templateId: number;
  templateName: string;
  itemOrder: number;
  exerciseId: number;
  exerciseDisplayName: string;
  muscleGroupName: string;
  equipment: EquipmentType;
  loadType: ExerciseLoadType;
  defaultSetupId: number | null;
  targetSets: number;
  repMin: number | null;
  repMax: number | null;
  setScheme: SetSchemeEntry[];
  restMinSeconds: number | null;
  restMaxSeconds: number | null;
  cues: string | null;
  videoUrl: string | null;
}

export interface WorkoutTemplateRecord {
  id: number;
  programId: number;
  name: string;
  sortOrder: number;
  items: TemplateItemRecord[];
}

export interface RotationDayRecord {
  id: number;
  programId: number;
  dayIndex: number;
  label: string;
  isRestDay: boolean;
  templateIds: number[];
  templates: WorkoutTemplateRecord[];
}

export interface ActiveProgramPlan {
  program: ProgramRecord;
  templates: WorkoutTemplateRecord[];
  rotationDays: RotationDayRecord[];
}

export interface SplitSummaryRecord {
  program: ProgramRecord;
  dayCount: number;
  dayLabels: string[];
  exerciseCount: number;
  totalTargetSets: number;
}

export interface SplitDayExerciseDraft {
  exerciseId: number;
  exerciseDisplayName: string;
  muscleGroupName: string;
  targetSets: number;
  repMin: number;
  repMax: number;
}

export interface SplitDayDraft {
  id: string;
  label: string;
  exercises: SplitDayExerciseDraft[];
}

export interface CreateTrainingSplitInput {
  name: string;
  notes?: string | null;
  activateImmediately?: boolean;
  days: Array<{
    label: string;
    exercises: Array<{
      exerciseId: number;
      targetSets: number;
      repMin: number | null;
      repMax: number | null;
    }>;
  }>;
}

export interface WorkoutRecord {
  id: number;
  dailyLogId: number;
  rotationDayId: number | null;
  workoutDate: string;
  title: string;
  strengthPerformanceRating: number | null;
  workoutNotes: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  setCount?: number;
  workingSetCount?: number;
  totalVolumeKg?: number;
}

export interface WorkoutSetRecord {
  id: number;
  workoutId: number;
  setupId: number;
  templateItemId: number | null;
  setOrder: number;
  side: SetSide;
  setType: SetType;
  loadKg: number;
  addedWeightKg: number;
  repsFull: number;
  repsPartials: number;
  effortType: EffortType;
  effortValue: number | null;
  tempo: string | null;
  restSeconds: number | null;
  intensityTechnique: string | null;
}

export interface WorkoutSetInput {
  id?: number;
  workoutId: number;
  setupId: number;
  templateItemId: number | null;
  setOrder: number;
  side: SetSide;
  setType: SetType;
  loadKg: number;
  addedWeightKg: number;
  repsFull: number;
  repsPartials: number;
  effortType: EffortType;
  effortValue: number | null;
  tempo: string | null;
  restSeconds: number | null;
  intensityTechnique: string | null;
}

export interface PreviousSessionSummary {
  workoutId: number;
  workoutDate: string;
  workoutTitle: string;
  setupVersion: number;
  setupLabel: string | null;
  sets: WorkoutSetRecord[];
}

/**
 * SPEC 3.6 Progressions-Hilfe (nur Hinweis, keine Automatik):
 * Erreichen alle Arbeitssätze mindestens das obere Ende des Ziel-Wdh.-Bereichs
 * (inkl. Top-Set/Backoff-Schema bei z. B. "6-8 / 8-10"), wird "Gewicht erhöhen" empfohlen.
 */
export function shouldRecommendWeightIncrease(params: {
  loggedSets: ReadonlyArray<
    Pick<WorkoutSetRecord, 'setType' | 'repsFull'>
  >;
  targetSets: number;
  repMax: number | null;
  setScheme: ReadonlyArray<SetSchemeEntry>;
}): boolean {
  const workingSets = params.loggedSets.filter((s) =>
    isWorkingSetType(s.setType)
  );
  const requiredCount = Math.max(1, params.targetSets);
  if (workingSets.length < requiredCount) {
    return false;
  }

  return workingSets.every((setItem, idx) => {
    const schemeForSet =
      params.setScheme[idx] ??
      params.setScheme.find((s) => s.set_type === setItem.setType);
    const upperTarget = schemeForSet?.rep_max ?? params.repMax;
    if (upperTarget === null || upperTarget === undefined) {
      return false;
    }
    return setItem.repsFull >= upperTarget;
  });
}

export function getTargetForSetIndex(params: {
  workingSetIndex: number;
  repMin: number | null;
  repMax: number | null;
  setScheme: ReadonlyArray<SetSchemeEntry>;
}): { setType: SetType; repMin: number | null; repMax: number | null; label: string } {
  const schemeEntry = params.setScheme[params.workingSetIndex];
  if (schemeEntry) {
    return {
      setType: schemeEntry.set_type,
      repMin: schemeEntry.rep_min,
      repMax: schemeEntry.rep_max,
      label: `${schemeEntry.rep_min}–${schemeEntry.rep_max}`,
    };
  }
  const repMin = params.repMin;
  const repMax = params.repMax;
  const label =
    repMin !== null && repMax !== null
      ? repMin === repMax
        ? String(repMin)
        : `${repMin}–${repMax}`
      : 'frei';
  return {
    setType: 'working',
    repMin,
    repMax,
    label,
  };
}
