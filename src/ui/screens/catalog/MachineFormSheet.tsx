import { useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronUp } from 'lucide-react';
import { AppCard } from '../../components/AppCard';
import { OptionalFieldInput } from '../../components/OptionalFieldInput';
import { FieldOverrideControl } from '../../components/FieldOverrideControl';
import {
  CONFIGURABLE_FIELDS,
  MACHINE_LOAD_OPTIONS,
  resolveFieldVisibility,
  type FieldOverridesMap,
  type GlobalFieldConfig,
  type MachineInput,
  type MachineLoadType,
  type MachineRecord,
  type PlateEntryMode,
} from '../../../data/catalog/types';

interface MachineFormSheetProps {
  globalFieldConfig: GlobalFieldConfig;
  initialMachine?: MachineRecord | null;
  onSave: (input: MachineInput, editingId?: number) => Promise<void>;
  onCancel: () => void;
}

const MACHINE_OVERRIDABLE_FIELDS = CONFIGURABLE_FIELDS.filter(
  (f) => f.scope === 'maschine' || f.scope === 'setup'
);

/**
 * Formular zum Anlegen & Bearbeiten einer Maschine (SPEC 3.1, 3.2, 3.5):
 * - Ladeart (Plate Loaded / Stack-Pin / Kabel)
 * - Bei Plate Loaded: Eingabemodus "Gesamt" oder "Pro Seite"
 * - Baujahr mit ausdrücklichem "Nicht vorhanden"-Zustand (NULL)
 * - Feld-Sichtbarkeit pro Maschine überschreibbar (field_overrides)
 */
