import { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Minus,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { AppCard } from '../../components/AppCard';
import { MuscleGroupIllustration } from '../../components/MuscleAnatomyVisual';
import type { ExerciseRecord, MuscleGroup } from '../../../data/catalog/types';
import type {
  RotationDayRecord,
  WorkoutTemplateRecord,
} from '../../../data/workout/types';
import type { EditableTemplateExerciseInput } from '../../../data/workout/workoutRepository';
import { ExercisePickerSheet } from './ExercisePickerSheet';

interface DraftExerciseRow {
  localKey: string;
  templateItemId: number | null;
  exerciseId: number;
  exerciseDisplayName: string;
  muscleGroupName: string;
  targetSets: number;
  repMin: string;
  repMax: string;
}

export interface DayBuilderSavePayload {
  label: string;
  templateIds: number[];
  editingDayId?: number;
  templateUpdates: Array<{
    templateId: number;
    items: EditableTemplateExerciseInput[];
  }>;
}

interface DayBuilderSheetProps {
  templates: WorkoutTemplateRecord[];
  editingDay?: RotationDayRecord | null;
  muscleGroups: MuscleGroup[];
  allExercises: ExerciseRecord[];
  onSave: (payload: DayBuilderSavePayload) => Promise<void>;
  onDelete?: (dayId: number) => Promise<void>;
  onCancel: () => void;
}

function buildInitialDraftMap(
  templates: WorkoutTemplateRecord[]
): Record<number, DraftExerciseRow[]> {
  const map: Record<number, DraftExerciseRow[]> = {};
  for (const tmpl of templates) {
    map[tmpl.id] = tmpl.items.map((item, idx) => ({
      localKey: `item-${item.id}-${idx}`,
      templateItemId: item.id,
      exerciseId: item.exerciseId,
      exerciseDisplayName: item.exerciseDisplayName,
      muscleGroupName: item.muscleGroupName,
      targetSets: item.targetSets,
      repMin: item.repMin !== null ? String(item.repMin) : '',
      repMax: item.repMax !== null ? String(item.repMax) : '',
    }));
  }
  return map;
}

function parseOptionalRep(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isFinite(parsed) && parsed > 0 ? Math.min(100, parsed) : null;
}

/**
 * Formular zum Anpassen oder Zusammenstellen eines Trainingstags:
 * - Blöcke übersichtlich untereinander wählen / kombinieren
 * - Übungen jedes gewählten Blocks direkt bearbeiten (tauschen, Sätze, Wdh., Reihenfolge, hinzufügen, löschen)
 */
export function DayBuilderSheet({
  templates,
  editingDay,
  muscleGroups,
  allExercises,
  onSave,
  onDelete,
  onCancel,
}: DayBuilderSheetProps) {
  const isEditing = Boolean(editingDay);
  const [label, setLabel] = useState(editingDay?.label ?? '');
  const [selectedIds, setSelectedIds] = useState<number[]>(
    editingDay?.templateIds ?? []
  );
  const [draftItemsByTemplate, setDraftItemsByTemplate] = useState<
    Record<number, DraftExerciseRow[]>
  >(() => buildInitialDraftMap(templates));
  const [dirtyTemplateIds, setDirtyTemplateIds] = useState<Set<number>>(
    () => new Set()
  );
  const [pickerTarget, setPickerTarget] = useState<
    | null
    | { mode: 'add'; templateId: number }
    | { mode: 'swap'; templateId: number; localKey: string }
  >(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const templateMap = new Map(templates.map((t) => [t.id, t]));
  const selectedTemplates = selectedIds
    .map((id) => templateMap.get(id))
    .filter((t): t is WorkoutTemplateRecord => Boolean(t));

  const getRows = (templateId: number): DraftExerciseRow[] =>
    draftItemsByTemplate[templateId] ?? [];

  const updateTemplateRows = (
    templateId: number,
    updater: (rows: DraftExerciseRow[]) => DraftExerciseRow[]
  ) => {
    setDraftItemsByTemplate((prev) => ({
      ...prev,
      [templateId]: updater(prev[templateId] ?? []),
    }));
    setDirtyTemplateIds((prev) => {
      const next = new Set(prev);
      next.add(templateId);
      return next;
    });
  };

  const totalExercises = selectedTemplates.reduce(
    (sum, t) => sum + getRows(t.id).length,
    0
  );
  const totalSets = selectedTemplates.reduce(
    (sum, t) =>
      sum + getRows(t.id).reduce((s, item) => s + item.targetSets, 0),
    0
  );

  const toggleTemplate = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const moveSelectedBlock = (index: number, delta: -1 | 1) => {
    setSelectedIds((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const moveExercise = (templateId: number, index: number, delta: -1 | 1) => {
    updateTemplateRows(templateId, (rows) => {
      const target = index + delta;
      if (target < 0 || target >= rows.length) return rows;
      const copy = [...rows];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const changeTargetSets = (
    templateId: number,
    localKey: string,
    delta: -1 | 1
  ) => {
    updateTemplateRows(templateId, (rows) =>
      rows.map((row) =>
        row.localKey === localKey
          ? {
              ...row,
              targetSets: Math.max(1, Math.min(12, row.targetSets + delta)),
            }
          : row
      )
    );
  };

  const updateRepField = (
    templateId: number,
    localKey: string,
    field: 'repMin' | 'repMax',
    value: string
  ) => {
    const cleaned = value.replace(/[^0-9]/g, '').slice(0, 3);
    updateTemplateRows(templateId, (rows) =>
      rows.map((row) =>
        row.localKey === localKey ? { ...row, [field]: cleaned } : row
      )
    );
  };

  const removeExercise = (templateId: number, localKey: string) => {
    updateTemplateRows(templateId, (rows) =>
      rows.filter((row) => row.localKey !== localKey)
    );
  };

  const handlePickExercise = (exercise: ExerciseRecord) => {
    if (!pickerTarget) return;
    if (pickerTarget.mode === 'add') {
      updateTemplateRows(pickerTarget.templateId, (rows) => [
        ...rows,
        {
          localKey: `new-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          templateItemId: null,
          exerciseId: exercise.id,
          exerciseDisplayName: exercise.resolvedDisplayName,
          muscleGroupName: exercise.muscleGroupName,
          targetSets: 3,
          repMin: '8',
          repMax: '12',
        },
      ]);
    } else {
      updateTemplateRows(pickerTarget.templateId, (rows) =>
        rows.map((row) =>
          row.localKey === pickerTarget.localKey
            ? {
                ...row,
                exerciseId: exercise.id,
                exerciseDisplayName: exercise.resolvedDisplayName,
                muscleGroupName: exercise.muscleGroupName,
              }
            : row
        )
      );
    }
    setPickerTarget(null);
  };

  const handleSubmit = async () => {
    if (!label.trim()) {
      setError(
        'Bitte einen Namen für den Trainingstag angeben (z. B. Push A).'
      );
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const templateUpdates = Array.from(dirtyTemplateIds)
        .filter((tid) => selectedIds.includes(tid))
        .map((templateId) => ({
          templateId,
          items: getRows(templateId).map((row) => ({
            templateItemId: row.templateItemId,
            exerciseId: row.exerciseId,
            targetSets: row.targetSets,
            repMin: parseOptionalRep(row.repMin),
            repMax: parseOptionalRep(row.repMax),
          })),
        }));

      await onSave({
        label: label.trim(),
        templateIds: selectedIds,
        editingDayId: editingDay?.id,
        templateUpdates,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Trainingstag konnte nicht gespeichert werden.'
      );
      setSaving(false);
    }
  };

  if (pickerTarget) {
    const targetTmpl = templateMap.get(pickerTarget.templateId);
    return (
      <ExercisePickerSheet
        title={
          pickerTarget.mode === 'swap'
            ? 'Übung austauschen'
            : 'Übung hinzufügen'
        }
        subtitle={`Block · ${targetTmpl?.name ?? 'Trainingstag'}`}
        muscleGroups={muscleGroups}
        exercises={allExercises}
        onPick={handlePickExercise}
        onCancel={() => setPickerTarget(null)}
      />
    );
  }

  return (
    <div className="flex min-h-full flex-col bg-oled px-[var(--spacing-screen-x)] pt-3 pb-6">
      <header className="mb-3 flex items-center gap-2">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Zurück"
          className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-[var(--radius-control)] border border-hairline bg-surface text-ink hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-accent"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-ink-muted">
            Trainingsplan
          </p>
          <h1 className="truncate font-display text-xl font-bold text-headline">
            {isEditing ? 'Trainingstag anpassen' : 'Neuer Trainingstag'}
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
        {/* Name */}
        <AppCard className="p-3">
          <label
            htmlFor="day-label-input"
            className="mb-1.5 block text-xs font-semibold text-ink-secondary"
          >
            Name des Trainingstags
          </label>
          <input
            id="day-label-input"
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="z. B. PUSH A, Push Full Body A, Oberkörper …"
            className="min-h-[42px] w-full rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-3 text-sm text-ink placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
          />
        </AppCard>

        {/* Blöcke übersichtlich untereinander auswählen */}
        <AppCard className="space-y-2 p-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-ink">
              Blöcke wählen
            </h2>
            <span className="font-mono text-xs text-accent tabular-nums">
              {selectedTemplates.length} gewählt
            </span>
          </div>
          <p className="text-[11px] text-ink-muted">
            Tippe einen oder mehrere Blöcke an (z. B. Push A + Beine A für einen
            Kombi-Tag).
          </p>

          <div className="flex flex-col gap-1.5">
            {templates.map((tmpl) => {
              const chosen = selectedIds.includes(tmpl.id);
              const rows = getRows(tmpl.id);
              const blockSets = rows.reduce((s, r) => s + r.targetSets, 0);
              return (
                <button
                  key={tmpl.id}
                  type="button"
                  onClick={() => toggleTemplate(tmpl.id)}
                  className={`flex min-h-[46px] items-center justify-between gap-2 rounded-[var(--radius-control)] border px-3 py-2 text-left transition-colors ${
                    chosen
                      ? 'border-[var(--color-accent-border)] bg-accent-soft'
                      : 'border-hairline bg-surface-elevated hover:bg-surface-pressed'
                  }`}
                >
                  <div className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-ink">
                      {tmpl.name}
                    </span>
                    <span className="block font-mono text-[11px] text-ink-muted tabular-nums">
                      {rows.length} Übungen · {blockSets} Zielsätze
                    </span>
                  </div>
                  {chosen ? (
                    <Check
                      className="h-4 w-4 shrink-0 text-accent"
                      strokeWidth={2.5}
                    />
                  ) : (
                    <Plus className="h-4 w-4 shrink-0 text-ink-muted" />
                  )}
                </button>
              );
            })}
          </div>
        </AppCard>

        {/* Übungen, Satzanzahl, Wdh. & Reihenfolge direkt bearbeiten */}
        {selectedTemplates.length > 0 && (
          <AppCard className="space-y-3 p-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-ink">
                Übungen & Sätze bearbeiten
              </h2>
              <span className="font-mono text-xs text-ink-secondary tabular-nums">
                {totalExercises} Übungen · {totalSets} Sätze
              </span>
            </div>

            <div className="space-y-3">
              {selectedTemplates.map((tmpl, blockIdx) => {
                const rows = getRows(tmpl.id);
                return (
                  <div
                    key={tmpl.id}
                    className="space-y-2 rounded-[14px] border border-hairline bg-oled p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-mono text-xs font-bold text-accent tabular-nums">
                          {blockIdx + 1}.{' '}
                        </span>
                        <span className="text-sm font-bold text-ink">
                          {tmpl.name}
                        </span>
                        <span className="ml-1.5 font-mono text-[11px] text-ink-muted tabular-nums">
                          ({rows.length})
                        </span>
                      </div>

                      {selectedTemplates.length > 1 && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={blockIdx === 0}
                            onClick={() => moveSelectedBlock(blockIdx, -1)}
                            aria-label={`${tmpl.name} nach oben`}
                            className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-hairline bg-surface text-ink disabled:opacity-30"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={blockIdx === selectedTemplates.length - 1}
                            onClick={() => moveSelectedBlock(blockIdx, 1)}
                            aria-label={`${tmpl.name} nach unten`}
                            className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-hairline bg-surface text-ink disabled:opacity-30"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {rows.length === 0 ? (
                      <p className="rounded-[10px] border border-dashed border-hairline px-3 py-2 text-center text-xs text-ink-muted">
                        Noch keine Übungen in diesem Block.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {rows.map((row, exIdx) => (
                          <div
                            key={row.localKey}
                            className="space-y-2 rounded-[12px] border border-hairline bg-surface p-2.5"
                          >
                            {/* Zeile 1: Übung + Reihenfolge + Löschen */}
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex min-w-0 flex-1 items-center gap-2">
                                <MuscleGroupIllustration
                                  muscleName={row.muscleGroupName}
                                  size="xs"
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-xs font-semibold text-white">
                                    <span className="mr-1 font-mono text-[11px] text-ink-muted tabular-nums">
                                      {exIdx + 1}.
                                    </span>
                                    {row.exerciseDisplayName}
                                  </p>
                                  <p className="truncate text-[10px] text-ink-muted">
                                    {row.muscleGroupName}
                                  </p>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  disabled={exIdx === 0}
                                  onClick={() =>
                                    moveExercise(tmpl.id, exIdx, -1)
                                  }
                                  aria-label={`${row.exerciseDisplayName} nach oben`}
                                  className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-hairline bg-surface-elevated text-ink-secondary disabled:opacity-25"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={exIdx === rows.length - 1}
                                  onClick={() =>
                                    moveExercise(tmpl.id, exIdx, 1)
                                  }
                                  aria-label={`${row.exerciseDisplayName} nach unten`}
                                  className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-hairline bg-surface-elevated text-ink-secondary disabled:opacity-25"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    removeExercise(tmpl.id, row.localKey)
                                  }
                                  aria-label={`${row.exerciseDisplayName} entfernen`}
                                  className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-hairline bg-surface-elevated text-ink-muted hover:text-[var(--color-score-1)]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Zeile 2: Sätze, Wdh.-Ziel & Tauschen */}
                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2">
                              {/* Sätze-Stepper */}
                              <div className="flex items-center gap-1.5">
                                <span className="text-[11px] font-medium text-ink-secondary">
                                  Sätze
                                </span>
                                <div className="flex items-center overflow-hidden rounded-[8px] border border-hairline bg-surface-elevated">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      changeTargetSets(
                                        tmpl.id,
                                        row.localKey,
                                        -1
                                      )
                                    }
                                    disabled={row.targetSets <= 1}
                                    aria-label="Ein Satz weniger"
                                    className="flex h-8 w-8 items-center justify-center text-ink-secondary hover:text-white disabled:opacity-30"
                                  >
                                    <Minus className="h-3.5 w-3.5" />
                                  </button>
                                  <span className="min-w-[24px] text-center font-mono text-xs font-bold text-white tabular-nums">
                                    {row.targetSets}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      changeTargetSets(
                                        tmpl.id,
                                        row.localKey,
                                        1
                                      )
                                    }
                                    disabled={row.targetSets >= 12}
                                    aria-label="Ein Satz mehr"
                                    className="flex h-8 w-8 items-center justify-center text-ink-secondary hover:text-white disabled:opacity-30"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>

                              {/* Wdh. Min-Max */}
                              <div className="flex items-center gap-1">
                                <span className="text-[11px] font-medium text-ink-secondary">
                                  Wdh.
                                </span>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={row.repMin}
                                  onChange={(e) =>
                                    updateRepField(
                                      tmpl.id,
                                      row.localKey,
                                      'repMin',
                                      e.target.value
                                    )
                                  }
                                  placeholder="8"
                                  aria-label="Mindest-Wiederholungen"
                                  className="h-8 w-10 rounded-[8px] border border-hairline bg-surface-elevated px-1.5 text-center font-mono text-xs text-white placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
                                />
                                <span className="text-xs text-ink-muted">–</span>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={row.repMax}
                                  onChange={(e) =>
                                    updateRepField(
                                      tmpl.id,
                                      row.localKey,
                                      'repMax',
                                      e.target.value
                                    )
                                  }
                                  placeholder="12"
                                  aria-label="Maximal-Wiederholungen"
                                  className="h-8 w-10 rounded-[8px] border border-hairline bg-surface-elevated px-1.5 text-center font-mono text-xs text-white placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
                                />
                              </div>

                              {/* Übung austauschen */}
                              <button
                                type="button"
                                onClick={() =>
                                  setPickerTarget({
                                    mode: 'swap',
                                    templateId: tmpl.id,
                                    localKey: row.localKey,
                                  })
                                }
                                className="flex h-8 items-center gap-1 rounded-[8px] border border-[var(--color-accent-border)] bg-accent-soft px-2.5 text-[11px] font-semibold text-accent hover:bg-accent hover:text-white"
                              >
                                <RefreshCw className="h-3 w-3" />
                                <span>Tauschen</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setPickerTarget({ mode: 'add', templateId: tmpl.id })
                      }
                      className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-[10px] border border-dashed border-[var(--color-accent-border)] bg-accent-soft/60 px-3 text-xs font-semibold text-accent hover:bg-accent-soft"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Übung zu „{tmpl.name}“ hinzufügen</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </AppCard>
        )}

        {/* Löschen beim Bearbeiten */}
        {isEditing && editingDay && onDelete && (
          <AppCard className="p-3">
            {confirmDelete ? (
              <div className="space-y-2">
                <p className="text-xs text-ink">
                  Trainingstag „{editingDay.label}“ löschen? Bereits absolvierte
                  Workouts bleiben vollständig erhalten.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[42px] rounded-[var(--radius-sm)] border border-hairline bg-surface text-xs font-semibold text-ink-secondary"
                  >
                    Abbrechen
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDelete(editingDay.id)}
                    className="min-h-[42px] rounded-[var(--radius-sm)] bg-[var(--color-score-1)] text-xs font-bold text-oled"
                  >
                    Ja, löschen
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-hairline bg-surface-elevated text-xs font-semibold text-ink-muted hover:text-[var(--color-score-1)]"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Trainingstag löschen</span>
              </button>
            )}
          </AppCard>
        )}
      </div>

      <div className="mt-4 grid grid-cols-[1fr_2fr] gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[48px] rounded-[var(--radius-control)] border border-hairline bg-surface text-sm font-semibold text-ink-secondary"
        >
          Abbrechen
        </button>
        <button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={saving}
          className="min-h-[48px] rounded-[var(--radius-control)] bg-accent px-4 font-display text-base font-bold text-ink-on-accent shadow-[var(--shadow-accent-cta)] disabled:opacity-60"
        >
          {saving ? 'Speichere …' : 'Trainingstag speichern'}
        </button>
      </div>
    </div>
  );
}
