import { useCallback, useEffect, useRef, useState } from 'react';
import { APP_ROUTES, type AppRouteId } from './ui/navigation/routes';
import { BottomNavBar } from './ui/components/BottomNavBar';
import { MoreNavigationSheet } from './ui/components/MoreNavigationSheet';
import { OfflineIndicator } from './ui/components/OfflineIndicator';
import { HeuteScreen } from './ui/screens/HeuteScreen';
import { TrainingScreen } from './ui/screens/TrainingScreen';
import { UebungenScreen } from './ui/screens/UebungenScreen';
import { VerlaufScreen } from './ui/screens/VerlaufScreen';
import { EinstellungenScreen } from './ui/screens/EinstellungenScreen';
import { ImportSyncScreen } from './ui/screens/ImportSyncScreen';
import {
  getDatabaseDiagnostics,
  type DatabaseDiagnostics,
} from './data/db/sqliteDatabase';
import {
  getCatalogSettings,
  updateGlobalEffortType,
  updateGlobalFieldConfig,
} from './data/catalog/catalogRepository';
import {
  DEFAULT_GLOBAL_FIELD_CONFIG,
  type CatalogSettings,
  type ConfigurableFieldKey,
  type EffortType,
  type GlobalFieldConfig,
} from './data/catalog/types';
import { runStartupHealthConnectSyncIfReady } from './data/healthconnect/healthConnectRepository';

