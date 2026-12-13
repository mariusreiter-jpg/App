export type ScoreStyleMode = 'scale' | 'numbers' | 'bars';
export type DensityMode = 'spacious' | 'compact' | 'balanced';

interface ScoreSelectorProps {
  label: string;
  value: number | null;
  onChange: (next: number) => void;
  onClear?: () => void;
  styleMode?: ScoreStyleMode;
  density?: DensityMode;
  /** Bei Stress & Hunger ist 1 = niedrig/gut (grün) und 5 = hoch/schlecht (rot) */
  inverted?: boolean;
  invertedHint?: string;
}

const SCORE_LEVELS = [1, 2, 3, 4, 5] as const;

const SCORE_LABELS: Record<number, string> = {
  1: 'Sehr niedrig',
  2: 'Niedrig',
  3: 'Mittel',
  4: 'Gut',
  5: 'Sehr hoch',
};

const INVERTED_LABELS: Record<number, string> = {
  1: 'Sehr niedrig',
  2: 'Niedrig',
  3: 'Mittel',
  4: 'Erhöht',
  5: 'Sehr hoch',
};

function getColorClasses(score: number, inverted: boolean): {
  bg: string;
  border: string;
  text: string;
  onBg: string;
} {
  const effective = inverted ? 6 - score : score;
  switch (effective) {
    case 1:
      return {
        bg: 'bg-score-1',
        border: 'border-score-1',
        text: 'text-score-1',
        onBg: 'text-white',
      };
    case 2:
      return {
        bg: 'bg-score-2',
        border: 'border-score-2',
        text: 'text-score-2',
        onBg: 'text-black',
      };
    case 3:
      return {
        bg: 'bg-score-3',
        border: 'border-score-3',
        text: 'text-score-3',
        onBg: 'text-black',
      };
    case 4:
      return {
        bg: 'bg-score-4',
        border: 'border-score-4',
        text: 'text-score-4',
        onBg: 'text-black',
      };
    default:
      return {
        bg: 'bg-score-5',
        border: 'border-score-5',
        text: 'text-score-5',
        onBg: 'text-black',
      };
  }
}

/**
 * Wiederverwendbare Bewertung 1–5 im Clean-Dark-Stil.
 * Jedes Segment hat mindestens 48 px Touch-Höhe.
 */
export function ScoreSelector({
  label,
  value,
  onChange,
  onClear,
  styleMode = 'numbers',
  density = 'compact',
  inverted = false,
  invertedHint = '1 niedrig · 5 hoch',
}: ScoreSelectorProps) {
  const activeColors =
    value !== null ? getColorClasses(value, inverted) : null;
  const valueText =
    value !== null
      ? (inverted ? INVERTED_LABELS : SCORE_LABELS)[value] ?? String(value)
      : 'Offen';

  const handleSelect = (level: number) => {
    if (value === level && onClear) {
      onClear();
      return;
    }
    onChange(level);
  };

  if (styleMode === 'numbers') {
    return (
      <div
        className={`flex flex-col gap-1.5 ${
          density === 'compact' ? 'py-1.5' : 'py-2'
        }`}
      >
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs font-semibold text-ink sm:text-sm">
            {label}
          </span>
          <span className="shrink-0 text-[11px] text-ink-muted tabular-nums">
            {value !== null ? (
              <span
                className={`font-mono font-semibold ${
                  activeColors ? activeColors.text : 'text-ink-secondary'
                }`}
              >
                {value}/5 · {valueText}
              </span>
            ) : inverted ? (
              invertedHint
            ) : (
              'Offen'
            )}
          </span>
        </div>

        <div
          role="radiogroup"
          aria-label={label}
          className="grid w-full grid-cols-5 gap-1.5"
        >
          {SCORE_LEVELS.map((level) => {
            const selected = value !== null && level === value;
            const colors = getColorClasses(level, inverted);
            return (
              <button
                key={level}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={`${label} ${level} von 5`}
                onClick={() => handleSelect(level)}
                className={`flex min-h-[40px] items-center justify-center rounded-[10px] font-mono text-sm font-semibold tabular-nums transition-all duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-accent ${
                  selected
                    ? `${colors.bg} ${colors.onBg} shadow-sm`
                    : 'bg-surface-elevated text-ink-secondary hover:bg-surface-pressed hover:text-white'
                }`}
              >
                {level}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (styleMode === 'scale') {
    return (
      <div className="flex flex-col gap-1.5 py-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-sm font-semibold text-ink">{label}</span>
          <span
            className={`font-mono text-xs font-semibold tabular-nums ${
              activeColors ? activeColors.text : 'text-ink-muted'
            }`}
          >
            {value !== null ? `${value}/5 · ${valueText}` : valueText}
          </span>
        </div>

        <div
          role="radiogroup"
          aria-label={label}
          className="grid grid-cols-5 gap-1.5"
        >
          {SCORE_LEVELS.map((level) => {
            const selected = value !== null && level === value;
            const filled = value !== null && level <= value;
            const colors = getColorClasses(level, inverted);

            return (
              <button
                key={level}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={`${label} ${level} von 5`}
                onClick={() => handleSelect(level)}
                className={`flex min-h-[var(--spacing-touch)] flex-col items-center justify-center gap-1 rounded-[12px] border transition-all duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-accent ${
                  selected
                    ? `${colors.border} bg-surface-elevated`
                    : 'border-transparent bg-surface-elevated/70 hover:bg-surface-elevated'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-7 rounded-full transition-opacity duration-150 ${
                    filled ? colors.bg : 'bg-white/15'
                  } ${selected ? 'opacity-100' : filled ? 'opacity-75' : 'opacity-40'}`}
                />
                <span
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    selected ? 'text-white' : 'text-ink-muted'
                  }`}
                >
                  {level}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5 py-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium text-ink">{label}</span>
        <span className="text-xs font-medium text-ink-secondary tabular-nums">
          <span
            className={`font-mono font-semibold ${
              activeColors ? activeColors.text : 'text-ink-muted'
            }`}
          >
            {value !== null ? value : '–'}
          </span>
          <span className="text-ink-muted"> · </span>
          <span>{valueText}</span>
        </span>
      </div>

      <div
        role="radiogroup"
        aria-label={label}
        className="grid grid-cols-5 overflow-hidden rounded-[12px] bg-surface-elevated"
      >
        {SCORE_LEVELS.map((level) => {
          const selected = value !== null && level === value;
          const colors = getColorClasses(level, inverted);

          return (
            <button
              key={level}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`${label} ${level} von 5`}
              onClick={() => handleSelect(level)}
              className={`relative flex min-h-[var(--spacing-touch)] items-center justify-center border-r border-white/[0.06] font-mono text-sm font-semibold tabular-nums transition-colors duration-150 last:border-r-0 focus-visible:outline-2 focus-visible:outline-accent ${
                selected
                  ? 'bg-surface-pressed text-white'
                  : 'text-ink-muted hover:text-ink-secondary'
              }`}
            >
              <span>{level}</span>
              <span
                aria-hidden="true"
                className={`absolute inset-x-2 bottom-1 h-1 rounded-full ${
                  selected ? colors.bg : 'bg-transparent'
                }`}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
