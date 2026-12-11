import { Check } from 'lucide-react';
import { formatDecimalDe, formatWeightDe } from '../format/deFormat';
import type { DensityMode } from './ScoreSelector';

export interface LoggedSetItem {
  id: number;
  setOrder: number;
  setTypeLabel: string;
  targetReps: string;
  loadKg: number;
  addedWeightKg?: number;
  reps: number;
  partials?: number;
  rir: number | null;
  effortType?: 'RIR' | 'RPE';
  sideLabel?: string;
  completed: boolean;
}

interface SetRowProps {
  setItem: LoggedSetItem;
  isActive: boolean;
  density?: DensityMode;
  showEffort?: boolean;
  showSetType?: boolean;
  onSelect: () => void;
  onToggleComplete: () => void;
}

/**
 * Wiederverwendbare Satz-Zeile (Regel 6).
 * Zeigt Satznummer (im einfachen Modus schlicht „Satz 1, Satz 2 …“ ohne Satztyp-Etikett),
 * Zielbereich, Seite (bei unilateral), Gewicht + Zusatzgewicht, Wdh. (+ Partials),
 * optional RIR/RPE und Abhak-Button (>= 48 px).
 */
export function SetRow({
  setItem,
  isActive,
  density,
  showEffort = true,
  showSetType = true,
  onSelect,
  onToggleComplete,
}: SetRowProps) {
  const rowPadding = density === 'compact' ? 'px-2.5 py-1.5' : 'px-3.5 py-2.5';
  const effortLabel = setItem.effortType ?? 'RIR';
  const hasAdded = (setItem.addedWeightKg ?? 0) > 0;
  const hasPartials = (setItem.partials ?? 0) > 0;
  const displayEffort = showEffort && setItem.rir !== null;

  return (
    <div
      className={`flex items-center gap-2 rounded-[var(--radius-control)] border transition-colors duration-150 ${rowPadding} ${
        isActive
          ? 'border-[var(--color-accent-border)] bg-accent-soft'
          : setItem.completed
            ? 'border-hairline bg-surface text-ink-secondary'
            : 'border-hairline bg-surface-elevated'
      }`}
    >
      <button
        type="button"
        onClick={onSelect}
        className="flex min-h-[var(--spacing-touch)] min-w-0 flex-1 items-center justify-between gap-2 text-left focus-visible:outline-2 focus-visible:outline-accent"
      >
        <div className="min-w-0">
          {showSetType ? (
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono text-xs font-bold text-ink-muted tabular-nums">
                #{setItem.setOrder}
              </span>
              <span className="truncate text-sm font-semibold text-ink">
                {setItem.setTypeLabel}
              </span>
            </div>
          ) : (
            <span className="block truncate text-sm font-semibold text-ink tabular-nums">
              Satz {setItem.setOrder}
            </span>
          )}
          <p className="mt-0.5 truncate text-[11px] text-ink-muted tabular-nums">
            Ziel {setItem.targetReps} Wdh.
            {setItem.sideLabel ? ` · ${setItem.sideLabel}` : ''}
          </p>
        </div>

        <div className="flex shrink-0 items-baseline gap-2.5 font-mono tabular-nums">
          <div className="text-right">
            <span className="text-base font-bold text-ink">
              {formatWeightDe(setItem.loadKg)}
            </span>
            {hasAdded && (
              <span className="text-[11px] font-semibold text-accent-secondary">
                +{formatDecimalDe(setItem.addedWeightKg ?? 0, 1)}
              </span>
            )}
            <span className="ml-0.5 text-[11px] text-ink-muted">kg</span>
          </div>
          <div className="text-right">
            <span className="text-base font-bold text-ink">{setItem.reps}</span>
            {hasPartials && (
              <span className="text-[11px] font-semibold text-accent-tertiary">
                +{setItem.partials}p
              </span>
            )}
            <span className="ml-0.5 text-[11px] text-ink-muted">Wdh</span>
          </div>
          {displayEffort && setItem.rir !== null && (
            <div className="text-right">
              <span className="text-xs font-semibold text-ink-secondary">
                {effortLabel} {formatDecimalDe(setItem.rir, 1)}
              </span>
            </div>
          )}
        </div>
      </button>

      <button
        type="button"
        onClick={onToggleComplete}
        aria-label={
          setItem.completed
            ? `Satz ${setItem.setOrder} wieder öffnen`
            : `Satz ${setItem.setOrder} als erledigt markieren`
        }
        className={`flex min-h-[var(--spacing-touch)] min-w-[var(--spacing-touch)] shrink-0 items-center justify-center rounded-[var(--radius-sm)] border transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-accent ${
          setItem.completed
            ? 'border-transparent bg-accent text-ink-on-accent'
            : 'border-hairline bg-surface text-ink-muted hover:text-ink'
        }`}
      >
        <Check size={18} strokeWidth={2.5} />
      </button>
    </div>
  );
}