export default function App() {
  const [activeRoute, setActiveRoute] = useState<AppRouteId>('heute');
  const [moreOpen, setMoreOpen] = useState(false);
  const [appSessionKey, setAppSessionKey] = useState(0);
  const [dataRefreshTick, setDataRefreshTick] = useState(0);
  const lastAutoSyncMsRef = useRef<number>(0);

  // Zuletzt gewählter Trainingstag für den Schnellstart aus Heute -> Training
  const [selectedRotationDayLabel, setSelectedRotationDayLabel] = useState<
    string | null
  >('PUSH A');

  // Lokale SQLite-Datenbank & globale Konfiguration
  const [catalogSettings, setCatalogSettings] = useState<CatalogSettings>({
    defaultEffortType: 'RIR',
    fieldConfig: { ...DEFAULT_GLOBAL_FIELD_CONFIG },
  });
  const [dbDiagnostics, setDbDiagnostics] =
    useState<DatabaseDiagnostics | null>(null);
  const [dbLoading, setDbLoading] = useState<boolean>(true);
  const [dbError, setDbError] = useState<string | null>(null);

  const loadDiagnosticsAndSettings = useCallback(async () => {
    setDbLoading(true);
    setDbError(null);
    try {
      const [diag, cfg] = await Promise.all([
        getDatabaseDiagnostics(),
        getCatalogSettings(),
      ]);
      setDbDiagnostics(diag);
      setCatalogSettings(cfg);
    } catch (err) {
      setDbError(
        err instanceof Error
          ? err.message
          : 'Unbekannter Fehler beim Öffnen der SQLite-Datenbank.'
      );
    } finally {
      setDbLoading(false);
    }
  }, []);

  const runForegroundHealthConnectSync = useCallback(
    async (force = false) => {
      const nowMs = Date.now();
      if (!force && nowMs - lastAutoSyncMsRef.current < 4000) {
        return;
      }
      lastAutoSyncMsRef.current = nowMs;
      const res = await runStartupHealthConnectSyncIfReady();
      if (res) {
        setDataRefreshTick((prev) => prev + 1);
        void loadDiagnosticsAndSettings();
      }
    },
    [loadDiagnosticsAndSettings]
  );

  useEffect(() => {
    void loadDiagnosticsAndSettings();
    void runForegroundHealthConnectSync(true);

    const handleResumeOrPermChange = () => {
      void runForegroundHealthConnectSync(false);
    };

    window.addEventListener('android-app-resumed', handleResumeOrPermChange);
    window.addEventListener(
      'android-hc-permissions-changed',
      handleResumeOrPermChange
    );
    return () => {
      window.removeEventListener(
        'android-app-resumed',
        handleResumeOrPermChange
      );
      window.removeEventListener(
        'android-hc-permissions-changed',
        handleResumeOrPermChange
      );
    };
  }, [loadDiagnosticsAndSettings, runForegroundHealthConnectSync]);

  const handleChangeEffortType = useCallback(
    async (next: EffortType) => {
      const updated = await updateGlobalEffortType(next);
      setCatalogSettings(updated);
      await loadDiagnosticsAndSettings();
    },
    [loadDiagnosticsAndSettings]
  );

  const handleToggleGlobalField = useCallback(
    async (key: ConfigurableFieldKey, enabled: boolean) => {
      const nextConfig = {
        ...catalogSettings.fieldConfig,
        [key]: enabled,
      };
      const updated = await updateGlobalFieldConfig(nextConfig);
      setCatalogSettings(updated);
      await loadDiagnosticsAndSettings();
    },
    [catalogSettings.fieldConfig, loadDiagnosticsAndSettings]
  );

  const handleUpdateGlobalFieldConfig = useCallback(
    async (nextConfig: GlobalFieldConfig) => {
      const updated = await updateGlobalFieldConfig(nextConfig);
      setCatalogSettings(updated);
      await loadDiagnosticsAndSettings();
    },
    [loadDiagnosticsAndSettings]
  );

  const handleSelectRoute = (route: AppRouteId) => {
    setActiveRoute(route);
    setMoreOpen(false);
  };

  const handleAppRestart = useCallback(() => {
    setAppSessionKey((prev) => prev + 1);
    setActiveRoute('heute');
    void loadDiagnosticsAndSettings();
  }, [loadDiagnosticsAndSettings]);

  return (
    <div className="min-h-dvh w-full bg-oled text-ink lg:bg-studio">
      <div className="mx-auto flex min-h-dvh w-full max-w-6xl flex-col lg:grid lg:grid-cols-[minmax(0,430px)_1fr] lg:items-center lg:gap-12 lg:px-8 lg:py-6">
        {/* OLED Smartphone-Ansicht mit durchgehendem Grau->Schwarz-Verlauf */}
        <section
          aria-label="App-Ansicht"
          className="app-dark-gradient relative flex h-dvh w-full flex-col overflow-hidden lg:mx-auto lg:h-[844px] lg:max-h-[calc(100dvh-3rem)] lg:w-[402px] lg:rounded-[38px] lg:border lg:border-white/[0.09] lg:shadow-[0_28px_90px_rgba(0,0,0,0.88)]"
        >
          {/* Dezente Statusleiste nur in der Desktop-Rahmenvorschau */}
          <div
            aria-hidden="true"
            className="hidden h-7 shrink-0 items-center justify-between bg-black px-6 pt-1.5 text-[11px] font-medium text-ink-secondary tabular-nums lg:flex"
          >
            <span>19:15</span>
            <span className="h-3.5 w-3.5 rounded-full bg-black ring-1 ring-white/10" />
            <span>Offline · Lokal</span>
          </div>

          <OfflineIndicator />

          <div
            key={appSessionKey}
            className="clean-scroll relative flex-1 overflow-y-auto bg-transparent pb-24"
          >
            {activeRoute === 'heute' ? (
              <HeuteScreen
                refreshTick={dataRefreshTick}
                selectedRotationDayLabel={selectedRotationDayLabel}
                onSelectRotationDayLabel={setSelectedRotationDayLabel}
                onStartWorkout={() => handleSelectRoute('training')}
                onOpenVerlauf={() => handleSelectRoute('verlauf')}
                onOpenImportSync={() => handleSelectRoute('import_sync')}
                onOpenSettings={() => handleSelectRoute('einstellungen')}
                onDataChanged={() => void loadDiagnosticsAndSettings()}
              />
            ) : activeRoute === 'training' ? (
              <TrainingScreen
                settings={catalogSettings}
                preferredDayLabel={selectedRotationDayLabel}
                onDataChanged={() => void loadDiagnosticsAndSettings()}
              />
            ) : activeRoute === 'uebungen' ? (
              <UebungenScreen
                settings={catalogSettings}
                onDataChanged={() => void loadDiagnosticsAndSettings()}
              />
            ) : activeRoute === 'verlauf' ? (
              <VerlaufScreen
                onOpenHeute={() => handleSelectRoute('heute')}
                onOpenTraining={() => handleSelectRoute('training')}
                onOpenImportSync={() => handleSelectRoute('import_sync')}
              />
            ) : activeRoute === 'import_sync' ? (
              <ImportSyncScreen
                onDataChanged={() => void loadDiagnosticsAndSettings()}
                onOpenSettings={() => handleSelectRoute('einstellungen')}
              />
            ) : (
              <EinstellungenScreen
                settings={catalogSettings}
                onChangeEffortType={handleChangeEffortType}
                onToggleGlobalField={handleToggleGlobalField}
                onUpdateGlobalFieldConfig={handleUpdateGlobalFieldConfig}
                diagnostics={dbDiagnostics}
                loading={dbLoading}
                error={dbError}
                onRefresh={() => void loadDiagnosticsAndSettings()}
                onAppRestart={handleAppRestart}
              />
            )}
          </div>

          <BottomNavBar
            activeRoute={activeRoute}
            moreOpen={moreOpen}
            onSelectRoute={handleSelectRoute}
            onToggleMore={() => setMoreOpen((prev) => !prev)}
          />

          <MoreNavigationSheet
            open={moreOpen}
            activeRoute={activeRoute}
            onSelectRoute={handleSelectRoute}
            onClose={() => setMoreOpen(false)}
          />
        </section>

        {/* Ruhige Begleit-Übersicht auf Tablet-Querformat & Desktop */}
        <aside className="hidden flex-col gap-6 lg:flex">
          <div>
            <p className="text-xs font-medium text-ink-muted">
              Train &amp; Thrive · Lokal &amp; Offline
            </p>
            <h2 className="mt-1 font-display text-3xl font-semibold tracking-tight text-white">
              Clean Dark OLED
            </h2>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-ink-secondary">
              Ruhige, rahmenlose Charcoal-Karten auf tiefem OLED-Schwarz, reine
              weiße Typografie, schwebendes Glas-Dock unten und alle 6 Bereiche
              vollständig mit deiner lokalen SQLite-Datenbank verbunden.
            </p>
          </div>

          {/* Direkte Screen-Auswahl */}
          <div>
            <h3 className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
              Bereiche
            </h3>
            <div className="mt-2.5 grid grid-cols-3 gap-2.5">
              {APP_ROUTES.map((route) => {
                const isActive = activeRoute === route.id;
                const subtitle =
                  route.id === 'heute'
                    ? 'Tageslog & Woche'
                    : route.id === 'training'
                      ? 'Plan & Logging'
                      : route.id === 'uebungen'
                        ? 'Katalog & Setups'
                        : route.id === 'verlauf'
                          ? 'Charts & 1RM'
                          : route.id === 'import_sync'
                            ? 'HC & Xiaomi-CSV'
                            : 'Backup & Export';
                return (
                  <button
                    key={route.id}
                    type="button"
                    onClick={() => handleSelectRoute(route.id)}
                    className={`min-h-[58px] rounded-[18px] border px-3.5 py-2.5 text-left transition-all focus-visible:outline-2 focus-visible:outline-accent ${
                      isActive
                        ? 'border-accent/50 bg-accent-soft text-white'
                        : 'border-white/[0.06] bg-surface text-ink-secondary hover:bg-surface-elevated hover:text-white'
                    }`}
                  >
                    <span className="block truncate text-sm font-semibold text-white">
                      {route.label}
                    </span>
                    <span className="block truncate text-[11px] text-ink-muted">
                      {subtitle}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Kompakter Datenbank-Status */}
          {dbDiagnostics && (
            <div className="rounded-[22px] border border-white/[0.06] bg-surface p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-white">
                  Lokale SQLite-Datenbank
                </span>
                <span className="font-mono text-xs text-ink-secondary tabular-nums">
                  {dbDiagnostics.tableCounts.length} Tabellen ·{' '}
                  {dbDiagnostics.totalRows} Einträge
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                Alle Trainings, Biofeedback-Werte, Exporte und Backups bleiben
                ausschließlich lokal auf deinem Gerät.
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
