import { Minus, Plus } from 'lucide-react';
import { formatDecimalDe } from '../format/deFormat';

interface StepperControlProps {
  label: string;
  unit?: string;
  value: number;
  step: number;
  min: number;
  max: number;
  decimals?: number;
  onChange: (next: number) => void;
  spacious?: boolean;
}

/**
 * Wiederverwendbarer +/– Stepper (Regel 6).
 * Touch-Ziele >= 48 px (56 px im großzügigen Gym-Modus), deutsche Dezimalkomma-Ausgabe.
 */
export function StepperControl({
  label,
  unit,
  value,
  step,
  min,
  max,
  decimals = 1,
  onChange,
  spacious = true,
}: StepperControlProps) {
  const decrement = () => {
    const next = Math.max(min, Number((value - step).toFixed(2)));
    onChange(next);
  };

  const increment = () => {
    const next = Math.min(max, Number((value + step).toFixed(2)));
    onChange(next);
  };

  const buttonSize = spacious
    ? 'min-h-[var(--spacing-touch-lg)] min-w-[var(--spacing-touch-lg)]'
    : 'min-h-[var(--spacing-touch)] min-w-[var(--spacing-touch)]';

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between px-0.5">
        <span className="text-xs font-medium text-ink-secondary">{label}</span>
        {unit && (
          <span className="font-mono text-[11px] text-ink-muted">
            ±{formatDecimalDe(step, decimals)} {unit}
          </span>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-1.5">
        <button
          type="button"
          onClick={decrement}
          disabled={value <= min}
          aria-label={`${label} verringern`}
          className={`flex ${buttonSize} items-center justify-center rounded-[var(--radius-sm)] border border-hairline bg-surface text-ink transition-colors duration-150 hover:bg-surface-pressed active:scale-[0.97] disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-accent`}
        >
          <Minus size={20} strokeWidth={2.25} />
        </button>

        <div className="flex min-w-0 flex-1 items-baseline justify-center gap-1 text-center">
          <span
            className={`font-mono font-bold tabular-nums text-ink ${
              spacious ? 'text-2xl' : 'text-xl'
            }`}
          >
            {formatDecimalDe(value, decimals)}
          </span>
          {unit && (
            <span className="font-mono text-xs font-medium text-ink-secondary">
              {unit}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={increment}
          disabled={value >= max}
          aria-label={`${label} erhöhen`}
          className={`flex ${buttonSize} items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-accent-border)] bg-accent-soft text-accent transition-colors duration-150 hover:bg-accent hover:text-ink-on-accent active:scale-[0.97] disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-accent`}
        >
          <Plus size={20} strokeWidth={2.25} />
        </button>
      </div>
    </div>
  );
}
