import { useState } from 'react';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import { AppCard } from '../../components/AppCard';
import { ScoreSelector } from '../../components/ScoreSelector';
import { formatDecimalDe, formatIsoDateDe } from '../../format/deFormat';

interface FinishWorkoutSheetProps {
  workoutTitle: string;
  workoutDateIso: string;
  dailyLogId: number;
  exerciseCount: number;
  loggedSetCount: number;
  workingSetCount: number;
  totalVolumeKg: number;
  onConfirmFinish: (params: {
    title: string;
    rating: number;
    notes: string | null;
  }) => Promise<void>;
  onCancel: () => void;
}

const NOTE_PRESETS = [
  'Progress',
  'Stabil',
  'Regress',
  'Wiedereinstieg',
  'Deload',
] as const;

/**
 * Abschluss-Ansicht eines Workouts (SPEC 3.6 & 3.10):
 * - Bewertung Stärke & Leistung (1–5) per ScoreSelector
 * - Hinweis zum Training (Progress / Regress / Freitext)
 * - Verknüpfung über workouts.daily_log_id zum Tag sichtbar
 */
export function FinishWorkoutSheet({
  workoutTitle,
  workoutDateIso,
  dailyLogId,
  exerciseCount,
  loggedSetCount,
  workingSetCount,
  totalVolumeKg,
  onConfirmFinish,
  onCancel,
}: FinishWorkoutSheetProps) {
  const [title, setTitle] = useState(workoutTitle);
  const [rating, setRating] = useState<number>(4);
  const [notes, setNotes] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const appendPreset = (preset: string) => {
    setNotes((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return preset;
      if (trimmed.toLowerCase().includes(preset.toLowerCase())) return prev;
      return `${trimmed} · ${preset}`;
    });
  };

  const handleConfirm = async () => {
    setSaving(true);
    setError(null);
    try {
      await onConfirmFinish({
        title: title.trim() || workoutTitle,
        rating,
        notes: notes.trim() || null,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Workout konnte nicht abgeschlossen werden.'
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
          aria-label="Zurück zum laufenden Workout"
          className="flex min-h-[var(--spacing-touch)] min-w-[var(--spacing-touch)] items-center justify-center rounded-[var(--radius-control)] border border-hairline bg-surface text-ink hover:bg-surface-elevated"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-ink-muted">
            {formatIsoDateDe(workoutDateIso)} · daily_log #{dailyLogId}
          </p>
          <h1 className="truncate font-display text-xl font-bold text-headline">
            Workout abschließen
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
        {/* Zusammenfassung */}
        <AppCard className="space-y-3">
          <div>
            <label
              htmlFor="finish-workout-title"
              className="mb-1.5 block text-xs font-semibold text-ink-secondary"
            >
              Bezeichnung im Daily-Tracker-Export
            </label>
            <input
              id="finish-workout-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="min-h-[var(--spacing-touch)] w-full rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-3 text-sm font-semibold text-ink focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-2 border-t border-[var(--color-divider)] pt-3 text-center">
            <div className="rounded-[var(--radius-sm)] bg-oled p-2">
              <span className="block font-mono text-lg font-bold text-ink tabular-nums">
                {exerciseCount}
              </span>
              <span className="block text-[11px] text-ink-muted">Übungen</span>
            </div>
            <div className="rounded-[var(--radius-sm)] bg-oled p-2">
              <span className="block font-mono text-lg font-bold text-headline tabular-nums">
                {workingSetCount}
              </span>
              <span className="block text-[11px] text-ink-muted">
                Arbeitssätze ({loggedSetCount})
              </span>
            </div>
            <div className="rounded-[var(--radius-sm)] bg-oled p-2">
              <span className="block font-mono text-lg font-bold text-ink tabular-nums">
                {formatDecimalDe(totalVolumeKg, 0)}
              </span>
              <span className="block text-[11px] text-ink-muted">
                Volumen (kg)
              </span>
            </div>
          </div>
        </AppCard>

        {/* Bewertung 1–5 (ScoreSelector aus ui/components) */}
        <AppCard>
          <ScoreSelector
            label="Stärke & Leistung"
            value={rating}
            onChange={setRating}
            styleMode="numbers"
            density="compact"
          />
          <p className="mt-1 text-[11px] text-ink-muted">
            Erscheint automatisch im Daily-Tracker-Export für den{' '}
            {formatIsoDateDe(workoutDateIso)}.
          </p>
        </AppCard>

        {/* Hinweise zum Training */}
        <AppCard className="space-y-2.5">
          <label
            htmlFor="finish-workout-notes"
            className="block text-xs font-semibold text-ink-secondary"
          >
            Hinweise zum Training (optional)
          </label>
          <div className="flex flex-wrap gap-1.5">
            {NOTE_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => appendPreset(preset)}
                className="min-h-[40px] rounded-[var(--radius-sm)] border border-hairline bg-surface-elevated px-3 text-xs font-semibold text-ink-secondary hover:border-[var(--color-accent-border)] hover:text-accent"
              >
                + {preset}
              </button>
            ))}
          </div>
          <textarea
            id="finish-workout-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="z. B. Progress bei Schrägbankdrücken, Schulter stabil …"
            className="w-full rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
          />
        </AppCard>
      </div>

      <div className="mt-4 grid grid-cols-[1fr_2fr] gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[var(--spacing-touch-lg)] rounded-[var(--radius-control)] border border-hairline bg-surface text-sm font-semibold text-ink-secondary"
        >
          Zurück
        </button>
        <button
          type="button"
          onClick={() => void handleConfirm()}
          disabled={saving}
          className="flex min-h-[var(--spacing-touch-lg)] items-center justify-center gap-2 rounded-[var(--radius-control)] bg-accent px-4 font-display text-base font-bold text-ink-on-accent shadow-[var(--shadow-accent-cta)] disabled:opacity-60"
        >
          <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          <span>{saving ? 'Speichere …' : 'Abschließen & speichern'}</span>
        </button>
      </div>
    </div>
  );
}
