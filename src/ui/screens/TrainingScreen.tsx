import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Disc3,
  Dumbbell,
  Layers,
  Pencil,
  Play,
  Plus,
  Star,
  Trash2,
} from 'lucide-react';
import { AppCard } from '../components/AppCard';
import {
  DraggableCardBoard,
  type DraggableBoardItem,
} from '../components/DraggableCardBoard';
import { MuscleGroupIllustration } from '../components/MuscleAnatomyVisual';
import { PlateCalculatorModal } from '../components/PlateCalculatorModal';
import { formatDecimalDe, formatIsoDateDe } from '../format/deFormat';
import {
  listExercises,
  listMachines,
  listMuscleGroups,
} from '../../data/catalog/catalogRepository';
import type {
  CatalogSettings,
  ExerciseRecord,
  MachineRecord,
  MuscleGroup,
} from '../../data/catalog/types';
import {
  formatRepTargetSummary,
  type ActiveProgramPlan,
  type CreateTrainingSplitInput,
  type RotationDayRecord,
  type SplitSummaryRecord,
  type WorkoutRecord,
} from '../../data/workout/types';
import {
  activateTrainingSplit,
  createFullTrainingSplit,
  createRotationDay,
  deleteRotationDay,
  deleteTrainingSplit,
  discardEmptyWorkout,
  duplicateTrainingSplit,
  getActiveProgramPlan,
  getProgramPlanById,
  getRecentCompletedWorkouts,
  listAllTrainingSplits,
  reorderRotationDays,
  startWorkoutSession,
  updateFullTrainingSplit,
  updateRotationDay,
  updateTemplateExercises,
} from '../../data/workout/workoutRepository';
import {
  DayBuilderSheet,
  type DayBuilderSavePayload,
} from './training/DayBuilderSheet';
import { SplitBuilderSheet } from './training/SplitBuilderSheet';
import {
  ActiveWorkoutView,
  type ActiveWorkoutExerciseSlot,
} from './training/ActiveWorkoutView';

interface TrainingScreenProps {
  settings: CatalogSettings;
  /** Optionaler Start-Trigger z. B. aus Screen "Heute" */
  preferredDayLabel?: string | null;
  onDataChanged: () => void;
}

type TrainingSubView = 'start' | 'splits';

interface SplitPresetSpec {
  id: string;
  name: string;
  subtitle: string;
  notes: string;
  days: Array<{
    label: string;
    picks: Array<{
      muscleMatch: string;
      preferKeywords?: string[];
      targetSets: number;
      repMin: number;
      repMax: number;
    }>;
  }>;
}

