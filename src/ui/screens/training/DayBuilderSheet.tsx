import { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Plus,
  Trash2,
} from 'lucide-react';
import { AppCard } from '../../components/AppCard';
import type {
  RotationDayRecord,
  WorkoutTemplateRecord,
} from '../../../data/workout/types';

interface DayBuilderSheetProps {
  templates: WorkoutTemplateRecord[];
  editingDay?: RotationDayRecord | null;
  onSave: (
    label: string,
    templateIds: number[],
    editingDayId?: number
  ) => Promise<void>;
  onDelete?: (dayId: number) => Promise<void>;
  onCancel: () => void;
}

/**
 * Formular zum freien Zusammenstellen eines Trainingstags aus beliebigen Blöcken (SPEC 3.6).
 * Beispiel: "Push Full Body A" = Block "Push A" + Block "Beine A", oder ein einzelner Block.
 */
export function DayBuilderSheet({
  templates,
  editingDay,
  onSave,
  onDelete,
  onCancel,
}: DayBuilderSheetProps) {
  const isEditing = Boolean(editingDay);
  const [label, setLabel] = useState(editingDay?.label ?? '');
  const [selectedIds, setSelectedIds] = useState<number[]>(
    editingDay?.templateIds ?? []
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const templateMap = new Map(templates.map((t) => [t.id, t]));
  const selectedTemplates = selectedIds
    .map((id) => templateMap.get(id))
    .filter((t): t is WorkoutTemplateRecord => Boolean(t));

  const totalExercises = selectedTemplates.reduce(
    (sum, t) => sum + t.items.length,
    0
  );
  const totalSets = selectedTemplates.reduce(
    (sum, t) =>
      sum + t.items.reduce((s, item) => s + item.targetSets, 0),
    0
  );

  const toggleTemplate = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const moveSelected = (index: number, delta: -1 | 1) => {
    setSelectedIds((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handleSubmit = async () => {
    if (!label.trim()) {
      setError('Bitte einen Namen für den Trainingstag angeben (z. B. Push Full Body A).');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(label.trim(), selectedIds, editingDay?.id);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Trainingstag konnte nicht gespeichert werden.'
      );
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-full flex-col bg-oled px-[var(--spacing-screen-x)] pt-4 pb-6">
      <header className="mb-4 flex items-center gap-2">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Zurück"
          className="flex min-h-[var(--spacing-touch)] min-w-[var(--spacing-touch)] items-center justify-center rounded-[var(--radius-control)] border border-hairline bg-surface text-ink hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-accent"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-ink-muted">
            Trainingsplan · SPEC 3.6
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
        <AppCard>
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
            className="min-h-[var(--spacing-touch)] w-full rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-3 text-sm text-ink placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
          />
          <p className="mt-1.5 text-[11px] text-ink-muted">
            Keine feste Rotation — du wählst beim Start frei, welchen Tag du
            trainierst.
          </p>
        </AppCard>

        {/* Blöcke auswählen */}
        <AppCard className="space-y-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-ink">
              Blöcke frei kombinieren
            </h2>
            <span className="font-mono text-xs text-accent tabular-nums">
              {selectedTemplates.length} gewählt
            </span>
          </div>
          <p className="text-[11px] text-ink-muted">
            Tippe einen oder mehrere Blöcke an (z. B. Push A + Beine A für einen
            Kombi-Tag).
          </p>

          <div className="grid grid-cols-2 gap-2">
            {templates.map((tmpl) => {
              const chosen = selectedIds.includes(tmpl.id);
              return (
                <button
                  key={tmpl.id}
                  type="button"
                  onClick={() => toggleTemplate(tmpl.id)}
                  className={`flex min-h-[var(--spacing-touch-lg)] items-center justify-between gap-2 rounded-[var(--radius-control)] border px-3 py-2 text-left transition-colors ${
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
                      {tmpl.items.length} Übungen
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

        {/* Reihenfolge & Vorschau */}
        {selectedTemplates.length > 0 && (
          <AppCard className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-ink">
                Reihenfolge im Workout
              </h2>
              <span className="font-mono text-xs text-ink-secondary tabular-nums">
                {totalExercises} Übungen · {totalSets} Zielsätze
              </span>
            </div>

            <ul className="space-y-1.5">
              {selectedTemplates.map((tmpl, idx) => (
                <li
                  key={tmpl.id}
                  className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-hairline bg-oled px-3 py-2"
                >
                  <div className="min-w-0">
                    <span className="font-mono text-xs font-bold text-accent tabular-nums">
                      {idx + 1}.{' '}
                    </span>
                    <span className="text-sm font-semibold text-ink">
                      {tmpl.name}
                    </span>
                    <span className="ml-1.5 text-xs text-ink-muted">
                      ({tmpl.items.length} Übungen)
                    </span>
                  </div>

                  {selectedTemplates.length > 1 && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveSelected(idx, -1)}
                        aria-label={`${tmpl.name} nach oben`}
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-[var(--radius-sm)] border border-hairline bg-surface text-ink disabled:opacity-30"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === selectedTemplates.length - 1}
                        onClick={() => moveSelected(idx, 1)}
                        aria-label={`${tmpl.name} nach unten`}
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-[var(--radius-sm)] border border-hairline bg-surface text-ink disabled:opacity-30"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </AppCard>
        )}

        {/* Löschen beim Bearbeiten */}
        {isEditing && editingDay && onDelete && (
          <AppCard>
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
                    className="min-h-[var(--spacing-touch)] rounded-[var(--radius-sm)] border border-hairline bg-surface text-xs font-semibold text-ink-secondary"
                  >
                    Abbrechen
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDelete(editingDay.id)}
                    className="min-h-[var(--spacing-touch)] rounded-[var(--radius-sm)] bg-[var(--color-score-1)] text-xs font-bold text-oled"
                  >
                    Ja, löschen
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="flex min-h-[var(--spacing-touch)] w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-hairline bg-surface-elevated text-xs font-semibold text-ink-muted hover:text-[var(--color-score-1)]"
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
          {saving ? 'Speichere …' : 'Trainingstag speichern'}
        </button>
      </div>
    </div>
  );
}
