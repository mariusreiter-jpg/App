import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Database,
  Gauge,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { AppCard } from '../components/AppCard';
import {
  DraggableCardBoard,
  type DraggableBoardItem,
} from '../components/DraggableCardBoard';
import { TABLE_GROUPS } from '../../data/db/schema';
import type { DatabaseDiagnostics } from '../../data/db/sqliteDatabase';
import {
  CONFIGURABLE_FIELDS,
  type CatalogSettings,
  type ConfigurableFieldKey,
  type EffortType,
  type GlobalFieldConfig,
} from '../../data/catalog/types';
import { formatDecimalDe, formatIsoDateDe } from '../format/deFormat';
import { ExportSettingsSection } from './settings/ExportSettingsSection';
import { CardioTypesSettingsSection } from './settings/CardioTypesSettingsSection';
import { BackupSettingsSection } from './settings/BackupSettingsSection';
import { PWAInstallButton } from '../components/PWAInstallButton';

interface EinstellungenScreenProps {
  settings: CatalogSettings;
  onChangeEffortType: (next: EffortType) => Promise<void>;
  onToggleGlobalField: (key: ConfigurableFieldKey, enabled: boolean) => Promise<void>;
  onUpdateGlobalFieldConfig: (nextConfig: GlobalFieldConfig) => Promise<void>;
  diagnostics: DatabaseDiagnostics | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onAppRestart: () => void;
}

type InspectSection = 'muscles' | 'chest' | 'program' | 'settings' | null;

/**
 * Einstellungen-Screen:
 * - Schritt 3 (SPEC 3.1): Globale Standard-Metrik (RIR/RPE) & globale Feld-Sichtbarkeit
 * - Schritt 2 (freigegeben, erhalten): Datenbank-Debug mit Live-Abfrage aller 15 SQLite-Tabellen
 */