const SPLIT_PRESETS: ReadonlyArray<SplitPresetSpec> = [
  {
    id: 'ppl',
    name: 'Push / Pull / Legs (3er Split)',
    subtitle: 'Push · Pull · Beine',
    notes: 'Klassischer 3er Split – frei rotierbar',
    days: [
      {
        label: 'Push',
        picks: [
          { muscleMatch: 'brust', preferKeywords: ['schräg', 'bank'], targetSets: 3, repMin: 6, repMax: 9 },
          { muscleMatch: 'brust', preferKeywords: ['fly', 'brustpresse'], targetSets: 2, repMin: 8, repMax: 12 },
          { muscleMatch: 'schulter', preferKeywords: ['seitheben'], targetSets: 3, repMin: 10, repMax: 15 },
          { muscleMatch: 'trizeps', preferKeywords: ['pushdown', 'strecken'], targetSets: 2, repMin: 8, repMax: 12 },
        ],
      },
      {
        label: 'Pull',
        picks: [
          { muscleMatch: 'rücken', preferKeywords: ['latzug', 'klimmzug'], targetSets: 3, repMin: 6, repMax: 10 },
          { muscleMatch: 'rücken', preferKeywords: ['rudern'], targetSets: 3, repMin: 8, repMax: 12 },
          { muscleMatch: 'schulter', preferKeywords: ['reverse', 'hinter'], targetSets: 2, repMin: 10, repMax: 15 },
          { muscleMatch: 'bizeps', preferKeywords: ['curl'], targetSets: 3, repMin: 8, repMax: 12 },
        ],
      },
      {
        label: 'Beine',
        picks: [
          { muscleMatch: 'quad', preferKeywords: ['beinpresse', 'hack', 'kniebeuge'], targetSets: 3, repMin: 6, repMax: 10 },
          { muscleMatch: 'beuger', preferKeywords: ['beinbeuger', 'rdl'], targetSets: 3, repMin: 8, repMax: 12 },
          { muscleMatch: 'quad', preferKeywords: ['beinstrecker'], targetSets: 2, repMin: 10, repMax: 14 },
          { muscleMatch: 'wade', preferKeywords: ['waden'], targetSets: 3, repMin: 10, repMax: 15 },
        ],
      },
    ],
  },
  {
    id: 'ok-uk',
    name: 'Oberkörper / Unterkörper (OK / UK)',
    subtitle: 'Oberkörper A · Unterkörper A · Oberkörper B · Unterkörper B',
    notes: '4 Einheiten – hohe Frequenz je Muskelgruppe',
    days: [
      {
        label: 'Oberkörper A',
        picks: [
          { muscleMatch: 'brust', preferKeywords: ['schräg', 'presse'], targetSets: 3, repMin: 6, repMax: 9 },
          { muscleMatch: 'rücken', preferKeywords: ['rudern'], targetSets: 3, repMin: 6, repMax: 10 },
          { muscleMatch: 'schulter', preferKeywords: ['seitheben'], targetSets: 2, repMin: 10, repMax: 15 },
          { muscleMatch: 'bizeps', preferKeywords: ['curl'], targetSets: 2, repMin: 8, repMax: 12 },
          { muscleMatch: 'trizeps', preferKeywords: ['strecken', 'pushdown'], targetSets: 2, repMin: 8, repMax: 12 },
        ],
      },
      {
        label: 'Unterkörper A',
        picks: [
          { muscleMatch: 'quad', preferKeywords: ['hack', 'beinpresse'], targetSets: 3, repMin: 6, repMax: 10 },
          { muscleMatch: 'beuger', preferKeywords: ['rdl', 'beinbeuger'], targetSets: 3, repMin: 8, repMax: 10 },
          { muscleMatch: 'gesäß', preferKeywords: ['hip', 'ausfall', 'split'], targetSets: 2, repMin: 8, repMax: 12 },
          { muscleMatch: 'wade', preferKeywords: ['waden'], targetSets: 3, repMin: 10, repMax: 15 },
        ],
      },
      {
        label: 'Oberkörper B',
        picks: [
          { muscleMatch: 'rücken', preferKeywords: ['latzug', 'klimmzug'], targetSets: 3, repMin: 8, repMax: 11 },
          { muscleMatch: 'brust', preferKeywords: ['brustpresse', 'fly'], targetSets: 3, repMin: 8, repMax: 12 },
          { muscleMatch: 'schulter', preferKeywords: ['schulterdrücken', 'seitheben'], targetSets: 3, repMin: 8, repMax: 12 },
          { muscleMatch: 'trizeps', preferKeywords: ['überkopf', 'pushdown'], targetSets: 2, repMin: 10, repMax: 14 },
          { muscleMatch: 'bizeps', preferKeywords: ['hammer', 'curl'], targetSets: 2, repMin: 10, repMax: 14 },
        ],
      },
      {
        label: 'Unterkörper B',
        picks: [
          { muscleMatch: 'beuger', preferKeywords: ['beinbeuger'], targetSets: 3, repMin: 8, repMax: 12 },
          { muscleMatch: 'quad', preferKeywords: ['beinstrecker', 'beinpresse'], targetSets: 3, repMin: 8, repMax: 12 },
          { muscleMatch: 'bauch', preferKeywords: ['crunch', 'beinheben'], targetSets: 3, repMin: 10, repMax: 15 },
          { muscleMatch: 'wade', preferKeywords: ['waden'], targetSets: 3, repMin: 10, repMax: 15 },
        ],
      },
    ],
  },
  {
    id: 'fullbody',
    name: 'Ganzkörper A / B (3× Woche)',
    subtitle: 'Ganzkörper A · Ganzkörper B',
    notes: 'Kompakter Ganzkörper-Split mit Fokus auf Grundübungen',
    days: [
      {
        label: 'Ganzkörper A',
        picks: [
          { muscleMatch: 'quad', preferKeywords: ['beinpresse', 'kniebeuge'], targetSets: 3, repMin: 6, repMax: 10 },
          { muscleMatch: 'brust', preferKeywords: ['schräg', 'bank'], targetSets: 3, repMin: 6, repMax: 10 },
          { muscleMatch: 'rücken', preferKeywords: ['rudern'], targetSets: 3, repMin: 8, repMax: 12 },
          { muscleMatch: 'schulter', preferKeywords: ['seitheben'], targetSets: 2, repMin: 10, repMax: 15 },
          { muscleMatch: 'bizeps', preferKeywords: ['curl'], targetSets: 2, repMin: 8, repMax: 12 },
        ],
      },
      {
        label: 'Ganzkörper B',
        picks: [
          { muscleMatch: 'beuger', preferKeywords: ['rdl', 'beinbeuger'], targetSets: 3, repMin: 6, repMax: 10 },
          { muscleMatch: 'rücken', preferKeywords: ['latzug', 'klimmzug'], targetSets: 3, repMin: 6, repMax: 10 },
          { muscleMatch: 'brust', preferKeywords: ['brustpresse', 'fly'], targetSets: 3, repMin: 8, repMax: 12 },
          { muscleMatch: 'trizeps', preferKeywords: ['pushdown', 'strecken'], targetSets: 2, repMin: 8, repMax: 12 },
          { muscleMatch: 'bauch', preferKeywords: ['crunch'], targetSets: 2, repMin: 10, repMax: 15 },
        ],
      },
    ],
  },
  {
    id: 'arnold',
    name: 'Torso / Extremitäten (Arnold-Split)',
    subtitle: 'Brust & Rücken · Schultern & Arme · Beine',
    notes: 'Antagonisten-Training für Pump & Arm-Fokus',
    days: [
      {
        label: 'Brust & Rücken',
        picks: [
          { muscleMatch: 'brust', preferKeywords: ['schräg', 'bank'], targetSets: 3, repMin: 6, repMax: 9 },
          { muscleMatch: 'rücken', preferKeywords: ['latzug', 'klimmzug'], targetSets: 3, repMin: 6, repMax: 10 },
          { muscleMatch: 'brust', preferKeywords: ['fly', 'brustpresse'], targetSets: 2, repMin: 8, repMax: 12 },
          { muscleMatch: 'rücken', preferKeywords: ['rudern'], targetSets: 3, repMin: 8, repMax: 12 },
        ],
      },
      {
        label: 'Schultern & Arme',
        picks: [
          { muscleMatch: 'schulter', preferKeywords: ['schulterdrücken', 'seitheben'], targetSets: 3, repMin: 8, repMax: 12 },
          { muscleMatch: 'schulter', preferKeywords: ['seitheben'], targetSets: 2, repMin: 12, repMax: 16 },
          { muscleMatch: 'bizeps', preferKeywords: ['curl'], targetSets: 3, repMin: 8, repMax: 12 },
          { muscleMatch: 'trizeps', preferKeywords: ['pushdown', 'strecken'], targetSets: 3, repMin: 8, repMax: 12 },
        ],
      },
      {
        label: 'Beine',
        picks: [
          { muscleMatch: 'quad', preferKeywords: ['hack', 'beinpresse'], targetSets: 3, repMin: 6, repMax: 10 },
          { muscleMatch: 'beuger', preferKeywords: ['beinbeuger', 'rdl'], targetSets: 3, repMin: 8, repMax: 12 },
          { muscleMatch: 'gesäß', preferKeywords: ['hip', 'split'], targetSets: 2, repMin: 8, repMax: 12 },
          { muscleMatch: 'wade', preferKeywords: ['waden'], targetSets: 3, repMin: 10, repMax: 15 },
        ],
      },
    ],
  },
];

