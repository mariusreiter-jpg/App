import type {
  ConfigurableFieldMeta,
  FieldOverridesMap,
} from '../../data/catalog/types';

interface FieldOverrideControlProps {
  fields: ReadonlyArray<ConfigurableFieldMeta>;
  inheritedMap: Record<string, boolean>;
  inheritedSourceLabel: string;
  overrides: FieldOverridesMap;
  onChange: (next: FieldOverridesMap) => void;
}

/**
 * Wiederverwendbarer 3-Zustands-Umschalter für Feld-Sichtbarkeits-Overrides
 * pro Maschine oder pro Setup (SPEC 3.1: Vererbt / Anzeigen / Ausblenden).
 */
export function FieldOverrideControl({
  fields,
  inheritedMap,
  inheritedSourceLabel,
  overrides,
  onChange,
}: FieldOverrideControlProps) {
  const setOverride = (key: ConfigurableFieldMeta['key'], value: boolean | undefined) => {
    const next: FieldOverridesMap = { ...overrides };
    if (value === undefined) {
      delete next[key];
    } else {
      next[key] = value;
    }
    onChange(next);
  };

  return (
    <div className="divide-y divide-[var(--color-divider)]">
      {fields.map((field) => {
        const current = overrides[field.key];
        const inherited = Boolean(inheritedMap[field.key]);

        return (
          <div key={field.key} className="py-2.5 first:pt-1 last:pb-1">
            <div className="mb-1.5 flex items-baseline justify-between gap-2">
              <span className="text-xs font-semibold text-ink">
                {field.label}
              </span>
              <span className="text-[11px] text-ink-muted">
                {inheritedSourceLabel}: {inherited ? 'An' : 'Aus'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => setOverride(field.key, undefined)}
                className={`min-h-[var(--spacing-touch)] rounded-[var(--radius-sm)] border px-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                  current === undefined
                    ? 'border-[var(--color-accent-border)] bg-accent-soft text-accent'
                    : 'border-hairline bg-surface-elevated text-ink-secondary hover:text-ink'
                }`}
              >
                Vererbt ({inherited ? 'An' : 'Aus'})
              </button>
              <button
                type="button"
                onClick={() => setOverride(field.key, true)}
                className={`min-h-[var(--spacing-touch)] rounded-[var(--radius-sm)] border px-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                  current === true
                    ? 'border-[var(--color-accent-border)] bg-accent text-ink-on-accent'
                    : 'border-hairline bg-surface-elevated text-ink-secondary hover:text-ink'
                }`}
              >
                Anzeigen
              </button>
              <button
                type="button"
                onClick={() => setOverride(field.key, false)}
                className={`min-h-[var(--spacing-touch)] rounded-[var(--radius-sm)] border px-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                  current === false
                    ? 'border-[var(--color-accent-tertiary)] bg-surface-pressed text-[var(--color-accent-tertiary)]'
                    : 'border-hairline bg-surface-elevated text-ink-secondary hover:text-ink'
                }`}
              >
                Ausblenden
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