export function MachineFormSheet({
  globalFieldConfig,
  initialMachine,
  onSave,
  onCancel,
}: MachineFormSheetProps) {
  const isEditing = Boolean(initialMachine);

  const [name, setName] = useState(initialMachine?.name ?? '');
  const [manufacturer, setManufacturer] = useState<string | null>(
    initialMachine?.manufacturer ?? null
  );
  const [manufactureYearText, setManufactureYearText] = useState<string | null>(
    initialMachine?.manufactureYear !== null &&
      initialMachine?.manufactureYear !== undefined
      ? String(initialMachine.manufactureYear)
      : null
  );
  const [loadType, setLoadType] = useState<MachineLoadType | null>(
    initialMachine?.loadType ?? 'plate_loaded'
  );
  const [plateEntryMode, setPlateEntryMode] = useState<PlateEntryMode>(
    initialMachine?.plateEntryMode ?? 'per_side'
  );
  const [hasAdjustableCam, setHasAdjustableCam] = useState<boolean>(
    initialMachine?.hasAdjustableCam ?? false
  );
  const [notes, setNotes] = useState(initialMachine?.notes ?? '');
  const [fieldOverrides, setFieldOverrides] = useState<FieldOverridesMap>(
    initialMachine?.fieldOverrides ?? {}
  );
  const [overridesOpen, setOverridesOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const yearVis = resolveFieldVisibility(
    'manufacture_year',
    globalFieldConfig,
    fieldOverrides
  );
  const activeOverrideCount = Object.keys(fieldOverrides).length;

  const handleSubmit = async () => {
    if (!name.trim()) {
      setError('Bitte gib einen Maschinennamen an (z. B. Drax Vertical Presse).');
      return;
    }

    let parsedYear: number | null = null;
    if (manufactureYearText !== null && manufactureYearText.trim().length > 0) {
      const n = Number(manufactureYearText.trim());
      if (!Number.isInteger(n) || n < 1950 || n > 2050) {
        setError('Bitte ein gültiges Baujahr (1950–2050) angeben oder „Nicht vorhanden“ wählen.');
        return;
      }
      parsedYear = n;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          name: name.trim(),
          manufacturer:
            manufacturer !== null && manufacturer.trim().length > 0
              ? manufacturer.trim()
              : null,
          manufactureYear: parsedYear,
          loadType,
          plateEntryMode: loadType === 'plate_loaded' ? plateEntryMode : null,
          hasAdjustableCam,
          fieldOverrides,
          notes: notes.trim() || null,
        },
        initialMachine?.id
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Maschine konnte nicht gespeichert werden.'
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
          aria-label="Zurück"
          className="flex min-h-[var(--spacing-touch)] min-w-[var(--spacing-touch)] items-center justify-center rounded-[var(--radius-control)] border border-hairline bg-surface text-ink hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-accent"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-ink-muted">
            Maschinen-Verwaltung · SPEC 3.1 / 3.5
          </p>
          <h1 className="truncate font-display text-xl font-bold text-headline">
            {isEditing ? 'Maschine bearbeiten' : 'Neue Maschine anlegen'}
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
        <AppCard className="space-y-3">
          <div>
            <label
              htmlFor="machine-name"
              className="mb-1.5 block text-xs font-semibold text-ink-secondary"
            >
              Maschinenname
            </label>
            <input
              id="machine-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="z. B. Drax Vertical Chest Press"
              className="min-h-[var(--spacing-touch)] w-full rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-3 text-sm text-ink placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>

          <OptionalFieldInput
            id="machine-manufacturer"
            label="Hersteller"
            placeholder="z. B. Gym80, Panatta, Drax, Cybex …"
            value={manufacturer}
            onChange={setManufacturer}
          />

          {yearVis.visible ? (
            <OptionalFieldInput
              id="machine-year"
              label="Baujahr"
              placeholder="z. B. 2021"
              inputMode="numeric"
              value={manufactureYearText}
              onChange={setManufactureYearText}
              sourceNote={
                yearVis.source === 'maschine'
                  ? 'Überschrieben (Maschine)'
                  : 'Aktiv (Global)'
              }
            />
          ) : (
            <p className="rounded-[var(--radius-sm)] bg-oled px-3 py-2 text-[11px] text-ink-muted">
              Feld <strong className="text-ink-secondary">Baujahr</strong> ist
              ausgeblendet (über Einstellungen oder unten pro Maschine
              aktivierbar).
            </p>
          )}
        </AppCard>

        {/* Ladeart & Plate-Loaded-Eingabemodus */}
        <AppCard className="space-y-3">
          <div>
            <p className="mb-1.5 text-xs font-semibold text-ink-secondary">
              Ladeart
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {MACHINE_LOAD_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setLoadType(opt.value)}
                  className={`min-h-[var(--spacing-touch)] rounded-[var(--radius-sm)] border px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                    loadType === opt.value
                      ? 'border-[var(--color-accent-border)] bg-accent-soft text-accent'
                      : 'border-hairline bg-surface-elevated text-ink-secondary hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setLoadType(null)}
                className={`min-h-[var(--spacing-touch)] rounded-[var(--radius-sm)] border px-3 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                  loadType === null
                    ? 'border-[var(--color-accent-border)] bg-accent-soft text-accent'
                    : 'border-hairline bg-surface-elevated text-ink-muted hover:text-ink'
                }`}
              >
                Nicht angegeben
              </button>
            </div>
          </div>

          {loadType === 'plate_loaded' && (
            <div className="rounded-[var(--radius-control)] border border-hairline bg-oled p-3">
              <p className="text-xs font-semibold text-ink">
                Plate Loaded · Gewichtseingabe
              </p>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                Legt fest, ob du beim Loggen das Gesamtgewicht der Scheiben oder
                das Gewicht pro Seite einträgst.
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPlateEntryMode('total')}
                  className={`min-h-[var(--spacing-touch)] rounded-[var(--radius-sm)] border px-3 text-xs font-bold transition-colors ${
                    plateEntryMode === 'total'
                      ? 'border-[var(--color-accent-border)] bg-accent text-ink-on-accent'
                      : 'border-hairline bg-surface-elevated text-ink-secondary'
                  }`}
                >
                  Gesamt (alle Scheiben)
                </button>
                <button
                  type="button"
                  onClick={() => setPlateEntryMode('per_side')}
                  className={`min-h-[var(--spacing-touch)] rounded-[var(--radius-sm)] border px-3 text-xs font-bold transition-colors ${
                    plateEntryMode === 'per_side'
                      ? 'border-[var(--color-accent-border)] bg-accent text-ink-on-accent'
                      : 'border-hairline bg-surface-elevated text-ink-secondary'
                  }`}
                >
                  Pro Seite (je Dorn)
                </button>
              </div>
            </div>
          )}

          {/* Verstellbare Cam */}
          <button
            type="button"
            onClick={() => setHasAdjustableCam((prev) => !prev)}
            className="flex min-h-[var(--spacing-touch)] w-full items-center justify-between gap-3 rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-3 text-left"
          >
            <div>
              <span className="block text-xs font-semibold text-ink">
                Verstellbare Cam / Exzenter
              </span>
              <span className="block text-[11px] text-ink-muted">
                Kennzeichnet Maschinen mit einstellbarer Widerstandskurve
              </span>
            </div>
            <span
              className={`font-mono text-xs font-bold ${
                hasAdjustableCam ? 'text-accent' : 'text-ink-muted'
              }`}
            >
              {hasAdjustableCam ? 'JA' : 'NEIN'}
            </span>
          </button>

          <div>
            <label
              htmlFor="machine-notes"
              className="mb-1.5 block text-xs font-semibold text-ink-secondary"
            >
              Notizen (optional)
            </label>
            <textarea
              id="machine-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="z. B. Startgewicht Schlitten ca. 18 kg, steht im Freihantelbereich …"
              className="w-full rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>
        </AppCard>

        {/* Feld-Sichtbarkeit pro Maschine überschreiben */}
        <AppCard>
          <button
            type="button"
            onClick={() => setOverridesOpen((prev) => !prev)}
            className="flex min-h-[var(--spacing-touch)] w-full items-center justify-between gap-2 text-left"
          >
            <div>
              <span className="block text-sm font-semibold text-ink">
                Feld-Sichtbarkeit überschreiben
              </span>
              <span className="block text-[11px] text-ink-muted">
                {activeOverrideCount > 0
                  ? `${activeOverrideCount} Felder für diese Maschine überschrieben`
                  : 'Standard: erbt globale Einstellungen'}
              </span>
            </div>
            {overridesOpen ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-accent" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-ink-muted" />
            )}
          </button>

          {overridesOpen && (
            <div className="mt-2 border-t border-[var(--color-divider)] pt-2">
              <FieldOverrideControl
                fields={MACHINE_OVERRIDABLE_FIELDS}
                inheritedMap={globalFieldConfig}
                inheritedSourceLabel="Global"
                overrides={fieldOverrides}
                onChange={setFieldOverrides}
              />
            </div>
          )}
        </AppCard>
      </div>

      <div className="mt-4 grid grid-cols-[1fr_2fr] gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[var(--spacing-touch-lg)] rounded-[var(--radius-control)] border border-hairline bg-surface text-sm font-semibold text-ink-secondary hover:bg-surface-elevated"
        >
          Abbrechen
        </button>
        <button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={saving}
          className="min-h-[var(--spacing-touch-lg)] rounded-[var(--radius-control)] bg-accent px-4 font-display text-base font-bold text-ink-on-accent shadow-[var(--shadow-accent-cta)] transition-opacity hover:opacity-95 disabled:opacity-60"
        >
          {saving
            ? 'Speichere …'
            : isEditing
              ? 'Maschine aktualisieren'
              : 'Maschine speichern'}
        </button>
      </div>
    </div>
  );
}