function resolveExerciseForPresetPick(
  allExercises: ExerciseRecord[],
  usedIds: Set<number>,
  muscleMatch: string,
  preferKeywords: string[] = []
): ExerciseRecord | null {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/ß/g, 'ss')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

  const needle = norm(muscleMatch);
  const candidates = allExercises.filter((ex) =>
    norm(ex.muscleGroupName).includes(needle)
  );
  if (candidates.length === 0) return null;

  const unused = candidates.filter((c) => !usedIds.has(c.id));
  const pool = unused.length > 0 ? unused : candidates;

  for (const kw of preferKeywords) {
    const kwNorm = norm(kw);
    const match = pool.find((ex) => norm(ex.resolvedDisplayName).includes(kwNorm));
    if (match) return match;
  }
  return pool[0] ?? null;
}

/**
 * Screen „Training“:
 * - Tab „Training“: aktiven Split direkt starten, einzelne Tage anpassen, freie Workouts & Historie
 * - Tab „Split-Katalog“: eigener Pool aus gespeicherten Trainingssplits (erstellen, bearbeiten,
 *   kopieren, aktivieren, löschen) + vorgefertigte Split-Vorlagen für den 1-Tap-Import
 */
export function TrainingScreen({
  settings,
  preferredDayLabel,
  onDataChanged,
}: TrainingScreenProps) {
  const [subView, setSubView] = useState<TrainingSubView>('start');
  const [plan, setPlan] = useState<ActiveProgramPlan | null>(null);
  const [allSplits, setAllSplits] = useState<SplitSummaryRecord[]>([]);
  const [recentWorkouts, setRecentWorkouts] = useState<WorkoutRecord[]>([]);
  const [muscleGroups, setMuscleGroups] = useState<MuscleGroup[]>([]);
  const [allExercises, setAllExercises] = useState<ExerciseRecord[]>([]);
  const [machines, setMachines] = useState<MachineRecord[]>([]);
  const [expandedDayId, setExpandedDayId] = useState<number | null>(null);
  const [plateCalcOpen, setPlateCalcOpen] = useState(false);
  const [busySplitActionId, setBusySplitActionId] = useState<string | null>(null);
  const [confirmDeleteSplitId, setConfirmDeleteSplitId] = useState<number | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Builder zum Anlegen/Bearbeiten eines einzelnen Trainingstags
  const [builderState, setBuilderState] = useState<
    | { open: false }
    | { open: true; editingDay: RotationDayRecord | null }
  >({ open: false });

  // Builder zum Anlegen/Bearbeiten eines kompletten Trainingssplits
  const [splitBuilderState, setSplitBuilderState] = useState<
    | { open: false }
    | { open: true; editingPlan: ActiveProgramPlan | null }
  >({ open: false });

  // Laufendes Workout
  const [activeSession, setActiveSession] = useState<{
    workout: WorkoutRecord;
    slots: ActiveWorkoutExerciseSlot[];
  } | null>(null);

  const reloadPlan = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [loadedPlan, splits, completed, mgs, exs, mchs] = await Promise.all([
        getActiveProgramPlan(),
        listAllTrainingSplits(),
        getRecentCompletedWorkouts(6),
        listMuscleGroups(),
        listExercises(false),
        listMachines(),
      ]);
      setPlan(loadedPlan);
      setAllSplits(splits);
      setRecentWorkouts(completed);
      setMuscleGroups(mgs);
      setAllExercises(exs);
      setMachines(mchs);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Trainingsplan konnte nicht geladen werden.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reloadPlan();
  }, [reloadPlan]);

  // Wenn ein bevorzugter Tag aus "Heute" übergeben wurde, klappe ihn kurz auf
  useEffect(() => {
    if (!preferredDayLabel || !plan) return;
    const match = plan.rotationDays.find(
      (d) => d.label.toLowerCase() === preferredDayLabel.toLowerCase()
    );
    if (match) {
      setExpandedDayId(match.id);
    }
  }, [preferredDayLabel, plan]);

  const handleStartDay = async (day: RotationDayRecord) => {
    const workout = await startWorkoutSession({
      rotationDayId: day.id,
      title: day.label,
    });

    const slots: ActiveWorkoutExerciseSlot[] = [];
    for (const tmpl of day.templates) {
      for (const item of tmpl.items) {
        slots.push({
          slotKey: `item-${item.id}-${slots.length}`,
          templateId: tmpl.id,
          templateItemId: item.id,
          templateName: tmpl.name,
          exerciseId: item.exerciseId,
          exerciseDisplayName: item.exerciseDisplayName,
          muscleGroupName: item.muscleGroupName,
          defaultSetupId: item.defaultSetupId,
          targetSets: item.targetSets,
          repMin: item.repMin,
          repMax: item.repMax,
          setScheme: item.setScheme,
          restMinSeconds: item.restMinSeconds,
          restMaxSeconds: item.restMaxSeconds,
          cues: item.cues,
          videoUrl: item.videoUrl,
        });
      }
    }

    onDataChanged();
    setActiveSession({ workout, slots });
  };

  const handleStartFreeWorkout = async () => {
    const workout = await startWorkoutSession({
      rotationDayId: null,
      title: 'Freies Training',
    });
    onDataChanged();
    setActiveSession({ workout, slots: [] });
  };

  const handleSaveDay = async (payload: DayBuilderSavePayload) => {
    if (!plan) return;
    for (const upd of payload.templateUpdates) {
      await updateTemplateExercises(upd.templateId, upd.items);
    }
    if (payload.editingDayId) {
      await updateRotationDay(
        payload.editingDayId,
        payload.label,
        payload.templateIds
      );
    } else {
      await createRotationDay(
        plan.program.id,
        payload.label,
        payload.templateIds
      );
    }
    await reloadPlan();
    onDataChanged();
    setBuilderState({ open: false });
  };

  const handleCommitStartBoardOrder = async (orderedIds: string[]) => {
    if (!plan) return;
    const orderedDayIds = orderedIds
      .filter((id) => id.startsWith('day-'))
      .map((id) => Number(id.slice(4)))
      .filter((n) => Number.isFinite(n));

    if (orderedDayIds.length !== plan.rotationDays.length) return;
    const currentOrder = plan.rotationDays.map((d) => d.id);
    const changed = orderedDayIds.some((id, idx) => id !== currentOrder[idx]);
    if (!changed) return;

    const byId = new Map(plan.rotationDays.map((d) => [d.id, d]));
    const reordered = orderedDayIds
      .map((id) => byId.get(id))
      .filter((d): d is RotationDayRecord => Boolean(d));
    if (reordered.length !== plan.rotationDays.length) return;

    setPlan({
      ...plan,
      rotationDays: reordered.map((d, idx) => ({ ...d, dayIndex: idx + 1 })),
    });
    try {
      await reorderRotationDays(
        plan.program.id,
        reordered.map((d) => d.id)
      );
      onDataChanged();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Reihenfolge konnte nicht gespeichert werden.'
      );
      await reloadPlan();
    }
  };

  const handleDeleteDay = async (dayId: number) => {
    await deleteRotationDay(dayId);
    await reloadPlan();
    onDataChanged();
    setBuilderState({ open: false });
  };

  const handleSaveSplit = async (
    input: CreateTrainingSplitInput,
    editingProgramId?: number
  ) => {
    if (editingProgramId) {
      await updateFullTrainingSplit(editingProgramId, input);
    } else {
      await createFullTrainingSplit(input);
    }
    await reloadPlan();
    onDataChanged();
    setSplitBuilderState({ open: false });
  };

  const handleActivateSplit = async (programId: number) => {
    setBusySplitActionId(`activate-${programId}`);
    try {
      await activateTrainingSplit(programId);
      await reloadPlan();
      onDataChanged();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Split konnte nicht aktiviert werden.'
      );
    } finally {
      setBusySplitActionId(null);
    }
  };

  const handleEditSplit = async (programId: number) => {
    setBusySplitActionId(`edit-${programId}`);
    try {
      const loaded = await getProgramPlanById(programId);
      if (loaded) {
        setSplitBuilderState({ open: true, editingPlan: loaded });
      }
    } finally {
      setBusySplitActionId(null);
    }
  };

  const handleDuplicateSplit = async (programId: number) => {
    setBusySplitActionId(`dup-${programId}`);
    try {
      await duplicateTrainingSplit(programId);
      await reloadPlan();
      onDataChanged();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Split konnte nicht kopiert werden.'
      );
    } finally {
      setBusySplitActionId(null);
    }
  };

  const handleDeleteSplit = async (programId: number) => {
    setBusySplitActionId(`del-${programId}`);
    try {
      await deleteTrainingSplit(programId);
      setConfirmDeleteSplitId(null);
      await reloadPlan();
      onDataChanged();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Split konnte nicht gelöscht werden.'
      );
    } finally {
      setBusySplitActionId(null);
    }
  };

  const handleAddPresetToPool = async (preset: SplitPresetSpec) => {
    setBusySplitActionId(`preset-${preset.id}`);
    setError(null);
    try {
      const days = preset.days.map((d) => {
        const usedIds = new Set<number>();
        const exercises: CreateTrainingSplitInput['days'][number]['exercises'] = [];
        for (const p of d.picks) {
          const ex = resolveExerciseForPresetPick(
            allExercises,
            usedIds,
            p.muscleMatch,
            p.preferKeywords
          );
          if (ex) {
            usedIds.add(ex.id);
            exercises.push({
              exerciseId: ex.id,
              targetSets: p.targetSets,
              repMin: p.repMin,
              repMax: p.repMax,
            });
          }
        }
        return { label: d.label, exercises };
      });

      await createFullTrainingSplit({
        name: preset.name,
        notes: preset.notes,
        activateImmediately: false,
        days,
      });
      await reloadPlan();
      onDataChanged();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Vorlage konnte nicht in den Pool übernommen werden.'
      );
    } finally {
      setBusySplitActionId(null);
    }
  };

  // Laufendes Workout
  if (activeSession) {
    return (
      <ActiveWorkoutView
        workout={activeSession.workout}
        initialSlots={activeSession.slots}
        settings={settings}
        muscleGroups={muscleGroups}
        allExercises={allExercises}
        machines={machines}
        onWorkoutChanged={onDataChanged}
        onWorkoutFinished={() => {
          setActiveSession(null);
          void reloadPlan();
        }}
        onDiscardWorkout={async () => {
          await discardEmptyWorkout(activeSession.workout.id);
          setActiveSession(null);
          onDataChanged();
          await reloadPlan();
        }}
      />
    );
  }

  // Trainingstag aus Blöcken zusammenstellen & Übungen direkt bearbeiten
  if (builderState.open && plan) {
    return (
      <DayBuilderSheet
        templates={plan.templates}
        editingDay={builderState.editingDay}
        muscleGroups={muscleGroups}
        allExercises={allExercises}
        onSave={handleSaveDay}
        onDelete={handleDeleteDay}
        onCancel={() => setBuilderState({ open: false })}
      />
    );
  }

  // Kompletten Trainingssplit erstellen / bearbeiten
  if (splitBuilderState.open) {
    return (
      <SplitBuilderSheet
        editingPlan={splitBuilderState.editingPlan}
        muscleGroups={muscleGroups}
        allExercises={allExercises}
        onSave={handleSaveSplit}
        onCancel={() => setSplitBuilderState({ open: false })}
      />
    );
  }

  return (
    <div className="flex min-h-full flex-col bg-transparent px-[var(--spacing-screen-x)] pt-4 pb-6">
      <header className="mb-3.5 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-ink-muted">
            {plan
              ? `Aktiver Split: ${plan.program.name}`
              : 'Trainingsplan'}
          </p>
          <h1 className="mt-0.5 font-display text-[28px] font-semibold leading-tight tracking-tight text-white">
            {subView === 'start' ? 'Training starten' : 'Split-Katalog'}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setPlateCalcOpen(true)}
          className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[14px] border border-hairline bg-surface px-3 text-xs font-semibold text-ink-secondary transition-colors hover:border-[var(--color-accent-border)] hover:text-white"
        >
          <Disc3 size={15} className="text-accent" aria-hidden="true" />
          <span>Scheiben</span>
        </button>
      </header>

      {/* Umschalter: Training starten | Split-Katalog */}
      <div
        role="tablist"
        aria-label="Trainingsbereich wählen"
        className="mb-3.5 grid grid-cols-2 gap-1.5 rounded-[14px] bg-surface p-1 ring-1 ring-white/[0.06]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subView === 'start'}
          onClick={() => setSubView('start')}
          className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-[10px] text-xs font-semibold transition-colors ${
            subView === 'start'
              ? 'bg-accent text-white'
              : 'text-ink-secondary hover:text-white'
          }`}
        >
          <Dumbbell size={14} aria-hidden="true" />
          <span>Aktiver Split</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subView === 'splits'}
          onClick={() => setSubView('splits')}
          className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-[10px] text-xs font-semibold transition-colors ${
            subView === 'splits'
              ? 'bg-accent text-white'
              : 'text-ink-secondary hover:text-white'
          }`}
        >
          <Layers size={14} aria-hidden="true" />
          <span>Split-Katalog ({allSplits.length})</span>
        </button>
      </div>

      {error && (
        <AppCard className="mb-3 border-[var(--color-score-1)]">
          <p className="text-xs font-semibold text-[var(--color-score-1)]">
            {error}
          </p>
        </AppCard>
      )}

      {subView === 'start' ? (
        <>
          <div className="flex flex-1 flex-col gap-3">
            {loading && !plan ? (
              <AppCard>
                <p className="py-4 text-center text-xs text-ink-muted">
                  Lade Trainingsplan aus SQLite …
                </p>
              </AppCard>
            ) : plan ? (
              <DraggableCardBoard
                storageKey={`train_thrive_training_start_${plan.program.id}`}
                gapClass="gap-3"
                onCommitOrder={(orderedIds) => {
                  void handleCommitStartBoardOrder(orderedIds);
                }}
                items={[
                  ...plan.rotationDays.map((day): DraggableBoardItem => {
                    const expanded = expandedDayId === day.id;
                    const totalExercises = day.templates.reduce(
                      (sum, t) => sum + t.items.length,
                      0
                    );
                    const totalSets = day.templates.reduce(
                      (sum, t) =>
                        sum + t.items.reduce((s, i) => s + i.targetSets, 0),
                      0
                    );
                    const blockNames =
                      day.templates.length > 0
                        ? day.templates.map((t) => t.name).join(' + ')
                        : 'Kein Block zugeordnet';

                    return {
                      id: `day-${day.id}`,
                      label: day.label,
                      render: (dragHandle) => (
                        <AppCard className="overflow-hidden p-0">
                          <div className="flex items-center gap-1.5 py-3 pr-3 pl-2">
                            {dragHandle}
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedDayId((prev) =>
                                  prev === day.id ? null : day.id
                                )
                              }
                              className="flex min-h-[var(--spacing-touch)] min-w-0 flex-1 items-center justify-between gap-2 text-left"
                            >
                              <div className="min-w-0">
                                <span className="block truncate font-display text-base font-bold text-ink">
                                  {day.label}
                                </span>
                                <span className="mt-0.5 block truncate text-xs text-ink-secondary">
                                  {blockNames}
                                </span>
                                <span className="mt-0.5 block font-mono text-[11px] text-ink-muted tabular-nums">
                                  {totalExercises} Übungen · {totalSets} Zielsätze
                                </span>
                              </div>
                              {expanded ? (
                                <ChevronUp
                                  size={18}
                                  className="shrink-0 text-ink-muted"
                                />
                              ) : (
                                <ChevronDown
                                  size={18}
                                  className="shrink-0 text-ink-muted"
                                />
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                setBuilderState({ open: true, editingDay: day })
                              }
                              aria-label={`${day.label} anpassen`}
                              className="flex min-h-[var(--spacing-touch)] min-w-[var(--spacing-touch)] shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-hairline bg-surface-elevated text-ink-secondary hover:text-ink"
                            >
                              <Pencil size={16} />
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleStartDay(day)}
                              className="flex min-h-[var(--spacing-touch)] shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] bg-accent px-3.5 text-xs font-bold text-ink-on-accent shadow-[var(--shadow-accent-ring)] hover:opacity-95"
                            >
                              <Play
                                size={14}
                                strokeWidth={2.5}
                                aria-hidden="true"
                              />
                              <span>Start</span>
                            </button>
                          </div>

                          {/* Aufklappbare Übungsvorschau */}
                          {expanded && (
                            <div className="border-t border-[var(--color-divider)] bg-oled px-3.5 py-2.5">
                              {day.templates.length === 0 ? (
                                <p className="text-xs text-ink-muted">
                                  Tippe auf das Stift-Symbol, um Blöcke zuzuweisen.
                                </p>
                              ) : (
                                <div className="space-y-2.5">
                                  {day.templates.map((tmpl) => (
                                    <div key={tmpl.id}>
                                      <p className="mb-1 text-[11px] font-semibold tracking-wide text-accent-secondary uppercase">
                                        Block · {tmpl.name}
                                      </p>
                                      <ol className="space-y-1.5">
                                        {tmpl.items.map((item, idx) => (
                                          <li
                                            key={item.id}
                                            className="flex items-center justify-between gap-2.5 text-xs"
                                          >
                                            <div className="flex min-w-0 items-center gap-2">
                                              <MuscleGroupIllustration
                                                muscleName={item.muscleGroupName}
                                                size="xs"
                                              />
                                              <div className="min-w-0">
                                                <span className="block truncate font-medium text-ink">
                                                  <span className="mr-1 font-mono text-[11px] text-ink-muted tabular-nums">
                                                    {idx + 1}.
                                                  </span>
                                                  {item.exerciseDisplayName}
                                                </span>
                                                <span className="block text-[10px] text-ink-muted">
                                                  {item.muscleGroupName}
                                                </span>
                                              </div>
                                            </div>
                                            <span className="shrink-0 font-mono text-[11px] font-semibold text-ink-secondary tabular-nums">
                                              {item.targetSets}×{' '}
                                              {formatRepTargetSummary(
                                                item.repMin,
                                                item.repMax,
                                                item.setScheme
                                              )}
                                            </span>
                                          </li>
                                        ))}
                                      </ol>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </AppCard>
                      ),
                    };
                  }),
                  ...(recentWorkouts.length > 0
                    ? [
                        {
                          id: 'recent_workouts',
                          label: 'Zuletzt absolviert',
                          render: (dragHandle) => (
                            <AppCard className="space-y-2.5 p-3">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex min-w-0 items-center gap-1.5">
                                  {dragHandle}
                                  <h2 className="truncate font-display text-sm font-bold text-ink">
                                    Zuletzt absolviert
                                  </h2>
                                </div>
                                <span className="shrink-0 font-mono text-[11px] text-ink-muted tabular-nums">
                                  {recentWorkouts.length}
                                </span>
                              </div>
                              <div className="space-y-2">
                                {recentWorkouts.map((w) => (
                                  <div
                                    key={w.id}
                                    className="rounded-[var(--radius-control)] border border-hairline bg-oled p-2.5"
                                  >
                                    <div className="flex items-baseline justify-between gap-2">
                                      <span className="truncate font-display text-sm font-bold text-ink">
                                        {w.title}
                                      </span>
                                      <span className="shrink-0 font-mono text-[11px] text-ink-muted tabular-nums">
                                        {formatIsoDateDe(w.workoutDate)}
                                      </span>
                                    </div>
                                    <div className="mt-1 flex items-center justify-between gap-2 text-xs text-ink-secondary">
                                      <span className="font-mono tabular-nums">
                                        {w.workingSetCount ?? 0} Arbeitssätze ·{' '}
                                        {formatDecimalDe(
                                          w.totalVolumeKg ?? 0,
                                          0
                                        )}{' '}
                                        kg
                                      </span>
                                      {w.strengthPerformanceRating !== null && (
                                        <span className="inline-flex items-center gap-1 font-mono font-semibold text-headline tabular-nums">
                                          <Star size={12} aria-hidden="true" />
                                          <span>
                                            {w.strengthPerformanceRating}/5
                                          </span>
                                        </span>
                                      )}
                                    </div>
                                    {w.workoutNotes && (
                                      <p className="mt-1 text-[11px] text-ink-muted">
                                        Hinweis: {w.workoutNotes}
                                      </p>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </AppCard>
                          ),
                        } satisfies DraggableBoardItem,
                      ]
                    : []),
                ]}
              />
            ) : null}
          </div>

          {/* Einhändige Aktionen im unteren Bildschirmdrittel */}
          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setBuilderState({ open: true, editingDay: null })}
              className="flex min-h-[var(--spacing-touch-lg)] w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-accent px-4 font-display text-base font-bold text-ink-on-accent shadow-[var(--shadow-accent-cta)] transition-opacity hover:opacity-95"
            >
              <Plus size={18} strokeWidth={2.4} aria-hidden="true" />
              <span>Neuen Trainingstag zusammenstellen</span>
            </button>

            <button
              type="button"
              onClick={() => void handleStartFreeWorkout()}
              className="flex min-h-[var(--spacing-touch)] w-full items-center justify-center gap-2 rounded-[var(--radius-control)] border border-hairline bg-surface px-4 text-xs font-semibold text-ink-secondary hover:bg-surface-elevated hover:text-ink"
            >
              <Dumbbell size={15} aria-hidden="true" />
              <span>Freies Workout ohne Vorlage starten</span>
            </button>
          </div>
        </>
      ) : (
        /* ===== SPLIT-KATALOG (POOL AUS GESPEICHERTEN SPLITS & VORLAGEN) ===== */
        <div className="flex flex-1 flex-col gap-4">
          {/* Gespeicherte Splits im persönlichen Pool */}
          <section className="space-y-2.5">
            <div className="flex items-baseline justify-between px-0.5">
              <h2 className="font-display text-sm font-bold text-white">
                Mein Split-Pool
              </h2>
              <span className="text-[11px] text-ink-muted">
                {allSplits.length}{' '}
                {allSplits.length === 1 ? 'Split gespeichert' : 'Splits gespeichert'}
              </span>
            </div>

            <DraggableCardBoard
              storageKey="train_thrive_training_splits_pool"
              gapClass="gap-3"
              items={allSplits.map((split): DraggableBoardItem => {
                const isActive = split.program.isActive;
                const isConfirmingDel = confirmDeleteSplitId === split.program.id;
                return {
                  id: `split-${split.program.id}`,
                  label: split.program.name,
                  render: (dragHandle) => (
                    <AppCard
                      className={
                        isActive
                          ? 'space-y-2.5 border-[var(--color-accent-border)]'
                          : 'space-y-2.5'
                      }
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-start gap-1.5">
                          {dragHandle}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <h3 className="truncate font-display text-base font-bold text-white">
                                {split.program.name}
                              </h3>
                              {isActive && (
                                <span className="shrink-0 font-mono text-[11px] font-bold text-accent">
                                  Aktiv
                                </span>
                              )}
                            </div>
                            {split.program.notes && (
                              <p className="mt-0.5 text-xs text-ink-secondary">
                                {split.program.notes}
                              </p>
                            )}
                            <p className="mt-1 text-xs text-ink-secondary">
                              {split.dayLabels.length > 0
                                ? split.dayLabels.join(' · ')
                                : 'Noch keine Trainingstage'}
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] text-ink-muted tabular-nums">
                              {split.dayCount}{' '}
                              {split.dayCount === 1 ? 'Tag' : 'Tage'} ·{' '}
                              {split.exerciseCount} Übungen ·{' '}
                              {split.totalTargetSets} Zielsätze
                            </p>
                          </div>
                        </div>
                      </div>

                      {isConfirmingDel ? (
                        <div className="space-y-2 rounded-[12px] border border-[var(--color-score-1)] bg-oled p-2.5">
                          <p className="text-xs text-ink">
                            Split „{split.program.name}“ aus dem Pool entfernen?
                            Bereits geloggte Workouts bleiben vollständig erhalten.
                          </p>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteSplitId(null)}
                              className="min-h-[40px] rounded-[10px] border border-hairline bg-surface text-xs font-semibold text-ink-secondary"
                            >
                              Abbrechen
                            </button>
                            <button
                              type="button"
                              disabled={
                                busySplitActionId === `del-${split.program.id}`
                              }
                              onClick={() =>
                                void handleDeleteSplit(split.program.id)
                              }
                              className="min-h-[40px] rounded-[10px] bg-[var(--color-score-1)] text-xs font-bold text-oled"
                            >
                              Ja, löschen
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--color-divider)] pt-2.5">
                          {!isActive ? (
                            <button
                              type="button"
                              disabled={
                                busySplitActionId ===
                                `activate-${split.program.id}`
                              }
                              onClick={() =>
                                void handleActivateSplit(split.program.id)
                              }
                              className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-[10px] bg-accent px-3 text-xs font-bold text-ink-on-accent"
                            >
                              <Check size={14} strokeWidth={2.5} />
                              <span>Aktivieren</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setSubView('start')}
                              className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-[10px] border border-[var(--color-accent-border)] bg-accent-soft px-3 text-xs font-bold text-accent"
                            >
                              <Play size={13} strokeWidth={2.5} />
                              <span>Tage öffnen</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={
                              busySplitActionId === `edit-${split.program.id}`
                            }
                            onClick={() => void handleEditSplit(split.program.id)}
                            aria-label={`${split.program.name} bearbeiten`}
                            className="flex min-h-[40px] items-center gap-1 rounded-[10px] border border-hairline bg-surface-elevated px-3 text-xs font-semibold text-ink-secondary hover:text-white"
                          >
                            <Pencil size={13} />
                            <span>Bearbeiten</span>
                          </button>

                          <button
                            type="button"
                            disabled={
                              busySplitActionId === `dup-${split.program.id}`
                            }
                            onClick={() =>
                              void handleDuplicateSplit(split.program.id)
                            }
                            aria-label={`${split.program.name} kopieren`}
                            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-[10px] border border-hairline bg-surface-elevated text-ink-secondary hover:text-white"
                          >
                            <Copy size={14} />
                          </button>

                          {allSplits.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDeleteSplitId(split.program.id)
                              }
                              aria-label={`${split.program.name} löschen`}
                              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-[10px] border border-hairline bg-surface-elevated text-ink-muted hover:text-[var(--color-score-1)]"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      )}
                    </AppCard>
                  ),
                };
              })}
            />
          </section>

          {/* Primäre Aktion: Eigenen kompletten Split zusammenstellen */}
          <button
            type="button"
            onClick={() =>
              setSplitBuilderState({ open: true, editingPlan: null })
            }
            className="flex min-h-[var(--spacing-touch-lg)] w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-accent px-4 font-display text-base font-bold text-ink-on-accent shadow-[var(--shadow-accent-cta)] transition-opacity hover:opacity-95"
          >
            <Plus size={18} strokeWidth={2.4} aria-hidden="true" />
            <span>Eigenen Trainingssplit zusammenstellen</span>
          </button>

          {/* Vorgefertigte Split-Vorlagen zum 1-Tap-Speichern in den Pool */}
          <section className="space-y-2.5 pt-1">
            <div className="px-0.5">
              <h2 className="font-display text-sm font-bold text-ink-secondary">
                Vorgefertigte Split-Vorlagen
              </h2>
              <p className="text-[11px] text-ink-muted">
                Mit einem Tipp in deinen Pool übernehmen und anschließend frei
                anpassen.
              </p>
            </div>

            <DraggableCardBoard
              storageKey="train_thrive_training_presets"
              gapClass="gap-3"
              items={SPLIT_PRESETS.map((preset): DraggableBoardItem => {
                const busy = busySplitActionId === `preset-${preset.id}`;
                return {
                  id: `preset-${preset.id}`,
                  label: preset.name,
                  render: (dragHandle) => (
                    <AppCard className="p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-start gap-1.5">
                          {dragHandle}
                          <div className="min-w-0">
                            <p className="truncate font-display text-sm font-bold text-white">
                              {preset.name}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-ink-secondary">
                              {preset.subtitle}
                            </p>
                            <p className="mt-0.5 text-[11px] text-ink-muted">
                              {preset.notes}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleAddPresetToPool(preset)}
                          className="flex min-h-[42px] shrink-0 items-center gap-1 rounded-[12px] border border-[var(--color-accent-border)] bg-accent-soft px-3 text-xs font-bold text-accent hover:bg-accent hover:text-white disabled:opacity-50"
                        >
                          <Plus size={14} />
                          <span>{busy ? '…' : 'Speichern'}</span>
                        </button>
                      </div>
                    </AppCard>
                  ),
                };
              })}
            />
          </section>
        </div>
      )}

      <PlateCalculatorModal
        open={plateCalcOpen}
        onClose={() => setPlateCalcOpen(false)}
      />
    </div>
  );
}
