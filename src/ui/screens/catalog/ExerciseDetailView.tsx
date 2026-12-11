import { useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  GitBranch,
  Pencil,
  Plus,
} from 'lucide-react';
import { AppCard } from '../../components/AppCard';
import { MuscleGroupIllustration } from '../../components/MuscleAnatomyVisual';
import { OptionalFieldDisplay } from '../../components/OptionalFieldInput';
import { formatIsoDateDe } from '../../format/deFormat';
import {
  EXERCISE_LOAD_OPTIONS,
  SETUP_OPTIONAL_FIELDS,
  formatUnilateralLabel,
  getSetupFieldValue,
  labelBenchAngle,
  labelBodyPosition,
  labelCableHeight,
  labelEquipment,
  labelLoadType,
  labelPlateEntryMode,
  resolveEffectiveEffortType,
  resolveFieldVisibility,
  type EffortType,
  type ExerciseRecord,
  type ExerciseSetupRecord,
  type GlobalFieldConfig,
  type MachineRecord,
  type SetupVersionGroup,
} from '../../../data/catalog/types';

interface ExerciseDetailViewProps {
  exercise: ExerciseRecord;
  setupGroups: SetupVersionGroup[];
  machines: MachineRecord[];
  globalEffortType: EffortType;
  globalFieldConfig: GlobalFieldConfig;
  onBack: () => void;
  onEditExercise: () => void;
  onToggleArchive: () => void;
  onCreateSetup: () => void;
  onEditSetupAsNewVersion: (activeSetup: ExerciseSetupRecord) => void;
}

function formatCreatedAtDe(raw: string): string {
  if (!raw) return '–';
  const datePart = raw.slice(0, 10);
  const timePart = raw.length >= 16 ? raw.slice(11, 16) : '';
  const deDate = formatIsoDateDe(datePart);
  return timePart ? `${deDate} · ${timePart}` : deDate;
}

/**
 * Detailansicht einer Übung (nach Tap 3 im Katalog):
 * - Alle Merkmale & Gewichtslogik
 * - Aktive Übungs-Setups mit explizitem "Nicht vorhanden"-Zustand (SPEC 3.2)
 * - Aufklappbarer Versionsverlauf je Setup (SPEC 3.3: v1, v2, ...)
 */
