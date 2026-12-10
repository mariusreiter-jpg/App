import { ChevronDown, ChevronUp } from 'lucide-react';
import { formatDecimalDe } from '../format/deFormat';

interface ScrollWheelPickerProps {
  label: string;
  unit?: string;
  options: number[];
  value: number;
  decimals?: number;
  onChange: (next: number) => void;
}

/**
 * Taktiles Scroll-Rad / Walzen-Element für Variante C.
 * Zeigt vorherigen, aktiven und nächsten Wert mit klarer Rastzone und >= 48 px Touch-Steuerung.
 */
export function ScrollWheelPicker({
  label,
  unit,
  options,
  value,
  decimals = 1,
  onChange,
}: ScrollWheelPickerProps) {
  const currentIndex = Math.max(
    0,
    options.findIndex((item) => Math.abs(item - value) < 0.001)
  );
  const prevValue = currentIndex > 0 ? options[currentIndex - 1] : null;
  const nextValue =
    currentIndex < options.length - 1 ? options[currentIndex + 1] : null;

  const stepPrev = () => {
    if (currentIndex > 0) {
      onChange(options[currentIndex - 1]);
    }
  };

  const stepNext = () => {
    if (currentIndex < options.length - 1) {
      onChange(options[currentIndex + 1]);
    }
  };

  return (
    <div
      className="flex flex-col items-stretch rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2"
      onWheel={(event) => {
        event.preventDefault();
        if (event.deltaY > 0) {
          stepNext();
        } else if (event.deltaY < 0) {
          stepPrev();
        }
      }}
    >
      <div className="mb-1 flex items-baseline justify-between px-1">
        <span className="text-[11px] font-medium text-ink-secondary">
          {label}
        </span>
        {unit && (
          <span className="font-mono text-[10px] text-ink-muted">{unit}</span>
        )}
      </div>

      <button
        type="button"
        onClick={stepPrev}
        disabled={prevValue === null}
        aria-label={`${label} einen Schritt nach oben`}
        className="flex min-h-[var(--spacing-touch)] items-center justify-center gap-1 rounded-[var(--radius-sm)] font-mono text-xs text-ink-muted tabular-nums transition-colors hover:bg-surface-pressed hover:text-ink-secondary disabled:opacity-25 focus-visible:outline-2 focus-visible:outline-accent"
      >
        <ChevronUp size={14} />
        <span>
          {prevValue !== null ? formatDecimalDe(prevValue, decimals) : '–'}
        </span>
      </button>

      <div className="my-0.5 flex h-12 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-accent-border)] bg-surface-pressed font-mono text-xl font-bold text-ink tabular-nums shadow-[var(--shadow-accent-ring)]">
        {formatDecimalDe(value, decimals)}
      </div>

      <button
        type="button"
        onClick={stepNext}
        disabled={nextValue === null}
        aria-label={`${label} einen Schritt nach unten`}
        className="flex min-h-[var(--spacing-touch)] items-center justify-center gap-1 rounded-[var(--radius-sm)] font-mono text-xs text-ink-muted tabular-nums transition-colors hover:bg-surface-pressed hover:text-ink-secondary disabled:opacity-25 focus-visible:outline-2 focus-visible:outline-accent"
      >
        <ChevronDown size={14} />
        <span>
          {nextValue !== null ? formatDecimalDe(nextValue, decimals) : '–'}
        </span>
      </button>
    </div>
  );
}
