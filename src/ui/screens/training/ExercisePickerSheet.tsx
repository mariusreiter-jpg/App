import { useMemo, useState } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { AppCard } from '../../components/AppCard';
import {
  labelBenchAngle,
  labelBodyPosition,
  labelCableHeight,
  labelEquipment,
  labelLoadType,
  type ExerciseRecord,
  type MuscleGroup,
} from '../../../data/catalog/types';

interface ExercisePickerSheetProps {
  title: string;
  subtitle: string;
  muscleGroups: MuscleGroup[];
  exercises: ExerciseRecord[];
  onPick: (exercise: ExerciseRecord) => void;
  onCancel: () => void;
}

/**
 * 3-Tap-Übungsauswahl für "Übung tauschen" und "Übung hinzufügen" im laufenden Workout.
 */
export function ExercisePickerSheet({
  title,
  subtitle,
  muscleGroups,
  exercises,
  onPick,
  onCancel,
}: ExercisePickerSheetProps) {
  const [selectedMgId, setSelectedMgId] = useState<number | null>(null);
  const [selectedMovement, setSelectedMovement] = useState<string | null>(null);

  const activeExercises = useMemo(
    () => exercises.filter((e) => !e.isArchived),
    [exercises]
  );

  const selectedMg = muscleGroups.find((mg) => mg.id === selectedMgId) ?? null;

  const inMg = useMemo(
    () =>
      selectedMgId === null
        ? []
        : activeExercises.filter((e) => e.primaryMuscleGroupId === selectedMgId),
    [activeExercises, selectedMgId]
  );

  const movements = useMemo(() => {
    const map = new Map<string, number>();
    for (const ex of inMg) {
      map.set(ex.movement, (map.get(ex.movement) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }, [inMg]);

  const variants = useMemo(
    () =>
      selectedMovement
        ? inMg.filter((e) => e.movement === selectedMovement)
        : [],
    [inMg, selectedMovement]
  );

  const step = selectedMgId === null ? 1 : selectedMovement === null ? 2 : 3;

  return (
    <div className="flex min-h-full flex-col bg-transparent px-[var(--spacing-screen-x)] pt-4 pb-6">
      <header className="mb-3 flex items-center gap-2">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Zurück zum Workout"
          className="flex min-h-[var(--spacing-touch)] min-w-[var(--spacing-touch)] items-center justify-center rounded-[var(--radius-control)] border border-hairline bg-surface text-ink hover:bg-surface-elevated"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <p className="truncate text-[11px] font-medium text-ink-muted">
            {subtitle}
          </p>
          <h1 className="truncate font-display text-xl font-bold text-headline">
            {title}
          </h1>
        </div>
      </header>

      {/* 3-Tap-Pfad */}
      <nav className="mb-3 grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => {
            setSelectedMgId(null);
            setSelectedMovement(null);
          }}
          className={`min-h-[var(--spacing-touch)] rounded-[var(--radius-sm)] border px-2 text-left ${
            step === 1
              ? 'border-[var(--color-accent-border)] bg-accent-soft'
              : 'border-hairline bg-surface'
          }`}
        >
          <span className="block font-mono text-[10px] text-ink-muted">
            1. Muskel
          </span>
          <span className="block truncate text-xs font-semibold text-ink">
            {selectedMg?.name ?? 'Wählen'}
          </span>
        </button>

        <button
          type="button"
          disabled={selectedMgId === null}
          onClick={() => setSelectedMovement(null)}
          className={`min-h-[var(--spacing-touch)] rounded-[var(--radius-sm)] border px-2 text-left disabled:opacity-45 ${
            step === 2
              ? 'border-[var(--color-accent-border)] bg-accent-soft'
              : 'border-hairline bg-surface'
          }`}
        >
          <span className="block font-mono text-[10px] text-ink-muted">
            2. Bewegung
          </span>
          <span className="block truncate text-xs font-semibold text-ink">
            {selectedMovement ?? 'Wählen'}
          </span>
        </button>

        <div
          className={`flex min-h-[var(--spacing-touch)] flex-col justify-center rounded-[var(--radius-sm)] border px-2 ${
            step === 3
              ? 'border-[var(--color-accent-border)] bg-accent-soft'
              : 'border-hairline bg-surface opacity-45'
          }`}
        >
          <span className="block font-mono text-[10px] text-ink-muted">
            3. Variante
          </span>
          <span className="block truncate text-xs font-semibold text-ink">
            {step === 3 ? `${variants.length} Treffer` : '–'}
          </span>
        </div>
      </nav>

      <div className="flex-1">
        {step === 1 ? (
          <div className="grid grid-cols-2 gap-2">
            {muscleGroups.map((mg) => {
              const count = activeExercises.filter(
                (e) => e.primaryMuscleGroupId === mg.id
              ).length;
              return (
                <button
                  key={mg.id}
                  type="button"
                  onClick={() => {
                    setSelectedMgId(mg.id);
                    setSelectedMovement(null);
                  }}
                  className="flex min-h-[var(--spacing-touch-lg)] items-center justify-between gap-2 rounded-[var(--radius-control)] border border-hairline bg-surface px-3.5 py-2.5 text-left hover:border-[var(--color-accent-border)] hover:bg-surface-elevated"
                >
                  <div className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-ink">
                      {mg.name}
                    </span>
                    <span className="block font-mono text-[11px] text-ink-muted tabular-nums">
                      {count} {count === 1 ? 'Übung' : 'Übungen'}
                    </span>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-ink-muted" />
                </button>
              );
            })}
          </div>
        ) : step === 2 ? (
          movements.length === 0 ? (
            <AppCard>
              <p className="text-xs text-ink-secondary">
                Keine Übungen für diese Muskelgruppe vorhanden.
              </p>
            </AppCard>
          ) : (
            <ul className="space-y-2">
              {movements.map((mv) => (
                <li key={mv.name}>
                  <button
                    type="button"
                    onClick={() => setSelectedMovement(mv.name)}
                    className="flex min-h-[var(--spacing-touch-lg)] w-full items-center justify-between gap-3 rounded-[var(--radius-control)] border border-hairline bg-surface px-4 py-2.5 text-left hover:border-[var(--color-accent-border)] hover:bg-surface-elevated"
                  >
                    <div className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-ink">
                        {mv.name}
                      </span>
                      <span className="block font-mono text-[11px] text-ink-muted tabular-nums">
                        {mv.count}{' '}
                        {mv.count === 1 ? 'Variante' : 'Varianten'}
                      </span>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-accent" />
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : (
          <ul className="space-y-2">
            {variants.map((ex) => {
              const meta = [
                labelEquipment(ex.equipment),
                labelLoadType(ex.loadType),
                labelBenchAngle(ex.benchAngle),
                labelBodyPosition(ex.bodyPosition),
                labelCableHeight(ex.cableHeight)
                  ? `Kabel ${labelCableHeight(ex.cableHeight)}`
                  : null,
                ex.variantNote,
              ]
                .filter(Boolean)
                .join(' · ');

              return (
                <li key={ex.id}>
                  <button
                    type="button"
                    onClick={() => onPick(ex)}
                    className="flex min-h-[var(--spacing-touch-lg)] w-full items-center justify-between gap-3 rounded-[var(--radius-control)] border border-hairline bg-surface px-4 py-3 text-left hover:border-[var(--color-accent-border)] hover:bg-surface-elevated"
                  >
                    <div className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-ink">
                        {ex.resolvedDisplayName}
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] text-ink-muted">
                        {meta}
                      </span>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-accent" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