export function ExerciseDetailView({
  exercise,
  setupGroups,
  machines,
  globalEffortType,
  globalFieldConfig,
  onBack,
  onEditExercise,
  onToggleArchive,
  onCreateSetup,
  onEditSetupAsNewVersion,
}: ExerciseDetailViewProps) {
  const [expandedHistoryRootIds, setExpandedHistoryRootIds] = useState<
    Record<number, boolean>
  >({});

  const toggleHistory = (rootId: number) => {
    setExpandedHistoryRootIds((prev) => ({
      ...prev,
      [rootId]: !prev[rootId],
    }));
  };

  const loadMeta = EXERCISE_LOAD_OPTIONS.find(
    (o) => o.value === exercise.loadType
  );

  const featureParts = [
    exercise.muscleGroupName,
    labelEquipment(exercise.equipment),
    labelLoadType(exercise.loadType),
    labelBenchAngle(exercise.benchAngle),
    labelBodyPosition(exercise.bodyPosition),
    labelCableHeight(exercise.cableHeight)
      ? `Kabel ${labelCableHeight(exercise.cableHeight)}`
      : null,
    exercise.variantNote,
  ].filter(Boolean);

  return (
    <div className="flex min-h-full flex-col bg-transparent px-[var(--spacing-screen-x)] pt-4 pb-6">
      <header className="mb-4 flex items-start gap-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Zurück zur Varianten-Auswahl"
          className="flex min-h-[var(--spacing-touch)] min-w-[var(--spacing-touch)] shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-hairline bg-surface text-ink hover:bg-surface-elevated focus-visible:outline-2 focus-visible:outline-accent"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium text-ink-muted">
            {exercise.muscleGroupName} · {exercise.movement}
            {exercise.isArchived ? ' · Archiviert' : ''}
          </p>
          <h1 className="mt-0.5 font-display text-xl font-bold leading-snug text-headline">
            {exercise.resolvedDisplayName}
          </h1>
        </div>
      </header>

      <div className="flex flex-1 flex-col gap-3">
        {/* Übungsmerkmale & Aktionen */}
        <AppCard>
          <div className="flex items-start gap-3">
            <MuscleGroupIllustration
              muscleName={exercise.muscleGroupName}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-ink">
                {featureParts.join(' · ')}
              </p>
              {exercise.displayName && (
                <p className="mt-1 text-[11px] text-ink-muted">
                  Automatischer Name: {exercise.autoDisplayName}
                </p>
              )}
              {loadMeta && (
                <p className="mt-1.5 text-[11px] text-ink-secondary">
                  Gewichtslogik: {loadMeta.weightLogicHint}
                </p>
              )}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[var(--color-divider)] pt-3">
            <button
              type="button"
              onClick={onEditExercise}
              className="flex min-h-[var(--spacing-touch)] items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-hairline bg-surface-elevated px-3 text-xs font-semibold text-ink hover:bg-surface-pressed"
            >
              <Pencil className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span>Übung bearbeiten</span>
            </button>
            <button
              type="button"
              onClick={onToggleArchive}
              className="flex min-h-[var(--spacing-touch)] items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-hairline bg-surface-elevated px-3 text-xs font-semibold text-ink-secondary hover:text-ink"
            >
              {exercise.isArchived ? (
                <>
                  <ArchiveRestore className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Wiederherstellen</span>
                </>
              ) : (
                <>
                  <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Archivieren</span>
                </>
              )}
            </button>
          </div>
        </AppCard>

        {/* Geräte-Parameter & Übungs-Setups (versioniert) */}
        <div className="flex items-baseline justify-between px-0.5 pt-1">
          <div>
            <h2 className="font-display text-base font-bold text-ink">
              Geräte-Parameter &amp; Setups
            </h2>
            <p className="text-[11px] text-ink-muted">
              Sitzhöhe · Cam · Griffart · Griffhöhe · Griffbreite · Kabelzug
            </p>
          </div>
          <span className="font-mono text-xs text-ink-muted tabular-nums">
            {setupGroups.length}{' '}
            {setupGroups.length === 1 ? 'Setup' : 'Setups'}
          </span>
        </div>

        {setupGroups.length === 0 ? (
          <AppCard className="space-y-3">
            <div>
              <p className="text-sm font-semibold text-ink">
                Noch keine Parameter für diese Übung gespeichert
              </p>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                Lege hier Sitzhöhe, Cam-Setting, Griffart, Griffhöhe,
                Griffbreite, Kabelzug, Maschine und RIR/RPE als Setup (v1) fest.
                Jede spätere Änderung erzeugt automatisch v2, v3 …
              </p>
            </div>
            <button
              type="button"
              onClick={onCreateSetup}
              className="flex min-h-[var(--spacing-touch)] w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-[var(--color-accent-border)] bg-accent-soft px-3 text-xs font-bold text-accent hover:bg-accent hover:text-ink-on-accent"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Sitzhöhe &amp; Parameter festlegen (Setup v1)</span>
            </button>
          </AppCard>
        ) : (
          setupGroups.map((group) => {
            const active = group.active;
            const machine =
              machines.find((m) => m.id === active.machineId) ?? null;
            const effort = resolveEffectiveEffortType(
              globalEffortType,
              active.effortTypeOverride
            );
            const visibleFields = SETUP_OPTIONAL_FIELDS.filter(
              (meta) =>
                resolveFieldVisibility(
                  meta.key,
                  globalFieldConfig,
                  machine?.fieldOverrides,
                  active.fieldOverrides
                ).visible
            );
            const historyOpen = Boolean(expandedHistoryRootIds[group.rootId]);
            const archivedVersions = group.versions.filter(
              (v) => v.id !== active.id
            );

            return (
              <AppCard key={group.rootId} className="space-y-3">
                {/* Setup-Kopf */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-bold text-ink">
                      {active.setupLabel ?? 'Standard-Setup'}
                    </h3>
                    <p className="mt-0.5 text-xs text-ink-secondary">
                      {formatUnilateralLabel(active)} · Metrik:{' '}
                      <span className="font-mono font-semibold text-ink">
                        {effort.value}
                      </span>{' '}
                      ({effort.isOverridden ? 'Setup' : 'Global'})
                    </p>
                    {machine && (
                      <p className="mt-0.5 text-xs text-accent-secondary">
                        Maschine: {machine.name}
                        {machine.loadType === 'plate_loaded'
                          ? ` · Plate Loaded (${labelPlateEntryMode(
                              machine.plateEntryMode
                            )})`
                          : machine.loadType
                            ? ` · ${labelLoadType(machine.loadType)}`
                            : ''}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="block font-mono text-sm font-bold text-headline tabular-nums">
                      v{active.version} · Aktiv
                    </span>
                    <span className="block font-mono text-[10px] text-ink-muted tabular-nums">
                      {formatCreatedAtDe(active.createdAt)}
                    </span>
                  </div>
                </div>

                {/* Sichtbare Setup-Felder mit explizitem NULL-Zustand (direkt antippbar zum Ändern) */}
                <button
                  type="button"
                  onClick={() => onEditSetupAsNewVersion(active)}
                  className="block w-full divide-y divide-[var(--color-divider)] rounded-[var(--radius-control)] border border-hairline bg-oled px-3 py-1 text-left transition-colors hover:border-[var(--color-accent-border)] focus-visible:outline-2 focus-visible:outline-accent"
                >
                  {visibleFields.length === 0 ? (
                    <p className="py-2 text-xs text-ink-muted">
                      Alle Setup-Felder sind aktuell ausgeblendet — tippen zum
                      Anpassen.
                    </p>
                  ) : (
                    visibleFields.map((meta) => (
                      <OptionalFieldDisplay
                        key={meta.key}
                        label={meta.label}
                        value={getSetupFieldValue(active, meta.key)}
                      />
                    ))
                  )}
                </button>

                {/* Aktionen: Neue Version anlegen + Versionsverlauf */}
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => onEditSetupAsNewVersion(active)}
                    className="flex min-h-[var(--spacing-touch)] w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-[var(--color-accent-border)] bg-accent-soft px-3 text-xs font-bold text-accent hover:bg-accent hover:text-ink-on-accent"
                  >
                    <GitBranch className="h-4 w-4" aria-hidden="true" />
                    <span>
                      Parameter ändern (legt Version v{active.version + 1} an)
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleHistory(group.rootId)}
                    className="flex min-h-[var(--spacing-touch)] w-full items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-hairline bg-surface-elevated px-3 text-xs font-semibold text-ink-secondary hover:text-ink"
                  >
                    <span>
                      Versionsverlauf ({group.versions.length}{' '}
                      {group.versions.length === 1 ? 'Version' : 'Versionen'})
                    </span>
                    {historyOpen ? (
                      <ChevronUp className="h-4 w-4 text-accent" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-ink-muted" />
                    )}
                  </button>

                  {historyOpen && (
                    <div className="space-y-2 rounded-[var(--radius-control)] border border-hairline bg-oled p-2.5">
                      {archivedVersions.length === 0 ? (
                        <p className="text-xs text-ink-muted">
                          Bisher nur v1 aktiv. Sobald du das Setup änderst,
                          bleibt v1 hier archiviert sichtbar.
                        </p>
                      ) : (
                        group.versions.map((ver) => (
                          <div
                            key={ver.id}
                            className={`rounded-[var(--radius-sm)] border p-2.5 ${
                              ver.isActive
                                ? 'border-[var(--color-accent-border)] bg-surface'
                                : 'border-hairline bg-surface/60'
                            }`}
                          >
                            <div className="flex items-baseline justify-between gap-2">
                              <span
                                className={`font-mono text-xs font-bold tabular-nums ${
                                  ver.isActive
                                    ? 'text-headline'
                                    : 'text-ink-secondary'
                                }`}
                              >
                                v{ver.version} ·{' '}
                                {ver.isActive ? 'Aktiv' : 'Archiviert'}
                              </span>
                              <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                                {formatCreatedAtDe(ver.createdAt)}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] text-ink-secondary">
                              {ver.setupLabel ?? 'Standard-Setup'} ·{' '}
                              {formatUnilateralLabel(ver)} ·{' '}
                              {ver.effortTypeOverride
                                ? `${ver.effortTypeOverride} (Setup)`
                                : `${globalEffortType} (Global)`}
                            </p>
                            <div className="mt-1.5 divide-y divide-[var(--color-divider)] border-t border-[var(--color-divider)] pt-1">
                              {SETUP_OPTIONAL_FIELDS.map((meta) => (
                                <OptionalFieldDisplay
                                  key={meta.key}
                                  label={meta.label}
                                  value={getSetupFieldValue(ver, meta.key)}
                                />
                              ))}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </AppCard>
            );
          })
        )}
      </div>

      {/* Einhändiger Haupt-Button im unteren Bildschirmdrittel */}
      <div className="mt-4">
        <button
          type="button"
          onClick={onCreateSetup}
          className="flex min-h-[var(--spacing-touch-lg)] w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-accent px-4 font-display text-base font-bold text-ink-on-accent shadow-[var(--shadow-accent-cta)] transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-ink"
        >
          <Plus className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
          <span>Neues Setup anlegen</span>
        </button>
      </div>
    </div>
  );
}
