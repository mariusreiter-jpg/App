import { useMemo, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronUp, GitBranch } from 'lucide-react';
import { AppCard } from '../../components/AppCard';
import { OptionalFieldInput } from '../../components/OptionalFieldInput';
import { FieldOverrideControl } from '../../components/FieldOverrideControl';
import {
  CONFIGURABLE_FIELDS,
  SETUP_OPTIONAL_FIELDS,
  labelLoadType,
  labelPlateEntryMode,
  resolveFieldVisibility,
  type EffortType,
  type ExecutionType,
  type ExerciseRecord,
  type ExerciseSetupInput,
  type ExerciseSetupRecord,
  type FieldOverridesMap,
  type GlobalFieldConfig,
  type MachineRecord,
  type SetupOptionalFieldKey,
  type UnilateralLimb,
} from '../../../data/catalog/types';

interface SetupFormSheetProps {
  exercise: ExerciseRecord;
  machines: MachineRecord[];
  globalEffortType: EffortType;
  globalFieldConfig: GlobalFieldConfig;
  /** Wenn gesetzt, legt Speichern eine NEUE Version (version + 1) an; alte Version bleibt erhalten (SPEC 3.3). */
  editingSetup?: ExerciseSetupRecord | null;
  onSave: (
    input: ExerciseSetupInput,
    previousActiveSetupId?: number
  ) => Promise<void>;
  onCancel: () => void;
}

const SETUP_OVERRIDABLE_FIELDS = CONFIGURABLE_FIELDS.filter(
  (f) => f.scope === 'setup' || f.scope === 'satz'
);

/**
 * Formular für Übungs-Setups (SPEC 3.1–3.4):
 * - Alle optionalen Setup-Felder mit ausdrücklichem "Nicht vorhanden"-Zustand (NULL)
 * - Bilateral / Unilateral (Arm, Bein, eigene Labels)
 * - RIR / RPE pro Setup überschreibbar
 * - Feld-Sichtbarkeit kaskadiert Global → Maschine → Setup
 * - Bearbeiten erzeugt immer Version v+1, die alte Version bleibt unverändert erhalten
 */
