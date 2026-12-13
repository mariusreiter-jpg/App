import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  DownloadCloud,
  Dumbbell,
  Settings,
  Smartphone,
  Tablet,
  TrendingUp,
} from 'lucide-react';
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
import { TabletLandscapeContext } from './ui/layout/TabletLayoutContext';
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

const RAIL_ICONS: Record<AppRouteId, typeof CalendarDays> = {
  heute: CalendarDays,
  training: Dumbbell,
  uebungen: BookOpen,
  verlauf: TrendingUp,
  import_sync: DownloadCloud,
  einstellungen: Settings,
};

function detectAndroidNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as {
    AndroidHealthConnect?: unknown;
    AndroidNativeShare?: unknown;
  };
  return Boolean(w.AndroidHealthConnect || w.AndroidNativeShare);
}

function checkTabletLandscapeViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(min-width: 840px) and (orientation: landscape)')
    .matches;
}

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

  const isAndroidNativeApp = detectAndroidNativeApp();
  const [isTabletLandscape, setIsTabletLandscape] = useState<boolean>(() =>
    isAndroidNativeApp ? checkTabletLandscapeViewport() : false
  );
  const [browserPreviewDevice, setBrowserPreviewDevice] = useState<
    'phone' | 'tablet_portrait' | 'tablet_landscape'
  >('tablet_landscape');

  useEffect(() => {
    if (!isAndroidNativeApp || typeof window === 'undefined') return;
    const mq = window.matchMedia(
      '(min-width: 840px) and (orientation: landscape)'
    );
    const update = () => {
      setIsTabletLandscape(mq.matches);
    };
    update();
    mq.addEventListener('change', update);
    window.addEventListener('resize', update);
    return () => {
      mq.removeEventListener('change', update);
      window.removeEventListener('resize', update);
    };
  }, [isAndroidNativeApp]);

  const activeScreenContent =
    activeRoute === 'heute' ? (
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
    );

  const tabletLandscapeShell = (
    <TabletLandscapeContext.Provider value={true}>
      <div
        data-tablet-landscape="true"
        className="app-dark-gradient flex h-full w-full overflow-hidden text-ink"
      >
        <nav
          aria-label="Hauptnavigation"
          className="flex w-[176px] shrink-0 flex-col justify-between border-r border-white/[0.08] bg-black/95 px-2.5 py-4 lg:w-[212px] lg:px-3"
        >
          <div>
            <div className="px-2 pb-4">
              <p className="font-display text-lg font-bold tracking-tight text-white">
                Train &amp; Thrive
              </p>
              <p className="mt-0.5 text-[11px] font-medium text-ink-muted">
                Lokal &amp; Offline
              </p>
            </div>

            <div className="space-y-1">
              {APP_ROUTES.map((route) => {
                const Icon = RAIL_ICONS[route.id];
                const isActive = activeRoute === route.id;
                return (
                  <button
                    key={route.id}
                    type="button"
                    onClick={() => handleSelectRoute(route.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex min-h-[48px] w-full items-center gap-3 rounded-[14px] border px-3 text-left text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                      isActive
                        ? 'border-[var(--color-accent-border)] bg-accent-soft text-white'
                        : 'border-transparent text-ink-secondary hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    <Icon
                      size={18}
                      strokeWidth={isActive ? 2.2 : 1.75}
                      className={isActive ? 'shrink-0 text-accent' : 'shrink-0'}
                    />
                    <span className="truncate">{route.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-[14px] border border-white/[0.06] bg-surface/70 px-3 py-2 text-[11px] text-ink-muted">
            <p className="font-semibold text-ink-secondary">Tablet-Querformat</p>
            <p className="mt-0.5 font-mono text-[10px] tabular-nums">
              {dbDiagnostics
                ? `${dbDiagnostics.totalRows.toLocaleString('de-DE')} lokale Einträge`
                : 'Lokale SQLite-DB'}
            </p>
          </div>
        </nav>

        <section
          aria-label="App-Ansicht"
          className="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-transparent"
        >
          <OfflineIndicator />
          <div
            key={appSessionKey}
            className="clean-scroll relative flex-1 overflow-y-auto bg-transparent pb-6"
          >
            <div className="mx-auto w-full max-w-[1160px] px-3">
              {activeScreenContent}
            </div>
          </div>
        </section>
      </div>
    </TabletLandscapeContext.Provider>
  );

  // Eigenständiges 2-Spalten-Tablet-Querformat in der echten Android-APK (z. B. Xiaomi Pad 7 Pro 3:2 Landscape)
  if (isAndroidNativeApp && isTabletLandscape) {
    return <div className="h-dvh w-full overflow-hidden">{tabletLandscapeShell}</div>;
  }

  // Interaktive Geräte-Vorschau nur im Browser (unsichtbar in der Android-APK)
  const previewDeviceSwitcher = !isAndroidNativeApp ? (
    <div className="flex flex-wrap items-center justify-center gap-1.5 px-2 pt-2.5 pb-1">
      {(
        [
          {
            id: 'tablet_landscape',
            label: 'Xiaomi Pad 7 Pro · Querformat (3:2)',
            icon: 'tablet_land',
          },
          {
            id: 'tablet_portrait',
            label: 'Xiaomi Pad 7 Pro · Hochkant',
            icon: 'tablet_port',
          },
          {
            id: 'phone',
            label: 'Pixel 6 · Smartphone',
            icon: 'phone',
          },
        ] as const
      ).map((opt) => {
        const active = browserPreviewDevice === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => setBrowserPreviewDevice(opt.id)}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors ${
              active
                ? 'border-[var(--color-accent-border)] bg-accent-soft text-white'
                : 'border-white/[0.08] bg-surface text-ink-secondary hover:text-white'
            }`}
          >
            {opt.icon === 'phone' ? (
              <Smartphone size={13} aria-hidden="true" />
            ) : (
              <Tablet
                size={13}
                className={opt.icon === 'tablet_land' ? 'rotate-90' : ''}
                aria-hidden="true"
              />
            )}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  ) : null;

  if (!isAndroidNativeApp && browserPreviewDevice === 'tablet_landscape') {
    return (
      <div className="flex min-h-dvh w-full flex-col bg-studio text-ink">
        {previewDeviceSwitcher}
        <div className="flex flex-1 items-center justify-center px-3 py-2.5 sm:px-4 sm:py-3">
          <div className="h-[min(712px,calc(100dvh-5.25rem))] w-full max-w-[1068px] overflow-hidden rounded-[24px] border border-white/[0.11] shadow-[0_28px_90px_rgba(0,0,0,0.88)] sm:rounded-[28px]">
            {tabletLandscapeShell}
          </div>
        </div>
      </div>
    );
  }

  if (!isAndroidNativeApp && browserPreviewDevice === 'tablet_portrait') {
    return (
      <div className="flex min-h-dvh w-full flex-col bg-studio text-ink">
        {previewDeviceSwitcher}
        <div className="flex flex-1 items-center justify-center px-3 py-2.5 sm:px-4 sm:py-3">
          <section
            aria-label="App-Ansicht"
            className="app-dark-gradient relative flex h-[min(920px,calc(100dvh-5.25rem))] w-full max-w-[680px] flex-col overflow-hidden rounded-[24px] border border-white/[0.11] shadow-[0_28px_90px_rgba(0,0,0,0.88)] sm:rounded-[28px]"
          >
            <OfflineIndicator />
            <div
              key={appSessionKey}
              className="clean-scroll relative flex-1 overflow-y-auto bg-transparent pb-24"
            >
              {activeScreenContent}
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
        </div>
      </div>
    );
  }

  return (
    <div
      className={
        isAndroidNativeApp
          ? 'app-dark-gradient min-h-dvh w-full text-ink'
          : 'flex min-h-dvh w-full flex-col bg-studio text-ink'
      }
    >
      {previewDeviceSwitcher}
      <div
        className={
          isAndroidNativeApp
            ? 'mx-auto flex min-h-dvh w-full max-w-[740px] flex-col'
            : 'mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center px-3 py-2.5 lg:grid lg:grid-cols-[minmax(0,430px)_1fr] lg:items-center lg:gap-12 lg:px-8 lg:py-4'
        }
      >
        {/* OLED App-Ansicht (im Desktop-Browser mit Vorschau-Rahmen, in der Android-APK immer nativ Vollbild) */}
        <section
          aria-label="App-Ansicht"
          className={
            isAndroidNativeApp
              ? 'relative flex h-dvh w-full flex-col overflow-hidden bg-transparent'
              : 'app-dark-gradient relative mx-auto flex h-[min(844px,calc(100dvh-5.25rem))] w-full max-w-[402px] flex-col overflow-hidden rounded-[34px] border border-white/[0.09] shadow-[0_28px_90px_rgba(0,0,0,0.88)] sm:rounded-[38px]'
          }
        >
          {/* Dezente Statusleiste nur in der Desktop-Rahmenvorschau */}
          {!isAndroidNativeApp && (
            <div
              aria-hidden="true"
              className="flex h-7 shrink-0 items-center justify-between bg-black px-6 pt-1.5 text-[11px] font-medium text-ink-secondary tabular-nums"
            >
              <span>19:15</span>
              <span className="h-3.5 w-3.5 rounded-full bg-black ring-1 ring-white/10" />
              <span>Offline · Lokal</span>
            </div>
          )}

          <OfflineIndicator />

          <div
            key={appSessionKey}
            className="clean-scroll relative flex-1 overflow-y-auto bg-transparent pb-24"
          >
            {activeScreenContent}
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

        {/* Ruhige Begleit-Übersicht nur in der Desktop-Browser-Vorschau */}
        {!isAndroidNativeApp && (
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
        )}
      </div>
    </div>
  );
}
