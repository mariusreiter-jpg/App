import { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Minus,
  Plus,
  Trash2,
} from 'lucide-react';
import { AppCard } from '../../components/AppCard';
import { MuscleGroupIllustration } from '../../components/MuscleAnatomyVisual';
import type { ExerciseRecord, MuscleGroup } from '../../../data/catalog/types';
import type {
  ActiveProgramPlan,
  CreateTrainingSplitInput,
  SplitDayDraft,
} from '../../../data/workout/types';
import { ExercisePickerSheet } from './ExercisePickerSheet';

interface SplitBuilderSheetProps {
  editingPlan?: ActiveProgramPlan | null;
  muscleGroups: MuscleGroup[];
  allExercises: ExerciseRecord[];
  onSave: (
    input: CreateTrainingSplitInput,
    editingProgramId?: number
  ) => Promise<void>;
  onCancel: () => void;
}

function buildInitialDays(plan?: ActiveProgramPlan | null): SplitDayDraft[] {
  if (plan && plan.rotationDays.length > 0) {
    return plan.rotationDays.map((day, idx) => ({
      id: `day-${day.id}-${idx}`,
      label: day.label,
      exercises: day.templates.flatMap((t) =>
        t.items.map((item) => ({
          exerciseId: item.exerciseId,
          exerciseDisplayName: item.exerciseDisplayName,
          muscleGroupName: item.muscleGroupName,
          targetSets: item.targetSets,
          repMin: item.repMin ?? 8,
          repMax: item.repMax ?? 12,
        }))
      ),
    }));
  }
  return [
    { id: `day-1-${Date.now()}`, label: 'Tag 1', exercises: [] },
    { id: `day-2-${Date.now() + 1}`, label: 'Tag 2', exercises: [] },
  ];
}

/**
 * Vollständiger Trainingssplit-Builder zum Erstellen & Bearbeiten ganzer Splits
 * (Name, beliebig viele Trainingstage, Übungen mit geplanten Sätzen & Wdh.-Bereich).
 */