export function SetupFormSheet({
  exercise,
  machines,
  globalEffortType,
  globalFieldConfig,
  editingSetup,
  onSave,
  onCancel,
}: SetupFormSheetProps) {
  const isNewVersion = Boolean(editingSetup);

  const [setupLabel, setSetupLabel] = useState(editingSetup?.setupLabel ?? '');
  const [machineId, setMachineId] = useState<number | null>(
    editingSetup?.machineId ?? null
  );
  const [executionType, setExecutionType] = useState<ExecutionType>(
    editingSetup?.executionType ?? 'bilateral'
  );
  const [unilateralLimb, setUnilateralLimb] = useState<UnilateralLimb>(
    editingSetup?.unilateralLimb ?? 'arm'
  );
  const [customLeftLabel, setCustomLeftLabel] = useState(
    editingSetup?.customLeftLabel ?? ''
  );
  const [customRightLabel, setCustomRightLabel] = useState(
    editingSetup?.customRightLabel ?? ''
  );
  const [effortTypeOverride, setEffortTypeOverride] =
    useState<EffortType | null>(editingSetup?.effortTypeOverride ?? null);

  const [fieldValues, setFieldValues] = useState<
    Record<SetupOptionalFieldKey, string | null>
  >({
    cam_setting: editingSetup?.camSetting ?? null,
    seat_height: editingSetup?.seatHeight ?? null,
    grip_type: editingSetup?.gripType ?? null,
    grip_height: editingSetup?.gripHeight ?? null,
    grip_width: editingSetup?.gripWidth ?? null,
    cable_specs: editingSetup?.cableSpecs ?? null,
  });

  const [fieldOverrides, setFieldOverrides] = useState<FieldOverridesMap>(
    editingSetup?.fieldOverrides ?? {}
  );
  const [showHiddenFields, setShowHiddenFields] = useState(false);
  const [overridesOpen, setOverridesOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedMachine = useMemo(
    () => machines.find((m) => m.id === machineId) ?? null,
    [machines, machineId]
  );

  // Vererbte Sichtbarkeit für Setup-Override-Anzeige (Global + ggf. Maschine)
  const inheritedForSetup = useMemo(() => {
    const map: Record<string, boolean> = {};
    for (const meta of SETUP_OVERRIDABLE_FIELDS) {
      map[meta.key] = resolveFieldVisibility(
        meta.key,
        globalFieldConfig,
        selectedMachine?.fieldOverrides
      ).visible;
    }
    return map;
  }, [globalFieldConfig, selectedMachine]);

  const visibleSetupFields = SETUP_OPTIONAL_FIELDS.filter((meta) => {
    if (showHiddenFields) return true;
    return resolveFieldVisibility(
      meta.key,
      globalFieldConfig,
      selectedMachine?.fieldOverrides,
      fieldOverrides
    ).visible;
  });

  const hiddenSetupFieldCount =
    SETUP_OPTIONAL_FIELDS.length -
    SETUP_OPTIONAL_FIELDS.filter(
      (meta) =>
        resolveFieldVisibility(
          meta.key,
          globalFieldConfig,
          selectedMachine?.fieldOverrides,
          fieldOverrides
        ).visible
    ).length;

  const activeOverrideCount = Object.keys(fieldOverrides).length;

  const handleSubmit = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave(
        {
          exerciseId: exercise.id,
          machineId,
          setupLabel: setupLabel.trim() || null,
          executionType,
          unilateralLimb: executionType === 'unilateral' ? unilateralLimb : null,
          customLeftLabel:
            executionType === 'unilateral' && unilateralLimb === 'custom'
              ? customLeftLabel.trim() || null
              : null,
          customRightLabel:
            executionType === 'unilateral' && unilateralLimb === 'custom'
              ? customRightLabel.trim() || null
              : null,
          effortTypeOverride,
          fieldOverrides,
          camSetting: fieldValues.cam_setting,
          seatHeight: fieldValues.seat_height,
          gripType: fieldValues.grip_type,
          gripHeight: fieldValues.grip_height,
          gripWidth: fieldValues.grip_width,
          cableSpecs: fieldValues.cable_specs,
        },
        editingSetup?.id
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Setup konnte nicht gespeichert werden.'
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
          <p className="truncate text-[11px] font-medium text-ink-muted">
            {exercise.resolvedDisplayName}
          </p>
          <h1 className="truncate font-display text-xl font-bold text-headline">
            {isNewVersion
              ? `Setup ändern → v${(editingSetup?.version ?? 1) + 1}`
              : 'Neues Setup anlegen (v1)'}
          </h1>
        </div>
      </header>

      {/* Versionierungs-Hinweis (SPEC 3.3) */}
      {isNewVersion && editingSetup && (
        <AppCard className="mb-3 border-[var(--color-accent-border)]">
          <div className="flex items-start gap-2.5">
            <GitBranch
              className="mt-0.5 h-4 w-4 shrink-0 text-accent"
              aria-hidden="true"
            />
            <p className="text-xs leading-relaxed text-ink-secondary">
              Speichern legt{' '}
              <strong className="font-mono text-ink">
                Version v{editingSetup.version + 1}
              </strong>{' '}
              als aktiv an.{' '}
              <strong className="font-mono text-ink">
                Version v{editingSetup.version}
              </strong>{' '}
              bleibt archiviert erhalten, damit frühere Workouts ihr damaliges
              Setup behalten.
            </p>
          </div>
        </AppCard>
      )}

      {error && (
        <AppCard className="mb-3 border-[var(--color-score-1)]">
          <p className="text-xs font-semibold text-[var(--color-score-1)]">
            {error}
          </p>
        </AppCard>
      )}

      <div className="flex flex-1 flex-col gap-3">
        {/* Grunddaten & Maschine */}
        <AppCard className="space-y-3">
          <div>
            <label
              htmlFor="setup-label"
              className="mb-1.5 block text-xs font-semibold text-ink-secondary"
            >
              Setup-Bezeichnung (optional)
            </label>
            <input
              id="setup-label"
              type="text"
              value={setupLabel}
              onChange={(e) => setSetupLabel(e.target.value)}
              placeholder="z. B. Drax Vertical Presse Neutral · Studio Nord"
              className="min-h-[var(--spacing-touch)] w-full rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-3 text-sm text-ink placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="setup-machine"
              className="mb-1.5 block text-xs font-semibold text-ink-secondary"
            >
              Verknüpfte Maschine (optional)
            </label>
            <select
              id="setup-machine"
              value={machineId ?? ''}
              onChange={(e) =>
                setMachineId(e.target.value ? Number(e.target.value) : null)
              }
              className="min-h-[var(--spacing-touch)] w-full rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-3 text-sm text-ink focus:border-[var(--color-accent-border)] focus:outline-none"
            >
              <option value="">Keine Maschine zugeordnet</option>
              {machines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                  {m.manufacturer ? ` (${m.manufacturer})` : ''}
                </option>
              ))}
            </select>
            {selectedMachine && (
              <p className="mt-1.5 text-[11px] text-ink-muted">
                {labelLoadType(selectedMachine.loadType)}
                {selectedMachine.loadType === 'plate_loaded'
                  ? ` · Eingabe: ${labelPlateEntryMode(selectedMachine.plateEntryMode)}`
                  : ''}
                {Object.keys(selectedMachine.fieldOverrides).length > 0
                  ? ` · ${Object.keys(selectedMachine.fieldOverrides).length} Feld-Overrides geerbt`
                  : ''}
              </p>
            )}
          </div>
        </AppCard>

        {/* Ausführung (Bilateral / Unilateral, SPEC 3.4) & Metrik (RIR/RPE, SPEC 3.1) */}
        <AppCard className="space-y-3">
          <div>
            <p className="mb-1.5 text-xs font-semibold text-ink-secondary">
              Ausführung (SPEC 3.4)
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setExecutionType('bilateral')}
                className={`min-h-[var(--spacing-touch)] rounded-[var(--radius-sm)] border px-3 text-xs font-semibold ${
                  executionType === 'bilateral'
                    ? 'border-[var(--color-accent-border)] bg-accent-soft text-accent'
                    : 'border-hairline bg-surface-elevated text-ink-secondary'
                }`}
              >
                Bilateral (beidseitig)
              </button>
              <button
                type="button"
                onClick={() => setExecutionType('unilateral')}
                className={`min-h-[var(--spacing-touch)] rounded-[var(--radius-sm)] border px-3 text-xs font-semibold ${
                  executionType === 'unilateral'
                    ? 'border-[var(--color-accent-border)] bg-accent-soft text-accent'
                    : 'border-hairline bg-surface-elevated text-ink-secondary'
                }`}
              >
                Unilateral (einseitig)
              </button>
            </div>

            {executionType === 'unilateral' && (
              <div className="mt-2.5 space-y-2 rounded-[var(--radius-control)] border border-hairline bg-oled p-2.5">
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['arm', 'Arm (L/R)'],
                      ['leg', 'Bein (L/R)'],
                      ['custom', 'Eigene'],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setUnilateralLimb(val)}
                      className={`min-h-[var(--spacing-touch)] rounded-[var(--radius-sm)] border px-2 text-xs font-semibold ${
                        unilateralLimb === val
                          ? 'border-[var(--color-accent-border)] bg-accent-soft text-accent'
                          : 'border-hairline bg-surface-elevated text-ink-secondary'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                {unilateralLimb === 'custom' && (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={customLeftLabel}
                      onChange={(e) => setCustomLeftLabel(e.target.value)}
                      placeholder="Label Links"
                      className="min-h-[var(--spacing-touch)] rounded-[var(--radius-sm)] border border-hairline bg-surface-elevated px-2.5 text-xs text-ink placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={customRightLabel}
                      onChange={(e) => setCustomRightLabel(e.target.value)}
                      placeholder="Label Rechts"
                      className="min-h-[var(--spacing-touch)] rounded-[var(--radius-sm)] border border-hairline bg-surface-elevated px-2.5 text-xs text-ink placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          <div>
            <p className="mb-1.5 text-xs font-semibold text-ink-secondary">
              Intensitäts-Metrik (RIR / RPE)
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => setEffortTypeOverride(null)}
                className={`min-h-[var(--spacing-touch)] rounded-[var(--radius-sm)] border px-2 text-xs font-semibold ${
                  effortTypeOverride === null
                    ? 'border-[var(--color-accent-border)] bg-accent-soft text-accent'
                    : 'border-hairline bg-surface-elevated text-ink-secondary'
                }`}
              >
                Global ({globalEffortType})
              </button>
              <button
                type="button"
                onClick={() => setEffortTypeOverride('RIR')}
                className={`min-h-[var(--spacing-touch)] rounded-[var(--radius-sm)] border px-2 text-xs font-semibold ${
                  effortTypeOverride === 'RIR'
                    ? 'border-[var(--color-accent-border)] bg-accent text-ink-on-accent'
                    : 'border-hairline bg-surface-elevated text-ink-secondary'
                }`}
              >
                RIR
              </button>
              <button
                type="button"
                onClick={() => setEffortTypeOverride('RPE')}
                className={`min-h-[var(--spacing-touch)] rounded-[var(--radius-sm)] border px-2 text-xs font-semibold ${
                  effortTypeOverride === 'RPE'
                    ? 'border-[var(--color-accent-border)] bg-accent text-ink-on-accent'
                    : 'border-hairline bg-surface-elevated text-ink-secondary'
                }`}
              >
                RPE
              </button>
            </div>
          </div>
        </AppCard>

        {/* Optionale Setup-Felder mit explizitem NULL-Zustand (SPEC 3.2) */}
        <AppCard className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-ink">
                Geräte- &amp; Setup-Einstellungen
              </h2>
              <p className="text-[11px] text-ink-muted">
                Jedes Feld kann ausdrücklich „Nicht vorhanden“ sein (SPEC 3.2).
              </p>
            </div>
          </div>

          {visibleSetupFields.length === 0 ? (
            <p className="rounded-[var(--radius-sm)] bg-oled px-3 py-2.5 text-xs text-ink-muted">
              Alle Setup-Felder sind aktuell ausgeblendet.
            </p>
          ) : (
            <div className="space-y-3">
              {visibleSetupFields.map((meta) => {
                const vis = resolveFieldVisibility(
                  meta.key,
                  globalFieldConfig,
                  selectedMachine?.fieldOverrides,
                  fieldOverrides
                );
                const sourceNote = !vis.visible
                  ? 'Ausgeblendet'
                  : vis.source === 'setup'
                    ? 'Override: Setup'
                    : vis.source === 'maschine'
                      ? 'Override: Maschine'
                      : 'Global aktiv';

                return (
                  <OptionalFieldInput
                    key={meta.key}
                    id={`setup-field-${meta.key}`}
                    label={meta.label}
                    placeholder={meta.placeholder}
                    value={fieldValues[meta.key]}
                    onChange={(next) =>
                      setFieldValues((prev) => ({ ...prev, [meta.key]: next }))
                    }
                    sourceNote={sourceNote}
                  />
                );
              })}
            </div>
          )}

          {hiddenSetupFieldCount > 0 && (
            <button
              type="button"
              onClick={() => setShowHiddenFields((prev) => !prev)}
              className="flex min-h-[var(--spacing-touch)] w-full items-center justify-center rounded-[var(--radius-sm)] border border-hairline bg-surface-elevated px-3 text-xs font-semibold text-ink-secondary hover:text-ink"
            >
              {showHiddenFields
                ? 'Ausgeblendete Felder wieder verbergen'
                : `${hiddenSetupFieldCount} ausgeblendete Felder trotzdem anzeigen`}
            </button>
          )}
        </AppCard>

        {/* Feld-Sichtbarkeit pro Setup überschreiben */}
        <AppCard>
          <button
            type="button"
            onClick={() => setOverridesOpen((prev) => !prev)}
            className="flex min-h-[var(--spacing-touch)] w-full items-center justify-between gap-2 text-left"
          >
            <div>
              <span className="block text-sm font-semibold text-ink">
                Feld-Sichtbarkeit pro Setup überschreiben
              </span>
              <span className="block text-[11px] text-ink-muted">
                {activeOverrideCount > 0
                  ? `${activeOverrideCount} Felder für dieses Setup überschrieben`
                  : selectedMachine
                    ? `Erbt von Maschine „${selectedMachine.name}“ / Global`
                    : 'Erbt globale Einstellungen'}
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
                fields={SETUP_OVERRIDABLE_FIELDS}
                inheritedMap={inheritedForSetup}
                inheritedSourceLabel={selectedMachine ? 'Maschine/Global' : 'Global'}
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
            : isNewVersion
              ? `Als v${(editingSetup?.version ?? 1) + 1} speichern`
              : 'Setup v1 speichern'}
        </button>
      </div>
    </div>
  );
}
