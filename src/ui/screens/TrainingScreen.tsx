import { useCallback, useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Disc3,
  Dumbbell,
  Pencil,
  Play,
  Plus,
  Star,
} from 'lucide-react';
import { AppCard } from '../components/AppCard';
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
  type RotationDayRecord,
  type WorkoutRecord,
} from '../../data/workout/types';
import {
  createRotationDay,
  deleteRotationDay,
  discardEmptyWorkout,
  getActiveProgramPlan,
  getRecentCompletedWorkouts,
  startWorkoutSession,
  updateRotationDay,
} from '../../data/workout/workoutRepository';
import { DayBuilderSheet } from './training/DayBuilderSheet';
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

/**
 * Screen „Training“ (Schritt 4 – SPEC 3.6):
 * - Trainingstage frei aus Blöcken zusammenstellen (keine feste Rotation)
 * - Tag beim Start frei wählen → startet echtes SQLite-Workout mit daily_log_id
 * - Letzte abgeschlossene Workouts im Überblick
 */
export function TrainingScreen({
  settings,
  preferredDayLabel,
  onDataChanged,
}: TrainingScreenProps) {
  const [plan, setPlan] = useState<ActiveProgramPlan | null>(null);
  const [recentWorkouts, setRecentWorkouts] = useState<WorkoutRecord[]>([]);
  const [muscleGroups, setMuscleGroups] = useState<MuscleGroup[]>([]);
  const [allExercises, setAllExercises] = useState<ExerciseRecord[]>([]);
  const [machines, setMachines] = useState<MachineRecord[]>([]);
  const [expandedDayId, setExpandedDayId] = useState<number | null>(null);
  const [plateCalcOpen, setPlateCalcOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Builder zum Anlegen/Bearbeiten eines Trainingstags aus Blöcken
  const [builderState, setBuilderState] = useState<
    | { open: false }
    | { open: true; editingDay: RotationDayRecord | null }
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
      const [loadedPlan, completed, mgs, exs, mchs] = await Promise.all([
        getActiveProgramPlan(),
        getRecentCompletedWorkouts(6),
        listMuscleGroups(),
        listExercises(false),
        listMachines(),
      ]);
      setPlan(loadedPlan);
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

  const handleSaveDay = async (
    label: string,
    templateIds: number[],
    editingDayId?: number
  ) => {
    if (!plan) return;
    if (editingDayId) {
      await updateRotationDay(editingDayId, label, templateIds);
    } else {
      await createRotationDay(plan.program.id, label, templateIds);
    }
    await reloadPlan();
    onDataChanged();
    setBuilderState({ open: false });
  };

  const handleDeleteDay = async (dayId: number) => {
    await deleteRotationDay(dayId);
    await reloadPlan();
    onDataChanged();
    setBuilderState({ open: false });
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

  // Trainingstag aus Blöcken zusammenstellen
  if (builderState.open && plan) {
    return (
      <DayBuilderSheet
        templates={plan.templates}
        editingDay={builderState.editingDay}
        onSave={handleSaveDay}
        onDelete={handleDeleteDay}
        onCancel={() => setBuilderState({ open: false })}
      />
    );
  }

  return (
    <div className="flex min-h-full flex-col bg-oled px-[var(--spacing-screen-x)] pt-4 pb-6">
      <header className="mb-4 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium text-ink-muted">
            {plan
              ? `Programm „${plan.program.name}“ · Start ${formatIsoDateDe(
                  plan.program.startDate
                )}`
              : 'Trainingsplan'}
          </p>
          <h1 className="mt-0.5 font-display text-[28px] font-semibold leading-tight tracking-tight text-white">
            Training starten
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
            Wähle deinen Trainingstag frei oder stelle eigene Tage aus Blöcken
            zusammen.
          </p>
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

      {error && (
        <AppCard className="mb-3 border-[var(--color-score-1)]">
          <p className="text-xs font-semibold text-[var(--color-score-1)]">
            {error}
          </p>
        </AppCard>
      )}

      <div className="flex flex-1 flex-col gap-3">
        {loading && !plan ? (
          <AppCard>
            <p className="py-4 text-center text-xs text-ink-muted">
              Lade Trainingsplan aus SQLite …
            </p>
          </AppCard>
        ) : (
          plan?.rotationDays.map((day) => {
            const expanded = expandedDayId === day.id;
            const totalExercises = day.templates.reduce(
              (sum, t) => sum + t.items.length,
              0
            );
            const totalSets = day.templates.reduce(
              (sum, t) => sum + t.items.reduce((s, i) => s + i.targetSets, 0),
              0
            );
            const blockNames =
              day.templates.length > 0
                ? day.templates.map((t) => t.name).join(' + ')
                : 'Kein Block zugeordnet';

            return (
              <AppCard key={day.id} className="overflow-hidden p-0">
                <div className="flex items-center gap-2 p-3">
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
                    <Play size={14} strokeWidth={2.5} aria-hidden="true" />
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
            );
          })
        )}

        {/* Letzte abgeschlossene Workouts (live aus SQLite) */}
        {recentWorkouts.length > 0 && (
          <div className="mt-2 space-y-2">
            <h2 className="px-0.5 font-display text-sm font-bold text-ink-secondary">
              Zuletzt absolviert (SQLite)
            </h2>
            {recentWorkouts.map((w) => (
              <AppCard key={w.id} className="p-3">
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
                    {formatDecimalDe(w.totalVolumeKg ?? 0, 0)} kg
                  </span>
                  {w.strengthPerformanceRating !== null && (
                    <span className="inline-flex items-center gap-1 font-mono font-semibold text-headline tabular-nums">
                      <Star size={12} aria-hidden="true" />
                      <span>{w.strengthPerformanceRating}/5</span>
                    </span>
                  )}
                </div>
                {w.workoutNotes && (
                  <p className="mt-1 text-[11px] text-ink-muted">
                    Hinweis: {w.workoutNotes}
                  </p>
                )}
              </AppCard>
            ))}
          </div>
        )}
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
      <PlateCalculatorModal
        open={plateCalcOpen}
        onClose={() => setPlateCalcOpen(false)}
      />
    </div>
  );
}
