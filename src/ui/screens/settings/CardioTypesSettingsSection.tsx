import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Activity, Check, RotateCcw } from 'lucide-react';
import { AppCard } from '../../components/AppCard';
import {
  CARDIO_EXERCISE_TYPE_CATALOG,
  DEFAULT_CARDIO_EXERCISE_TYPES,
  type HealthConnectExerciseTypeCode,
} from '../../../data/healthconnect/healthConnectTypes';
import {
  getCardioExerciseTypes,
  saveCardioExerciseTypes,
} from '../../../data/healthconnect/healthConnectRepository';

interface CardioTypesSettingsSectionProps {
  onDataChanged: () => void;
  dragHandle?: ReactNode;
}

/**
 * Schritt 8 (SPEC 3.7): Health-Connect-Trainingstypen, die als Cardio (min) summiert werden.
 * Krafttraining ist standardmäßig abgewählt; Änderungen berechnen bestehende HC-Cardio-Summen
 * sofort neu, ohne manuelle Cardio-Werte jemals zu überschreiben.
 */
export function CardioTypesSettingsSection({
  onDataChanged,
  dragHandle,
}: CardioTypesSettingsSectionProps) {
  const [selected, setSelected] = useState<HealthConnectExerciseTypeCode[]>([
    ...DEFAULT_CARDIO_EXERCISE_TYPES,
  ]);
  const [saving, setSaving] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);

  const load = useCallback(async () => {
    const types = await getCardioExerciseTypes();
    setSelected(types);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const selectedSet = new Set<string>(selected);

  const persist = async (next: HealthConnectExerciseTypeCode[]) => {
    setSaving(true);
    setStatusText(null);
    try {
      const res = await saveCardioExerciseTypes(next);
      setSelected(res.selected);
      onDataChanged();
      setStatusText(
        res.recalculatedDays > 0
          ? `Gespeichert · ${res.recalculatedDays} synchronisierte Tage neu berechnet (manuelle Werte geschützt).`
          : 'Cardio-Filter gespeichert.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = (code: HealthConnectExerciseTypeCode) => {
    const next = selectedSet.has(code)
      ? selected.filter((item) => item !== code)
      : [...selected, code];
    void persist(next);
  };

  const handleResetDefaults = () => {
    void persist([...DEFAULT_CARDIO_EXERCISE_TYPES]);
  };

  return (
    <AppCard>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          {dragHandle}
          <Activity
            className="h-4 w-4 shrink-0 text-accent-secondary"
            strokeWidth={1.9}
            aria-hidden="true"
          />
          <h2 className="truncate font-display text-base font-bold text-ink">
            Health Connect · Cardio-Typen
          </h2>
        </div>
        <span className="shrink-0 font-mono text-xs text-ink-muted tabular-nums">
          {selected.length}/{CARDIO_EXERCISE_TYPE_CATALOG.length}
        </span>
      </div>

      <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
        Angehakte Health-Connect-Trainings werden täglich als{' '}
        <strong className="text-ink">Cardio (min)</strong> summiert. Alle
        einzelnen Sessions bleiben in der Tagesansicht sichtbar; Krafttraining
        zählt standardmäßig nicht.
      </p>

      <ul className="mt-3 divide-y divide-[var(--color-divider)] rounded-[var(--radius-control)] border border-hairline bg-surface-elevated">
        {CARDIO_EXERCISE_TYPE_CATALOG.map((opt) => {
          const checked = selectedSet.has(opt.code);
          return (
            <li key={opt.code}>
              <button
                type="button"
                role="checkbox"
                aria-checked={checked}
                disabled={saving}
                onClick={() => handleToggle(opt.code)}
                className="flex min-h-[var(--spacing-touch)] w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors hover:bg-surface-pressed focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
              >
                <div className="min-w-0">
                  <span className="block text-sm font-semibold text-ink">
                    {opt.label}
                  </span>
                  <span className="block truncate font-mono text-[10px] text-ink-muted">
                    {opt.code}
                    {opt.note ? ` · ${opt.note}` : ''}
                  </span>
                </div>
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border transition-colors ${
                    checked
                      ? 'border-[var(--color-accent-border)] bg-accent text-ink-on-accent'
                      : 'border-hairline bg-oled text-transparent'
                  }`}
                >
                  <Check size={14} strokeWidth={3} aria-hidden="true" />
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <span className="text-[11px] text-accent-secondary">
          {statusText ?? ''}
        </span>
        <button
          type="button"
          disabled={saving}
          onClick={handleResetDefaults}
          className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] border border-hairline bg-surface-elevated px-2.5 text-xs font-semibold text-ink-secondary hover:text-ink disabled:opacity-50"
        >
          <RotateCcw size={12} aria-hidden="true" />
          <span>Standard</span>
        </button>
      </div>
    </AppCard>
  );
}
