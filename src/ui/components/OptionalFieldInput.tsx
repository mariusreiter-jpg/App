import { Ban, Pencil } from 'lucide-react';

interface OptionalFieldInputProps {
  id: string;
  label: string;
  placeholder: string;
  /** null = ausdrücklich "nicht vorhanden / nicht bestimmbar" (SPEC 3.2) */
  value: string | null;
  onChange: (next: string | null) => void;
  inputMode?: 'text' | 'numeric';
  sourceNote?: string;
}

/**
 * Wiederverwendbarer Baustein für SPEC 3.2 (Optionale Felder mit NULL):
 * Trennt klar zwischen "ausdrücklich nicht vorhanden" (NULL) und einem eingetragenen Wert,
 * statt ein leeres Eingabefeld zu zeigen, das wie "vergessen" wirkt.
 * Alle Touch-Ziele >= 48 px, nur zentrale Theme-Tokens.
 */
export function OptionalFieldInput({
  id,
  label,
  placeholder,
  value,
  onChange,
  inputMode = 'text',
  sourceNote,
}: OptionalFieldInputProps) {
  const isNullState = value === null;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2 px-0.5">
        <label htmlFor={id} className="text-xs font-semibold text-ink-secondary">
          {label}
        </label>
        {sourceNote && (
          <span className="text-[11px] text-ink-muted">{sourceNote}</span>
        )}
      </div>

      {isNullState ? (
        <div className="flex min-h-[var(--spacing-touch)] items-center justify-between gap-2 rounded-[var(--radius-control)] border border-dashed border-hairline bg-oled px-3 py-1.5">
          <div className="flex min-w-0 items-center gap-2 text-xs text-ink-muted">
            <Ban className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
            <span className="truncate">Nicht vorhanden / nicht bestimmbar</span>
          </div>
          <button
            type="button"
            onClick={() => onChange('')}
            className="flex min-h-[var(--spacing-touch)] shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] border border-hairline bg-surface-elevated px-3 text-xs font-semibold text-accent transition-colors hover:bg-surface-pressed focus-visible:outline-2 focus-visible:outline-accent"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Wert setzen</span>
          </button>
        </div>
      ) : (
        <div className="flex items-stretch gap-2">
          <input
            id={id}
            type="text"
            inputMode={inputMode}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="min-h-[var(--spacing-touch)] min-w-0 flex-1 rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-3 text-sm text-ink placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => onChange(null)}
            title="Als ausdrücklich nicht vorhanden markieren"
            className="flex min-h-[var(--spacing-touch)] shrink-0 items-center gap-1 rounded-[var(--radius-control)] border border-hairline bg-surface px-2.5 text-xs font-medium text-ink-muted transition-colors hover:bg-surface-elevated hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
          >
            <Ban className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Nicht vorh.</span>
          </button>
        </div>
      )}
    </div>
  );
}

interface OptionalFieldDisplayProps {
  label: string;
  value: string | number | null;
}

/**
 * Lese-Darstellung für SPEC 3.2: Zeigt NULL explizit als "Nicht vorhanden" (nie leer).
 */
export function OptionalFieldDisplay({
  label,
  value,
}: OptionalFieldDisplayProps) {
  const isMissing = value === null || value === undefined || value === '';

  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5 text-xs">
      <span className="text-ink-muted">{label}</span>
      {isMissing ? (
        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-muted">
          <Ban className="h-3 w-3" aria-hidden="true" />
          <span>Nicht vorhanden</span>
        </span>
      ) : (
        <span className="text-right font-medium text-ink">{value}</span>
      )}
    </div>
  );
}