export function SplitBuilderSheet({
  editingPlan = null,
  muscleGroups,
  allExercises,
  onSave,
  onCancel,
}: SplitBuilderSheetProps) {
  const isEditing = Boolean(editingPlan);
  const [name, setName] = useState(editingPlan?.program.name ?? '');
  const [notes, setNotes] = useState(editingPlan?.program.notes ?? '');
  const [activateImmediately, setActivateImmediately] = useState<boolean>(
    editingPlan ? editingPlan.program.isActive : true
  );
  const [days, setDays] = useState<SplitDayDraft[]>(() =>
    buildInitialDays(editingPlan)
  );
  const [activeDayIdx, setActiveDayIdx] = useState<number>(0);
  const [pickingForDayId, setPickingForDayId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const safeDayIdx = Math.min(activeDayIdx, Math.max(0, days.length - 1));
  const currentDay = days[safeDayIdx] ?? null;

  const handleAddDay = () => {
    const nextIdx = days.length + 1;
    const nextDay: SplitDayDraft = {
      id: `day-${Date.now()}-${nextIdx}`,
      label: `Tag ${nextIdx}`,
      exercises: [],
    };
    setDays((prev) => [...prev, nextDay]);
    setActiveDayIdx(days.length);
  };

  const handleRemoveDay = (dayId: string) => {
    if (days.length <= 1) return;
    setDays((prev) => prev.filter((d) => d.id !== dayId));
    setActiveDayIdx((prev) => Math.max(0, prev - 1));
  };

  const handleRenameDay = (dayId: string, nextLabel: string) => {
    setDays((prev) =>
      prev.map((d) => (d.id === dayId ? { ...d, label: nextLabel } : d))
    );
  };

  const handlePickExercise = (exercise: ExerciseRecord) => {
    if (!pickingForDayId) return;
    setDays((prev) =>
      prev.map((d) =>
        d.id === pickingForDayId
          ? {
              ...d,
              exercises: [
                ...d.exercises,
                {
                  exerciseId: exercise.id,
                  exerciseDisplayName: exercise.resolvedDisplayName,
                  muscleGroupName: exercise.muscleGroupName,
                  targetSets: 2,
                  repMin: 8,
                  repMax: 12,
                },
              ],
            }
          : d
      )
    );
    setPickingForDayId(null);
  };

  const updateExercise = (
    dayId: string,
    exIdx: number,
    patch: Partial<SplitDayDraft['exercises'][number]>
  ) => {
    setDays((prev) =>
      prev.map((d) => {
        if (d.id !== dayId) return d;
        return {
          ...d,
          exercises: d.exercises.map((ex, i) =>
            i === exIdx ? { ...ex, ...patch } : ex
          ),
        };
      })
    );
  };

  const moveExercise = (dayId: string, exIdx: number, delta: -1 | 1) => {
    setDays((prev) =>
      prev.map((d) => {
        if (d.id !== dayId) return d;
        const target = exIdx + delta;
        if (target < 0 || target >= d.exercises.length) return d;
        const copy = [...d.exercises];
        const [moved] = copy.splice(exIdx, 1);
        copy.splice(target, 0, moved);
        return { ...d, exercises: copy };
      })
    );
  };

  const removeExercise = (dayId: string, exIdx: number) => {
    setDays((prev) =>
      prev.map((d) =>
        d.id === dayId
          ? { ...d, exercises: d.exercises.filter((_, i) => i !== exIdx) }
          : d
      )
    );
  };

  const handleSubmit = async () => {
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Bitte einen Namen für den Trainingssplit angeben (z. B. Push / Pull / Legs).');
      return;
    }
    const nonEmptyDays = days.filter((d) => d.label.trim().length > 0);
    if (nonEmptyDays.length === 0) {
      setError('Bitte mindestens einen Trainingstag benennen.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          name: cleanName,
          notes: notes.trim() || null,
          activateImmediately,
          days: nonEmptyDays.map((d) => ({
            label: d.label.trim(),
            exercises: d.exercises.map((ex) => ({
              exerciseId: ex.exerciseId,
              targetSets: ex.targetSets,
              repMin: ex.repMin,
              repMax: ex.repMax,
            })),
          })),
        },
        editingPlan?.program.id
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Trainingssplit konnte nicht gespeichert werden.'
      );
      setSaving(false);
    }
  };

  if (pickingForDayId) {
    const targetDay = days.find((d) => d.id === pickingForDayId);
    return (
      <ExercisePickerSheet
        title="Übung zum Tag hinzufügen"
        subtitle={
          targetDay ? `Trainingstag: ${targetDay.label}` : 'Übung auswählen'
        }
        muscleGroups={muscleGroups}
        exercises={allExercises}
        onPick={handlePickExercise}
        onCancel={() => setPickingForDayId(null)}
      />
    );
  }

  const totalExercises = days.reduce((s, d) => s + d.exercises.length, 0);
  const totalSets = days.reduce(
    (s, d) => s + d.exercises.reduce((a, e) => a + e.targetSets, 0),
    0
  );

  return (
    <div className="flex min-h-full flex-col bg-transparent px-[var(--spacing-screen-x)] pt-4 pb-6">
      <header className="mb-4 flex items-center gap-2">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Zurück zum Split-Katalog"
          className="flex min-h-[var(--spacing-touch)] min-w-[var(--spacing-touch)] items-center justify-center rounded-[var(--radius-control)] border border-hairline bg-surface text-ink hover:bg-surface-elevated"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-ink-muted">
            Split-Katalog · {days.length} Tage · {totalExercises} Übungen ·{' '}
            {totalSets} Sätze
          </p>
          <h1 className="truncate font-display text-xl font-bold text-headline">
            {isEditing ? 'Trainingssplit bearbeiten' : 'Neuer Trainingssplit'}
          </h1>
        </div>
      </header>

      {error && (
        <AppCard className="mb-3 border-[var(--color-score-1)]">
          <p className="text-xs font-semibold text-[var(--color-score-1)]">
            {error}
          </p>
        </AppCard>
      )}

      <div className="flex flex-1 flex-col gap-3">
        {/* Split-Name & Beschreibung */}
        <AppCard className="space-y-3">
          <div>
            <label
              htmlFor="split-name-input"
              className="mb-1.5 block text-xs font-semibold text-ink-secondary"
            >
              Name des Trainingssplits
            </label>
            <input
              id="split-name-input"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="z. B. Push / Pull / Legs, OK / UK Aufbau …"
              className="min-h-[var(--spacing-touch)] w-full rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-3 text-sm text-ink placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="split-notes-input"
              className="mb-1.5 block text-xs font-semibold text-ink-secondary"
            >
              Notiz / Ziel (optional)
            </label>
            <input
              id="split-notes-input"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="z. B. 4 Einheiten/Woche, Fokus Schulter & Beine"
              className="min-h-[42px] w-full rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-3 text-xs text-ink placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setActivateImmediately((prev) => !prev)}
            className="flex min-h-[42px] w-full items-center justify-between gap-2 rounded-[12px] border border-hairline bg-oled px-3 text-left text-xs font-medium text-ink"
          >
            <span>Nach dem Speichern direkt als aktiven Split nutzen</span>
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border ${
                activateImmediately
                  ? 'border-accent bg-accent text-ink-on-accent'
                  : 'border-white/20 bg-surface-elevated text-transparent'
              }`}
            >
              <Check size={13} strokeWidth={3} />
            </span>
          </button>
        </AppCard>

        {/* Trainingstage-Auswahl + Tag hinzufügen */}
        <AppCard className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-white">
              Trainingstage im Split
            </h2>
            <button
              type="button"
              onClick={handleAddDay}
              className="flex min-h-[36px] items-center gap-1 rounded-[10px] border border-[var(--color-accent-border)] bg-accent-soft px-2.5 text-xs font-bold text-accent hover:bg-accent hover:text-white"
            >
              <Plus size={14} />
              <span>Tag</span>
            </button>
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1 clean-scroll">
            {days.map((d, idx) => {
              const selected = idx === safeDayIdx;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setActiveDayIdx(idx)}
                  className={`flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-[12px] border px-3 text-xs font-semibold transition-colors ${
                    selected
                      ? 'border-white/30 bg-white text-black'
                      : 'border-white/[0.08] bg-surface-elevated text-ink-secondary hover:text-white'
                  }`}
                >
                  <span className="max-w-[120px] truncate">
                    {d.label.trim() || `Tag ${idx + 1}`}
                  </span>
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      selected ? 'text-black/70' : 'text-ink-muted'
                    }`}
                  >
                    ({d.exercises.length})
                  </span>
                </button>
              );
            })}
          </div>

          {/* Aktuell gewählter Trainingstag */}
          {currentDay && (
            <div className="space-y-3 border-t border-[var(--color-divider)] pt-3">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={currentDay.label}
                  onChange={(e) => handleRenameDay(currentDay.id, e.target.value)}
                  aria-label="Name des Trainingstags"
                  placeholder="z. B. Push A, Oberkörper, Beine …"
                  className="min-h-[44px] min-w-0 flex-1 rounded-[12px] border border-hairline bg-surface-elevated px-3 text-sm font-semibold text-white focus:border-[var(--color-accent-border)] focus:outline-none"
                />
                {days.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveDay(currentDay.id)}
                    aria-label={`${currentDay.label} entfernen`}
                    className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-[12px] border border-hairline bg-surface-elevated text-ink-muted hover:text-[var(--color-score-1)]"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>

              {currentDay.exercises.length === 0 ? (
                <div className="rounded-[14px] border border-dashed border-white/10 bg-oled p-4 text-center">
                  <p className="text-xs text-ink-secondary">
                    Noch keine Übungen in „{currentDay.label || 'diesem Tag'}“.
                  </p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {currentDay.exercises.map((ex, exIdx) => (
                    <li
                      key={`${currentDay.id}-${ex.exerciseId}-${exIdx}`}
                      className="space-y-2 rounded-[14px] border border-white/[0.07] bg-oled p-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <MuscleGroupIllustration
                          muscleName={ex.muscleGroupName}
                          size="xs"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-white">
                            {exIdx + 1}. {ex.exerciseDisplayName}
                          </p>
                          <p className="text-[11px] text-ink-muted">
                            {ex.muscleGroupName}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={exIdx === 0}
                            onClick={() => moveExercise(currentDay.id, exIdx, -1)}
                            aria-label="Nach oben"
                            className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-hairline bg-surface text-ink-secondary disabled:opacity-30"
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            type="button"
                            disabled={exIdx === currentDay.exercises.length - 1}
                            onClick={() => moveExercise(currentDay.id, exIdx, 1)}
                            aria-label="Nach unten"
                            className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-hairline bg-surface text-ink-secondary disabled:opacity-30"
                          >
                            <ArrowDown size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeExercise(currentDay.id, exIdx)}
                            aria-label="Übung entfernen"
                            className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-hairline bg-surface text-ink-muted hover:text-[var(--color-score-1)]"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>

                      {/* Sätze & Wdh.-Ziel kompakt anpassbar */}
                      <div className="flex items-center justify-between gap-2 border-t border-white/5 pt-2">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-ink-muted">Sätze:</span>
                          <button
                            type="button"
                            onClick={() =>
                              updateExercise(currentDay.id, exIdx, {
                                targetSets: Math.max(1, ex.targetSets - 1),
                              })
                            }
                            aria-label="Weniger Sätze"
                            className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-hairline bg-surface-elevated text-ink"
                          >
                            <Minus size={13} />
                          </button>
                          <span className="min-w-[22px] text-center font-mono text-xs font-bold text-white tabular-nums">
                            {ex.targetSets}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateExercise(currentDay.id, exIdx, {
                                targetSets: Math.min(10, ex.targetSets + 1),
                              })
                            }
                            aria-label="Mehr Sätze"
                            className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--color-accent-border)] bg-accent-soft text-accent"
                          >
                            <Plus size={13} />
                          </button>
                        </div>

                        <div className="flex items-center gap-1 text-[11px] text-ink-muted">
                          <span>Wdh.:</span>
                          <input
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={50}
                            value={ex.repMin}
                            onChange={(e) => {
                              const v = Math.max(1, Number(e.target.value) || 1);
                              updateExercise(currentDay.id, exIdx, {
                                repMin: v,
                                repMax: Math.max(v, ex.repMax),
                              });
                            }}
                            aria-label="Minimale Wiederholungen"
                            className="h-8 w-11 rounded-[8px] border border-hairline bg-surface-elevated text-center font-mono text-xs font-semibold text-white tabular-nums focus:border-accent focus:outline-none"
                          />
                          <span>–</span>
                          <input
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={50}
                            value={ex.repMax}
                            onChange={(e) => {
                              const v = Math.max(
                                ex.repMin,
                                Number(e.target.value) || ex.repMin
                              );
                              updateExercise(currentDay.id, exIdx, {
                                repMax: v,
                              });
                            }}
                            aria-label="Maximale Wiederholungen"
                            className="h-8 w-11 rounded-[8px] border border-hairline bg-surface-elevated text-center font-mono text-xs font-semibold text-white tabular-nums focus:border-accent focus:outline-none"
                          />
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              <button
                type="button"
                onClick={() => setPickingForDayId(currentDay.id)}
                className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[12px] border border-dashed border-[var(--color-accent-border)] bg-accent-soft text-xs font-bold text-accent hover:bg-accent hover:text-white"
              >
                <Plus size={15} />
                <span>Übung zu „{currentDay.label || 'Tag'}“ hinzufügen</span>
              </button>
            </div>
          )}
        </AppCard>
      </div>

      <div className="mt-4 grid grid-cols-[1fr_2fr] gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[var(--spacing-touch-lg)] rounded-[var(--radius-control)] border border-hairline bg-surface text-sm font-semibold text-ink-secondary"
        >
          Abbrechen
        </button>
        <button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={saving}
          className="min-h-[var(--spacing-touch-lg)] rounded-[var(--radius-control)] bg-accent px-4 font-display text-base font-bold text-ink-on-accent shadow-[var(--shadow-accent-cta)] disabled:opacity-60"
        >
          {saving ? 'Speichere …' : 'Split im Pool speichern'}
        </button>
      </div>
    </div>
  );
}
