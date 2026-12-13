import { useState } from 'react';
import { ArrowLeft, CheckCircle2, Flame } from 'lucide-react';
import { AppCard } from '../../components/AppCard';
import {
  BodyVolumeHeatmap,
  MuscleGroupIllustration,
  getMuscleHeatColor,
  type MuscleVolumeItem,
} from '../../components/MuscleAnatomyVisual';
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
  muscleVolumeItems: MuscleVolumeItem[];
  saveToTemplateName?: string | null;
  templateHasChanges?: boolean;
  onConfirmFinish: (params: {
    title: string;
    rating: number;
    notes: string | null;
    saveToTemplate: boolean;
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
 * - Visuelle Muskelgruppen-Heatmap (Hellgelb bis Dunkelrot nach Belastung)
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
  muscleVolumeItems,
  saveToTemplateName = null,
  templateHasChanges = false,
  onConfirmFinish,
  onCancel,
}: FinishWorkoutSheetProps) {
  const [title, setTitle] = useState(workoutTitle);
  const [rating, setRating] = useState<number>(4);
  const [notes, setNotes] = useState<string>('');
  const [saveToTemplate, setSaveToTemplate] = useState<boolean>(false);
  const [highlightedMuscle, setHighlightedMuscle] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const maxSets = muscleVolumeItems[0]?.hardSets ?? 1;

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
        saveToTemplate: Boolean(saveToTemplateName && saveToTemplate),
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
    <div className="flex min-h-full flex-col bg-transparent px-[var(--spacing-screen-x)] pt-4 pb-6">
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
            {formatIsoDateDe(workoutDateIso)} · Tag #{dailyLogId}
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
        {/* Beanspruchte Muskelgruppen (Thermische Heatmap Hellgelb -> Dunkelrot) */}
        {muscleVolumeItems.length > 0 && (
          <AppCard className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EF4444]/15 text-[#F97316]">
                  <Flame size={16} aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-display text-sm font-bold text-white">
                    Beanspruchte Muskelgruppen
                  </h2>
                  <p className="text-[11px] text-ink-secondary">
                    Belastung von Hellgelb bis Dunkelrot
                  </p>
                </div>
              </div>
              <span className="font-mono text-xs font-semibold text-white tabular-nums">
                {workingSetCount} Sätze
              </span>
            </div>

            <BodyVolumeHeatmap
              items={muscleVolumeItems}
              selectedMuscleName={highlightedMuscle}
              onSelectMuscle={setHighlightedMuscle}
              referenceMaxSets={6}
            />

            <ul className="flex flex-col gap-1.5">
              {muscleVolumeItems.map((item) => {
                const isSelected = highlightedMuscle === item.muscleGroupName;
                const isDimmed = highlightedMuscle !== null && !isSelected;
                const heatColor = getMuscleHeatColor(item.hardSets, maxSets, 6);
                return (
                  <li key={item.muscleGroupName}>
                    <button
                      type="button"
                      onClick={() =>
                        setHighlightedMuscle(
                          isSelected ? null : item.muscleGroupName
                        )
                      }
                      className={`flex w-full items-center gap-2.5 rounded-[12px] border px-2.5 py-2 text-left transition-all ${
                        isSelected
                          ? 'border-white/30 bg-surface-elevated'
                          : 'border-white/[0.06] bg-oled'
                      } ${isDimmed ? 'opacity-50' : ''}`}
                    >
                      <MuscleGroupIllustration
                        muscleName={item.muscleGroupName}
                        size="xs"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-xs font-semibold text-white">
                            {item.muscleGroupName}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] font-semibold text-white tabular-nums">
                            {item.hardSets}{' '}
                            {item.hardSets === 1 ? 'Satz' : 'Sätze'}{' '}
                            <span className="text-ink-muted">
                              ({item.sharePercent} %)
                            </span>
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.07]">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${Math.max(8, item.sharePercent)}%`,
                              backgroundColor: heatColor,
                            }}
                          />
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </AppCard>
        )}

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

        {saveToTemplateName && (
          <AppCard
            className={
              saveToTemplate ? 'border-[var(--color-accent-border)]' : ''
            }
          >
            <button
              type="button"
              role="switch"
              aria-checked={saveToTemplate}
              onClick={() => setSaveToTemplate((v) => !v)}
              className="flex w-full items-center justify-between gap-3 text-left"
            >
              <div className="min-w-0">
                <span className="block text-xs font-semibold text-white">
                  Änderungen in Vorlage „{saveToTemplateName}“ übernehmen
                  {templateHasChanges ? ' · angepasst' : ''}
                </span>
                <span className="mt-0.5 block text-[11px] text-ink-muted">
                  Speichert aktuelle Übungen, Reihenfolge & absolvierte
                  Satzzahlen für das nächste Training.
                </span>
              </div>
              <span
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  saveToTemplate ? 'bg-accent' : 'bg-surface-elevated ring-1 ring-white/15'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                    saveToTemplate ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>
          </AppCard>
        )}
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