export function EinstellungenScreen({
  settings,
  onChangeEffortType,
  onToggleGlobalField,
  onUpdateGlobalFieldConfig,
  diagnostics,
  loading,
  error,
  onRefresh,
  onAppRestart,
}: EinstellungenScreenProps) {
  const [debugOpen, setDebugOpen] = useState(false);
  const [openSection, setOpenSection] = useState<InspectSection>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);

  const toggleSection = (section: Exclude<InspectSection, null>) => {
    setOpenSection((prev) => (prev === section ? null : section));
  };

  const handleEffortClick = async (next: EffortType) => {
    if (next === settings.defaultEffortType) return;
    setSavingKey('effort');
    try {
      await onChangeEffortType(next);
    } finally {
      setSavingKey(null);
    }
  };

  const handleFieldToggle = async (key: ConfigurableFieldKey) => {
    setSavingKey(key);
    try {
      await onToggleGlobalField(key, !settings.fieldConfig[key]);
    } finally {
      setSavingKey(null);
    }
  };

  const isSimplePreset =
    !settings.fieldConfig.effort_input &&
    !settings.fieldConfig.set_type &&
    !settings.fieldConfig.tempo &&
    !settings.fieldConfig.intensity_technique;

  const isAdvancedPreset =
    settings.fieldConfig.effort_input && settings.fieldConfig.set_type;

  const handleApplyTrainingPreset = async (mode: 'simple' | 'advanced') => {
    setSavingKey(`preset-${mode}`);
    try {
      const nextConfig: GlobalFieldConfig =
        mode === 'simple'
          ? {
              ...settings.fieldConfig,
              effort_input: false,
              set_type: false,
              tempo: false,
              intensity_technique: false,
            }
          : {
              ...settings.fieldConfig,
              effort_input: true,
              set_type: true,
            };
      await onUpdateGlobalFieldConfig(nextConfig);
    } finally {
      setSavingKey(null);
    }
  };

  const activeFieldsCount = CONFIGURABLE_FIELDS.filter(
    (f) => settings.fieldConfig[f.key]
  ).length;

  return (
    <div className="flex min-h-full flex-col bg-transparent px-[var(--spacing-screen-x)] pt-4 pb-6">
      <header className="mb-4">
        <p className="text-xs font-medium text-ink-muted">
          Backup, Export, Cardio &amp; Felder
        </p>
        <h1 className="mt-0.5 font-display text-[28px] font-semibold leading-tight tracking-tight text-white">
          Einstellungen
        </h1>
      </header>

      <div className="flex flex-1 flex-col gap-3">
        {error && (
          <AppCard className="border-[var(--color-score-1)]">
            <p className="text-sm font-semibold text-[var(--color-score-1)]">
              Datenbank konnte nicht geladen werden
            </p>
            <p className="mt-1 text-xs text-ink-secondary">{error}</p>
          </AppCard>
        )}

        {/* ===== Offline-PWA Installation (blendet sich im Standalone-Modus automatisch aus) ===== */}
        <PWAInstallButton variant="card" />

        <DraggableCardBoard
          storageKey="train_thrive_einstellungen"
          gapClass="gap-3"
          defaultLandscapeColumns={{
            left: ['backup', 'export', 'effort_metric', 'db_debug'],
            right: ['cardio_types', 'training_mode', 'visible_fields'],
          }}
          items={
            [
              {
                id: 'backup',
                label: 'Backup (SQLite lokal)',
                render: (dragHandle) => (
                  <BackupSettingsSection
                    dragHandle={dragHandle}
                    diagnostics={diagnostics}
                    onAppRestart={onAppRestart}
                  />
                ),
              },
              {
                id: 'cardio_types',
                label: 'Health Connect · Cardio-Typen',
                render: (dragHandle) => (
                  <CardioTypesSettingsSection
                    dragHandle={dragHandle}
                    onDataChanged={onRefresh}
                  />
                ),
              },
              {
                id: 'export',
                label: 'Export & Teilen (Excel & CSV)',
                render: (dragHandle) => (
                  <ExportSettingsSection
                    dragHandle={dragHandle}
                    onDataChanged={onRefresh}
                  />
                ),
              },
              {
                id: 'training_mode',
                label: 'Trainings-Modus',
                render: (dragHandle) => (
        <AppCard>
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              {dragHandle}
              <SlidersHorizontal
                className="h-4 w-4 shrink-0 text-accent"
                strokeWidth={1.9}
                aria-hidden="true"
              />
              <h2 className="truncate font-display text-base font-bold text-ink">
                Trainings-Modus
              </h2>
            </div>
            <span className="shrink-0 font-mono text-[11px] font-semibold text-accent-secondary">
              {isSimplePreset
                ? 'Einfach'
                : isAdvancedPreset
                  ? 'Fortgeschritten'
                  : 'Individuell'}
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
            Schnellwechsel zwischen aufgeräumtem Logging (nur Gewicht, Wdh. &amp;
            Satz 1, 2, 3) und Profi-Ansicht. Darunter lässt sich jedes Feld auch
            einzeln an- oder abwählen.
          </p>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={savingKey === 'preset-simple'}
              onClick={() => void handleApplyTrainingPreset('simple')}
              className={`min-h-[var(--spacing-touch-lg)] rounded-[var(--radius-control)] border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                isSimplePreset
                  ? 'border-[var(--color-accent-border)] bg-accent text-ink-on-accent shadow-[var(--shadow-accent-ring)]'
                  : 'border-hairline bg-surface-elevated text-ink-secondary hover:text-ink'
              }`}
            >
              <span className="block font-display text-sm font-bold">
                Einfach
              </span>
              <span
                className={`mt-0.5 block text-[11px] leading-snug ${
                  isSimplePreset ? 'text-ink-on-accent/85' : 'text-ink-muted'
                }`}
              >
                Ohne RIR/RPE &amp; Satztypen
              </span>
            </button>

            <button
              type="button"
              disabled={savingKey === 'preset-advanced'}
              onClick={() => void handleApplyTrainingPreset('advanced')}
              className={`min-h-[var(--spacing-touch-lg)] rounded-[var(--radius-control)] border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                isAdvancedPreset
                  ? 'border-[var(--color-accent-border)] bg-accent text-ink-on-accent shadow-[var(--shadow-accent-ring)]'
                  : 'border-hairline bg-surface-elevated text-ink-secondary hover:text-ink'
              }`}
            >
              <span className="block font-display text-sm font-bold">
                Fortgeschritten
              </span>
              <span
                className={`mt-0.5 block text-[11px] leading-snug ${
                  isAdvancedPreset ? 'text-ink-on-accent/85' : 'text-ink-muted'
                }`}
              >
                Mit RIR/RPE &amp; Satztypen
              </span>
            </button>
          </div>
        </AppCard>
                ),
              },
              {
                id: 'effort_metric',
                label: 'Standard-Metrik (RIR / RPE)',
                render: (dragHandle) => (
        <AppCard className={!settings.fieldConfig.effort_input ? 'opacity-65' : ''}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              {dragHandle}
              <Gauge
                className="h-4 w-4 shrink-0 text-accent"
                strokeWidth={1.9}
                aria-hidden="true"
              />
              <h2 className="truncate font-display text-base font-bold text-ink">
                Standard-Metrik (RIR / RPE)
              </h2>
            </div>
            {!settings.fieldConfig.effort_input && (
              <span className="shrink-0 font-mono text-[11px] text-ink-muted">
                Ausgeblendet
              </span>
            )}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
            {settings.fieldConfig.effort_input
              ? 'Gilt global für neue Setups und Sätze. Kann pro Übungs-Setup überschrieben werden – historische Sätze bleiben unverändert.'
              : 'Aktuell im Training ausgeblendet. Aktiviere unten „RIR / RPE anzeigen“ oder den Modus „Fortgeschritten“, um die Skala wieder einzublenden.'}
          </p>

          <div className="mt-3 grid grid-cols-2 gap-2">
            {(['RIR', 'RPE'] as const).map((metric) => {
              const active = settings.defaultEffortType === metric;
              return (
                <button
                  key={metric}
                  type="button"
                  disabled={savingKey === 'effort'}
                  onClick={() => void handleEffortClick(metric)}
                  className={`min-h-[var(--spacing-touch-lg)] rounded-[var(--radius-control)] border px-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                    active
                      ? 'border-[var(--color-accent-border)] bg-accent text-ink-on-accent shadow-[var(--shadow-accent-ring)]'
                      : 'border-hairline bg-surface-elevated text-ink-secondary hover:text-ink'
                  }`}
                >
                  <span className="block font-mono text-base font-bold">
                    {metric}
                  </span>
                  <span
                    className={`block text-[11px] ${
                      active ? 'text-ink-on-accent/80' : 'text-ink-muted'
                    }`}
                  >
                    {metric === 'RIR'
                      ? 'Reps in Reserve'
                      : 'Rate of Perceived Exertion'}
                  </span>
                </button>
              );
            })}
          </div>
        </AppCard>
                ),
              },
              {
                id: 'visible_fields',
                label: 'Sichtbare Felder (Global)',
                render: (dragHandle) => (
        <AppCard>
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              {dragHandle}
              <SlidersHorizontal
                className="h-4 w-4 shrink-0 text-accent"
                strokeWidth={1.9}
                aria-hidden="true"
              />
              <h2 className="truncate font-display text-base font-bold text-ink">
                Sichtbare Felder (Global)
              </h2>
            </div>
            <span className="shrink-0 font-mono text-xs text-ink-muted tabular-nums">
              {activeFieldsCount}/{CONFIGURABLE_FIELDS.length} aktiv
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
            Globale Standard-Schalter für Maschinen, Setups und Satz-Logging.
            Pro Maschine und pro Setup einzeln überschreibbar.
          </p>

          <ul className="mt-3 divide-y divide-[var(--color-divider)] rounded-[var(--radius-control)] border border-hairline bg-surface-elevated">
            {CONFIGURABLE_FIELDS.map((field) => {
              const enabled = Boolean(settings.fieldConfig[field.key]);
              const isBusy = savingKey === field.key;
              return (
                <li key={field.key}>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    disabled={isBusy}
                    onClick={() => void handleFieldToggle(field.key)}
                    className="flex min-h-[var(--spacing-touch)] w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors hover:bg-surface-pressed focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <div className="min-w-0">
                      <span className="block text-sm font-semibold text-ink">
                        {field.label}
                      </span>
                      <span className="block truncate text-[11px] text-ink-muted">
                        {field.hint}
                      </span>
                    </div>
                    <span
                      className={`flex h-7 w-12 shrink-0 items-center rounded-full border p-0.5 transition-colors ${
                        enabled
                          ? 'justify-end border-[var(--color-accent-border)] bg-accent'
                          : 'justify-start border-hairline bg-oled'
                      }`}
                    >
                      <span
                        className={`h-5 w-5 rounded-full ${
                          enabled ? 'bg-ink-on-accent' : 'bg-ink-muted'
                        }`}
                      />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </AppCard>
                ),
              },
              {
                id: 'db_debug',
                label: 'Datenbank-Debug (SQLite lokal)',
                render: (dragHandle) => (
        <AppCard>
          <div className="flex items-center gap-1.5">
            {dragHandle}
            <button
              type="button"
              onClick={() => setDebugOpen((prev) => !prev)}
              className="flex min-h-[var(--spacing-touch)] min-w-0 flex-1 items-center justify-between gap-2 text-left focus-visible:outline-2 focus-visible:outline-accent"
            >
              <div className="flex min-w-0 items-center gap-2">
                <Database
                  className="h-4 w-4 shrink-0 text-accent-secondary"
                  strokeWidth={1.9}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <span className="block truncate font-display text-base font-bold text-ink">
                    Datenbank-Debug (SQLite lokal)
                  </span>
                  <span className="block truncate font-mono text-[11px] text-ink-muted tabular-nums">
                    {diagnostics
                      ? `v${diagnostics.schemaVersion} · ${diagnostics.tableCounts.length} Tabellen · ${diagnostics.totalRows} Einträge`
                      : 'Lädt …'}
                  </span>
                </div>
              </div>
              {debugOpen ? (
                <ChevronUp className="h-4 w-4 shrink-0 text-accent" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-ink-muted" />
              )}
            </button>
          </div>

          {debugOpen && (
            <div className="mt-3 space-y-4 border-t border-[var(--color-divider)] pt-3">
              {/* Status-Zeilen */}
              <dl className="divide-y divide-[var(--color-divider)] text-xs">
                <div className="flex items-center justify-between gap-3 py-1.5">
                  <dt className="text-ink-muted">Fremdschlüssel</dt>
                  <dd className="flex items-center gap-1.5 font-mono font-semibold text-accent">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {diagnostics?.foreignKeysEnabled
                        ? 'Aktiv (ON)'
                        : 'Prüft …'}
                    </span>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-1.5">
                  <dt className="text-ink-muted">Migrationen</dt>
                  <dd className="text-right font-medium text-ink">
                    {diagnostics?.migrationPolicy ??
                      'Keine Destructive Migration'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-1.5">
                  <dt className="text-ink-muted">Speicher</dt>
                  <dd className="font-mono text-ink-secondary tabular-nums">
                    {diagnostics
                      ? `${diagnostics.storageMode} · ${formatDecimalDe(
                          diagnostics.databaseBytes / 1024,
                          1
                        )} KB`
                      : '–'}
                  </dd>
                </div>
              </dl>

              {/* Alle 15 Tabellen */}
              <div className="space-y-3">
                {TABLE_GROUPS.map((group) => {
                  const rows = (diagnostics?.tableCounts ?? []).filter(
                    (t) => t.group === group.id
                  );
                  if (rows.length === 0) return null;

                  return (
                    <div key={group.id}>
                      <p className="mb-1 text-[11px] font-semibold tracking-wide text-ink-muted uppercase">
                        {group.title}
                      </p>
                      <ul className="divide-y divide-[var(--color-divider)] rounded-[var(--radius-control)] border border-hairline bg-surface-elevated">
                        {rows.map((entry) => (
                          <li
                            key={entry.tableName}
                            className="flex items-center justify-between gap-3 px-3 py-2"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-mono text-xs font-semibold text-ink">
                                {entry.tableName}
                              </p>
                              <p className="truncate text-[11px] text-ink-muted">
                                {entry.label}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 font-mono text-base font-bold tabular-nums ${
                                entry.rowCount > 0
                                  ? 'text-headline'
                                  : 'text-ink-muted'
                              }`}
                            >
                              {entry.rowCount}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>

              {/* Startdaten-Prüfung (kompakt) */}
              {diagnostics?.programSummary && (
                <div className="divide-y divide-[var(--color-divider)] rounded-[var(--radius-control)] border border-hairline bg-oled px-3">
                  <div>
                    <button
                      type="button"
                      onClick={() => toggleSection('program')}
                      className="flex min-h-[var(--spacing-touch)] w-full items-center justify-between gap-2 text-left"
                    >
                      <span className="text-xs font-semibold text-ink">
                        Programm „{diagnostics.programSummary.name}“ (Start{' '}
                        {formatIsoDateDe(
                          diagnostics.programSummary.startDateIso
                        )}
                        )
                      </span>
                      {openSection === 'program' ? (
                        <ChevronUp className="h-4 w-4 text-accent" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-ink-muted" />
                      )}
                    </button>
                    {openSection === 'program' && (
                      <ul className="space-y-1 pb-2.5 text-xs text-ink-secondary">
                        {diagnostics.programSummary.blocks.map((block) => (
                          <li
                            key={block.id}
                            className="flex items-center justify-between"
                          >
                            <span>{block.name}</span>
                            <span className="font-mono text-[11px] tabular-nums">
                              {block.itemCount} Übungen · {block.totalTargetSets}{' '}
                              Sätze
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={() => toggleSection('muscles')}
                      className="flex min-h-[var(--spacing-touch)] w-full items-center justify-between gap-2 text-left"
                    >
                      <span className="text-xs font-semibold text-ink">
                        Muskelgruppen ({diagnostics.muscleGroups.length})
                      </span>
                      {openSection === 'muscles' ? (
                        <ChevronUp className="h-4 w-4 text-accent" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-ink-muted" />
                      )}
                    </button>
                    {openSection === 'muscles' && (
                      <p className="pb-2.5 text-xs text-ink-secondary">
                        {diagnostics.muscleGroups.join(' · ')}
                      </p>
                    )}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={onRefresh}
                disabled={loading}
                className="flex min-h-[var(--spacing-touch)] w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-hairline bg-surface-elevated px-3 text-xs font-semibold text-ink hover:bg-surface-pressed"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 text-accent ${
                    loading ? 'animate-spin' : ''
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {loading ? 'Zähle Tabellen …' : 'Tabellen neu zählen'}
                </span>
              </button>
            </div>
          )}
        </AppCard>
                ),
              },
            ] satisfies DraggableBoardItem[]
          }
        />
      </div>
    </div>
  );
}
