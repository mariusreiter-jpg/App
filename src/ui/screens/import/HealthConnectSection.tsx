import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  HeartPulse,
  Info,
  RefreshCw,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Utensils,
} from 'lucide-react';
import { AppCard } from '../../components/AppCard';
import { SourceIcon } from '../../components/SourceIcon';
import { formatIsoDateDe } from '../../format/deFormat';
import {
  HEALTH_CONNECT_PERMISSIONS,
  type HealthConnectSyncStatusCode,
} from '../../../data/healthconnect/healthConnectTypes';
import {
  buildBrowserPreviewHcTestPayload,
  clearHealthConnectTrackerValues,
  getDetectedHealthConnectSources,
  getHealthConnectSourcePrefs,
  getHealthConnectStatusSnapshot,
  inspectHealthConnectRawDays,
  readNativeHealthConnectPayload,
  saveHealthConnectSourcePrefs,
  syncHealthConnectPayload,
  triggerOpenExternalApp,
  triggerOpenHealthConnectSettings,
  type DetectedHealthConnectSource,
  type DetectedHealthConnectSources,
  type HcRawDayInspection,
  type HealthConnectSourcePrefs,
  type HealthConnectStatusSnapshot,
  type HealthConnectSyncResult,
} from '../../../data/healthconnect/healthConnectRepository';

interface HealthConnectSectionProps {
  onSynced: () => void;
  onOpenSettings: () => void;
  dragHandle?: ReactNode;
}

type BrowserPreviewStateOverride =
  | 'real'
  | 'hc_missing'
  | 'permissions_missing'
  | 'ready';

interface ExternalAppOption {
  id: string;
  label: string;
  packageName: string;
}

const FITNESS_TRACKER_APPS: ReadonlyArray<ExternalAppOption> = [
  { id: 'mi_fitness', label: 'Mi Fitness', packageName: 'com.xiaomi.wearable' },
  {
    id: 'garmin',
    label: 'Garmin Connect',
    packageName: 'com.garmin.android.apps.connectmobile',
  },
  {
    id: 'health_sync',
    label: 'Health Sync',
    packageName: 'nl.appyhapps.healthsync',
  },
  {
    id: 'samsung',
    label: 'Samsung Health',
    packageName: 'com.sec.android.app.shealth',
  },
  {
    id: 'google_fit',
    label: 'Google Fit',
    packageName: 'com.google.android.apps.fitness',
  },
  { id: 'polar', label: 'Polar Flow', packageName: 'fi.polar.polarflow' },
  { id: 'fitbit', label: 'Fitbit', packageName: 'com.fitbit.FitbitMobile' },
];

const NUTRITION_TRACKER_APPS: ReadonlyArray<ExternalAppOption> = [
  { id: 'fddb', label: 'FDDB', packageName: 'com.fddb' },
  { id: 'yazio', label: 'YAZIO', packageName: 'com.yazio.android' },
  {
    id: 'cronometer',
    label: 'Cronometer',
    packageName: 'com.cronometer.android.gold',
  },
  { id: 'macrofactor', label: 'MacroFactor', packageName: 'com.sbs.strength' },
  {
    id: 'mfp',
    label: 'MyFitnessPal',
    packageName: 'com.myfitnesspal.android',
  },
];

const SCALE_APPS: ReadonlyArray<ExternalAppOption> = [
  { id: 'withings', label: 'Withings', packageName: 'com.withings.wiscale2' },
  { id: 'openscale', label: 'openScale', packageName: 'com.health.openscale' },
  { id: 'mi_fitness', label: 'Mi Fitness', packageName: 'com.xiaomi.wearable' },
  { id: 'renpho', label: 'Renpho', packageName: 'com.qingniu.renpho' },
  { id: 'beurer', label: 'Beurer', packageName: 'com.beurer.healthmanagerpro' },
];

const STORAGE_KEY_TRACKER = 'eisen_preferred_tracker_app';
const STORAGE_KEY_SCALE = 'eisen_preferred_scale_app';
const STORAGE_KEY_NUTRITION = 'eisen_preferred_nutrition_app';

interface SourceFilterOption {
  value: string;
  label: string;
}

const KNOWN_SOURCE_PRESETS: ReadonlyArray<SourceFilterOption> = [
  { value: 'com.xiaomi.wearable,com.mi.health', label: 'Nur Mi Fitness (Xiaomi)' },
  { value: 'com.garmin.android.apps.connectmobile', label: 'Nur Garmin Connect' },
  { value: 'nl.appyhapps.healthsync', label: 'Nur Health Sync (Garmin-Bridge)' },
  { value: 'com.sec.android.app.shealth', label: 'Nur Samsung Health' },
  { value: 'com.google.android.apps.fitness', label: 'Nur Google Fit' },
  { value: 'fi.polar.polarflow', label: 'Nur Polar Flow' },
  { value: 'com.fitbit.FitbitMobile', label: 'Nur Fitbit' },
];

function buildSourceOptions(
  detected: ReadonlyArray<DetectedHealthConnectSource>,
  currentValue: string | null
): SourceFilterOption[] {
  const options: SourceFilterOption[] = [
    { value: '', label: 'Alle Apps (Standard)' },
  ];
  const seen = new Set<string>(['']);

  // Live auf dem Gerät erkannte Health-Connect-Quell-Apps zuerst anzeigen
  for (const src of detected) {
    if (!seen.has(src.packageName)) {
      seen.add(src.packageName);
      options.push({
        value: src.packageName,
        label: `Nur ${src.label} (erkannt)`,
      });
    }
  }

  // Bekannte Tracker-Presets ergänzen (falls noch nicht einzeln erkannt)
  for (const preset of KNOWN_SOURCE_PRESETS) {
    const presetPkgs = preset.value.split(',');
    const alreadyCovered = presetPkgs.some((p) => seen.has(p));
    if (!alreadyCovered && !seen.has(preset.value)) {
      seen.add(preset.value);
      options.push(preset);
    }
  }

  if (currentValue && !seen.has(currentValue)) {
    options.push({ value: currentValue, label: `Nur ${currentValue}` });
  }

  return options;
}

function readStoredAppId(
  key: string,
  options: ReadonlyArray<ExternalAppOption>,
  fallbackId: string
): string {
  try {
    const val = localStorage.getItem(key);
    if (val && options.some((o) => o.id === val)) return val;
  } catch {
    // ignore storage errors
  }
  return fallbackId;
}

function formatTimestampDe(iso: string | null): string {
  if (!iso) return 'Noch nie synchronisiert';
  const datePart = iso.slice(0, 10);
  const timeMatch = iso.match(/T(\d{2}:\d{2})/);
  const timePart = timeMatch ? timeMatch[1] : '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    return timePart
      ? `${formatIsoDateDe(datePart)} · ${timePart} Uhr`
      : formatIsoDateDe(datePart);
  }
  return iso;
}

function formatStepsDe(steps: number): string {
  return steps.toLocaleString('de-DE');
}

function formatMinutesDe(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

function formatSourceLabelDe(
  source: 'manual' | 'health_connect' | 'xiaomi_csv' | 'garmin_export' | null
): string {
  if (source === 'manual') return 'Manuell (geschützt)';
  if (source === 'xiaomi_csv') return 'Xiaomi CSV (hat Vorrang)';
  if (source === 'garmin_export') return 'Garmin-Export (hat Vorrang)';
  if (source === 'health_connect') return 'Health Connect';
  return 'Keine Quelle';
}

/**
 * Markenoffene Health-Connect-Sync-Karte:
 * - Kompatibel mit Mi Fitness, Garmin Connect, Samsung Health, Google Fit, Polar, Fitbit u. a.
 * - Zieht zusätzlich gegessene Kalorien & Makros (NutritionRecord) aus YAZIO, FDDB, Cronometer, MacroFactor u. a.
 */
export function HealthConnectSection({
  onSynced,
  onOpenSettings,
  dragHandle,
}: HealthConnectSectionProps) {
  const [snapshot, setSnapshot] = useState<HealthConnectStatusSnapshot | null>(
    null
  );
  const [previewOverride, setPreviewOverride] =
    useState<BrowserPreviewStateOverride>('real');
  const [selectedTrackerId, setSelectedTrackerId] = useState<string>(() =>
    readStoredAppId(STORAGE_KEY_TRACKER, FITNESS_TRACKER_APPS, 'mi_fitness')
  );
  const [selectedScaleId, setSelectedScaleId] = useState<string>(() =>
    readStoredAppId(STORAGE_KEY_SCALE, SCALE_APPS, 'withings')
  );
  const [selectedNutritionId, setSelectedNutritionId] = useState<string>(() =>
    readStoredAppId(STORAGE_KEY_NUTRITION, NUTRITION_TRACKER_APPS, 'fddb')
  );
  const [sourcePrefs, setSourcePrefs] = useState<HealthConnectSourcePrefs>(() =>
    getHealthConnectSourcePrefs()
  );
  const [detectedSources, setDetectedSources] =
    useState<DetectedHealthConnectSources>({
      stepsSources: [],
      sleepSources: [],
    });
  const [sourceFilterDirty, setSourceFilterDirty] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastResult, setLastResult] = useState<HealthConnectSyncResult | null>(
    null
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [showPrivacyRationale, setShowPrivacyRationale] = useState(false);
  const [showRawInspector, setShowRawInspector] = useState(false);
  const [inspectingRaw, setInspectingRaw] = useState(false);
  const [rawInspectionSupported, setRawInspectionSupported] = useState(true);
  const [rawInspectionDays, setRawInspectionDays] = useState<
    HcRawDayInspection[] | null
  >(null);

  const selectedTracker =
    FITNESS_TRACKER_APPS.find((a) => a.id === selectedTrackerId) ??
    FITNESS_TRACKER_APPS[0];
  const selectedScale =
    SCALE_APPS.find((a) => a.id === selectedScaleId) ?? SCALE_APPS[0];
  const selectedNutrition =
    NUTRITION_TRACKER_APPS.find((a) => a.id === selectedNutritionId) ??
    NUTRITION_TRACKER_APPS[0];

  const loadSnapshot = useCallback(async () => {
    const snap = await getHealthConnectStatusSnapshot();
    setSnapshot(snap);
    if (!snap.isBrowserPreview && snap.statusCode === 'ready') {
      setDetectedSources(getDetectedHealthConnectSources());
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();
    const handleNativeRefresh = () => {
      void loadSnapshot();
    };
    window.addEventListener(
      'android-hc-permissions-changed',
      handleNativeRefresh
    );
    window.addEventListener('android-app-resumed', handleNativeRefresh);
    return () => {
      window.removeEventListener(
        'android-hc-permissions-changed',
        handleNativeRefresh
      );
      window.removeEventListener('android-app-resumed', handleNativeRefresh);
    };
  }, [loadSnapshot]);

  const effectiveStatusCode: HealthConnectSyncStatusCode = (() => {
    if (!snapshot) return 'hc_missing';
    if (snapshot.isBrowserPreview && previewOverride !== 'real') {
      return previewOverride;
    }
    return snapshot.statusCode;
  })();

  const handleSelectTracker = (id: string) => {
    setSelectedTrackerId(id);
    try {
      localStorage.setItem(STORAGE_KEY_TRACKER, id);
    } catch {
      // ignore
    }
  };

  const handleSelectScale = (id: string) => {
    setSelectedScaleId(id);
    try {
      localStorage.setItem(STORAGE_KEY_SCALE, id);
    } catch {
      // ignore
    }
  };

  const handleSelectNutrition = (id: string) => {
    setSelectedNutritionId(id);
    try {
      localStorage.setItem(STORAGE_KEY_NUTRITION, id);
    } catch {
      // ignore
    }
  };

  const handleChangeSourcePref = (
    field: keyof HealthConnectSourcePrefs,
    nextValue: string
  ) => {
    const updated = saveHealthConnectSourcePrefs({
      ...sourcePrefs,
      [field]: nextValue.trim() || null,
    });
    setSourcePrefs(updated);
    setSourceFilterDirty(true);
    setNotice(
      'Quellen-Filter gespeichert. Tippe unten auf „Filter anwenden & neu synchronisieren“ – alte Health-Connect-Werte werden dabei automatisch durch die neue Quelle ersetzt (manuelle Werte & Xiaomi-CSV bleiben geschützt).'
    );
  };

  const handleInspectRawDays = useCallback(async () => {
    setInspectingRaw(true);
    try {
      const result = await inspectHealthConnectRawDays(14);
      setRawInspectionSupported(result.supported);
      setRawInspectionDays(result.days);
    } finally {
      setInspectingRaw(false);
    }
  }, []);

  const handleToggleRawInspector = () => {
    const nextOpen = !showRawInspector;
    setShowRawInspector(nextOpen);
    if (nextOpen && rawInspectionDays === null) {
      void handleInspectRawDays();
    }
  };

  const handleOpenExternal = (app: ExternalAppOption) => {
    const opened = triggerOpenExternalApp(app.packageName);
    if (!opened) {
      setNotice(
        `${app.label} konnte nicht direkt gestartet werden (nicht installiert oder Browser-Vorschau).`
      );
    }
  };

  const handleSyncNow = async (clearOldHcFirst = false) => {
    const shouldClearOldHc = clearOldHcFirst || sourceFilterDirty;
    setSyncing(true);
    setNotice(null);
    try {
      const bridge = (
        window as unknown as {
          AndroidHealthConnect?: {
            requestPermissions?: () => void;
            syncNowJson?: () => string;
            syncNowWithOptionsJson?: (optionsJson: string) => string;
          };
        }
      ).AndroidHealthConnect;

      if (
        (bridge?.syncNowWithOptionsJson || bridge?.syncNowJson) &&
        effectiveStatusCode === 'ready'
      ) {
        const clearedDays = shouldClearOldHc
          ? await clearHealthConnectTrackerValues()
          : 0;
        const payload = readNativeHealthConnectPayload(sourcePrefs);
        if (payload) {
          const res = await syncHealthConnectPayload(
            payload,
            shouldClearOldHc
              ? 'Health Connect (Neuaufbau)'
              : 'Health Connect (Manuell)'
          );
          setLastResult(res);
          setSourceFilterDirty(false);
          await loadSnapshot();
          if (showRawInspector) {
            void handleInspectRawDays();
          }
          onSynced();
          const clearPrefix =
            shouldClearOldHc && clearedDays > 0
              ? `${clearedDays} alte HC-Tage bereinigt · `
              : '';
          if (
            res.stepsDaysCount === 0 &&
            res.sleepDaysCount === 0 &&
            res.weightDaysCount === 0
          ) {
            setNotice(
              `${clearPrefix}Sync #${res.batchId}: Keine Schritte-, Schlaf- oder Gewichtsdaten für die gewählte Quelle in Health Connect gefunden (Ernährung: ${res.nutritionDaysCount}, Trainings: ${res.exerciseSessionsStored}). Prüfe unter „Erkannt in Health Connect“ oder in der Rohdaten-Prüfung, welche App tatsächlich Daten schreibt.`
            );
          } else {
            const weightPart =
              res.weightDaysCount > 0
                ? ` · Gewicht ${res.weightDaysCount} Tage`
                : '';
            setNotice(
              `${clearPrefix}Health Connect Sync #${res.batchId}: Schritte ${res.stepsDaysCount} Tage · Schlaf ${res.sleepDaysCount} Nächte${weightPart} · Ernährung ${res.nutritionDaysCount} Tage · ${res.exerciseSessionsStored} Trainings (${res.fieldsApplied} Felder aktualisiert).`
            );
          }
          return;
        }
      }

      if (snapshot?.isBrowserPreview) {
        if (shouldClearOldHc) {
          await clearHealthConnectTrackerValues();
        }
        const payload = buildBrowserPreviewHcTestPayload();
        const res = await syncHealthConnectPayload(
          payload,
          'Health Connect (Browser-Testlauf)'
        );
        setLastResult(res);
        setSourceFilterDirty(false);
        setPreviewOverride('ready');
        await loadSnapshot();
        onSynced();
        setNotice(
          `Browser-Testlauf #${res.batchId} gespeichert: ${res.daysTouched} Tage, Ernährung ${res.nutritionDaysCount} Tage, ${res.fieldsApplied} Felder aktualisiert (manuelle Werte geschützt).`
        );
        return;
      }

      if (effectiveStatusCode === 'permissions_missing') {
        bridge?.requestPermissions?.();
        setNotice('Health-Connect-Berechtigungsdialog angefordert.');
      }
    } catch (err) {
      setNotice(
        err instanceof Error
          ? err.message
          : 'Health-Connect-Sync konnte nicht ausgeführt werden.'
      );
    } finally {
      setSyncing(false);
    }
  };

  const statusMeta = (() => {
    switch (effectiveStatusCode) {
      case 'hc_missing':
        return {
          title: snapshot?.isBrowserPreview
            ? 'Health Connect fehlt (Browser-Vorschau ohne Play-Dienste)'
            : 'Health Connect fehlt',
          detail: snapshot?.isBrowserPreview
            ? 'Im Browser stehen keine Android-Play-Dienste bereit. In der Android-APK liest die App direkt über Health Connect von jedem angebundenen Tracker und jeder Kalorien-App.'
            : 'Health Connect ist auf diesem Gerät nicht verfügbar. Bitte Health Connect aus dem Play Store installieren (ab Android 14 integriert).',
          borderClass: 'border-score-2',
          textClass: 'text-score-2',
          icon: <AlertTriangle size={16} className="shrink-0 text-score-2" />,
        };
      case 'hc_update_required':
        return {
          title: 'Health-Connect-Update erforderlich',
          detail:
            'Bitte Health Connect aktualisieren, damit Schritte, Schlaf, Ernährung und Trainings gelesen werden können.',
          borderClass: 'border-score-2',
          textClass: 'text-score-2',
          icon: <AlertTriangle size={16} className="shrink-0 text-score-2" />,
        };
      case 'permissions_missing':
        return {
          title: 'Berechtigung fehlt',
          detail:
            'Bitte Leserechte in Health Connect freigeben (Schritte, Schlaf, Trainings; optional Ernährung, Ruhepuls & HRV).',
          borderClass: 'border-source-xiaomi',
          textClass: 'text-source-xiaomi',
          icon: (
            <ShieldAlert size={16} className="shrink-0 text-source-xiaomi" />
          ),
        };
      case 'ready':
        return {
          title: 'Verbunden · Letzter Sync',
          detail: `${formatTimestampDe(snapshot?.lastSyncedAtIso ?? null)}${
            snapshot?.lastSyncSummaryNote
              ? ` · ${snapshot.lastSyncSummaryNote}`
              : ''
          }`,
          borderClass: 'border-[var(--color-accent-border)]',
          textClass: 'text-accent',
          icon: <CheckCircle2 size={16} className="shrink-0 text-accent" />,
        };
    }
  })();

  const grantedSet = new Set<string>(
    snapshot?.isBrowserPreview && effectiveStatusCode === 'ready'
      ? HEALTH_CONNECT_PERMISSIONS.map((p) => p.key)
      : (snapshot?.grantedPermissions ?? [])
  );

  return (
    <AppCard className="p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-1.5">
          {dragHandle}
          <HeartPulse
            size={17}
            className="mt-0.5 shrink-0 text-accent-secondary"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-ink">
              Health Connect · Tracker, Waage &amp; Ernährung
            </h2>
            <p className="text-[11px] text-ink-muted">
              Mi Fitness, Health Sync, Garmin · Withings-Waage · FDDB, YAZIO
            </p>
          </div>
        </div>
        <SourceIcon source="health_connect" showLabel />
      </div>

      {/* ===== TRACKER-, WAAGEN- & KALORIEN-APP SCHNELLSTART ===== */}
      <div className="mt-3 space-y-2.5 rounded-[var(--radius-control)] border border-accent-secondary/40 bg-surface-elevated p-2.5">
        <div className="flex items-start gap-2">
          <Smartphone
            size={15}
            className="mt-0.5 shrink-0 text-accent-secondary"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-ink">
              App-Schnellstart (nur zum Öffnen der App)
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-ink-secondary">
              Öffnet deine Tracker-, Waagen- oder Kalorien-App, damit sie
              aktuelle Daten an Health Connect überträgt. Welche App ausgelesen
              wird, stellst du darunter im Quellen-Filter ein.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div>
            <label
              htmlFor="hc-tracker-app"
              className="mb-1 block text-[10px] font-semibold text-ink-muted"
            >
              Tracker / Bridge öffnen
            </label>
            <select
              id="hc-tracker-app"
              value={selectedTrackerId}
              onChange={(e) => handleSelectTracker(e.target.value)}
              className="min-h-[40px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface px-2.5 text-xs font-semibold text-ink focus:border-[var(--color-accent-border)] focus:outline-none"
            >
              {FITNESS_TRACKER_APPS.map((app) => (
                <option key={app.id} value={app.id}>
                  {app.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="hc-scale-app"
              className="mb-1 block text-[10px] font-semibold text-ink-muted"
            >
              Waagen-App öffnen
            </label>
            <select
              id="hc-scale-app"
              value={selectedScaleId}
              onChange={(e) => handleSelectScale(e.target.value)}
              className="min-h-[40px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface px-2.5 text-xs font-semibold text-ink focus:border-[var(--color-accent-border)] focus:outline-none"
            >
              {SCALE_APPS.map((app) => (
                <option key={app.id} value={app.id}>
                  {app.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="hc-nutrition-app"
              className="mb-1 block text-[10px] font-semibold text-ink-muted"
            >
              Kalorien-App öffnen
            </label>
            <select
              id="hc-nutrition-app"
              value={selectedNutritionId}
              onChange={(e) => handleSelectNutrition(e.target.value)}
              className="min-h-[40px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface px-2.5 text-xs font-semibold text-ink focus:border-[var(--color-accent-border)] focus:outline-none"
            >
              {NUTRITION_TRACKER_APPS.map((app) => (
                <option key={app.id} value={app.id}>
                  {app.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          <button
            type="button"
            onClick={() => handleOpenExternal(selectedTracker)}
            className="flex min-h-[var(--spacing-touch)] items-center justify-center gap-1 rounded-[var(--radius-sm)] border border-hairline bg-surface px-2 text-[11px] font-semibold text-accent-secondary transition-colors hover:border-accent-secondary hover:text-ink"
          >
            <ExternalLink size={13} aria-hidden="true" />
            <span className="truncate">{selectedTracker.label}</span>
          </button>
          <button
            type="button"
            onClick={() => handleOpenExternal(selectedScale)}
            className="flex min-h-[var(--spacing-touch)] items-center justify-center gap-1 rounded-[var(--radius-sm)] border border-hairline bg-surface px-2 text-[11px] font-semibold text-ink-secondary transition-colors hover:border-accent-secondary hover:text-ink"
          >
            <Scale size={13} aria-hidden="true" />
            <span className="truncate">{selectedScale.label}</span>
          </button>
          <button
            type="button"
            onClick={() => handleOpenExternal(selectedNutrition)}
            className="flex min-h-[var(--spacing-touch)] items-center justify-center gap-1 rounded-[var(--radius-sm)] border border-hairline bg-surface px-2 text-[11px] font-semibold text-ink-secondary transition-colors hover:border-accent-secondary hover:text-ink"
          >
            <Utensils size={13} aria-hidden="true" />
            <span className="truncate">{selectedNutrition.label}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const opened = triggerOpenHealthConnectSettings();
              if (!opened) {
                setNotice(
                  'Auf dem Android-Gerät öffnet dieser Button direkt die Health-Connect-Einstellungen.'
                );
              }
            }}
            className="flex min-h-[var(--spacing-touch)] items-center justify-center gap-1 rounded-[var(--radius-sm)] border border-hairline bg-surface px-2 text-[11px] font-semibold text-ink-secondary transition-colors hover:border-accent-secondary hover:text-ink"
          >
            <ShieldCheck size={13} aria-hidden="true" />
            <span className="truncate">HC Rechte</span>
          </button>
        </div>
      </div>

      {/* ===== QUELLEN-FILTER (GETRENNT FÜR SCHRITTE & SCHLAF GEGEN DOPPELZÄHLUNG) ===== */}
      <div className="mt-2.5 space-y-2 rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2.5">
        <div>
          <p className="text-xs font-bold text-ink">
            Quellen-Filter (gegen Doppelzählung)
          </p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-ink-secondary">
            Wähle getrennt für Schritte und Schlaf genau eine App aus Health
            Connect, damit z. B. Mi Fitness und Google Fit nicht zusammenaddiert
            werden.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div>
            <label
              htmlFor="hc-steps-source"
              className="mb-1 block text-[10px] font-semibold text-ink-muted"
            >
              Schritte-Quelle
            </label>
            <select
              id="hc-steps-source"
              value={sourcePrefs.stepsSourcePackage ?? ''}
              onChange={(e) =>
                handleChangeSourcePref('stepsSourcePackage', e.target.value)
              }
              className="min-h-[40px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface px-2.5 text-xs font-semibold text-ink focus:border-[var(--color-accent-border)] focus:outline-none"
            >
              {buildSourceOptions(
                detectedSources.stepsSources,
                sourcePrefs.stepsSourcePackage
              ).map((opt) => (
                <option key={opt.value || 'all'} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="hc-sleep-source"
              className="mb-1 block text-[10px] font-semibold text-ink-muted"
            >
              Schlaf-Quelle
            </label>
            <select
              id="hc-sleep-source"
              value={sourcePrefs.sleepSourcePackage ?? ''}
              onChange={(e) =>
                handleChangeSourcePref('sleepSourcePackage', e.target.value)
              }
              className="min-h-[40px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface px-2.5 text-xs font-semibold text-ink focus:border-[var(--color-accent-border)] focus:outline-none"
            >
              {buildSourceOptions(
                detectedSources.sleepSources,
                sourcePrefs.sleepSourcePackage
              ).map((opt) => (
                <option key={opt.value || 'all'} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!snapshot?.isBrowserPreview && effectiveStatusCode === 'ready' && (
          <p className="border-t border-[var(--color-divider)] pt-2 text-[11px] leading-relaxed text-ink-muted">
            <strong className="text-ink-secondary">
              Erkannt in Health Connect (30 T.):
            </strong>{' '}
            Schritte:{' '}
            {detectedSources.stepsSources.length > 0
              ? detectedSources.stepsSources.map((s) => s.label).join(', ')
              : 'keine'}
            {' · '}Schlaf:{' '}
            {detectedSources.sleepSources.length > 0
              ? detectedSources.sleepSources.map((s) => s.label).join(', ')
              : 'keine'}
          </p>
        )}
      </div>

      {/* ===== STATUS-ANZEIGE ===== */}
      <div
        className={`mt-2.5 rounded-[var(--radius-control)] border bg-surface-elevated p-2.5 ${statusMeta.borderClass}`}
      >
        <div className="flex items-start gap-2">
          {statusMeta.icon}
          <div className="min-w-0 flex-1">
            <p className={`text-xs font-bold ${statusMeta.textClass}`}>
              {statusMeta.title}
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-ink-secondary tabular-nums">
              {statusMeta.detail}
            </p>
          </div>
        </div>

        {snapshot?.lastSyncedAtIso && effectiveStatusCode !== 'ready' && (
          <p className="mt-1.5 border-t border-[var(--color-divider)] pt-1.5 font-mono text-[11px] text-ink-muted tabular-nums">
            Letzter gespeicherter Sync: {formatTimestampDe(snapshot.lastSyncedAtIso)}
          </p>
        )}
      </div>

      {/* ===== BERECHTIGUNGEN (3 BASIS + 3 OPTIONAL INKL. ERNÄHRUNG) ===== */}
      <div className="mt-2.5 rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-ink">
            Health-Connect-Leserechte (nur lesen, lokal)
          </span>
          <button
            type="button"
            onClick={() => setShowPrivacyRationale((v) => !v)}
            className="inline-flex min-h-[32px] items-center gap-1 text-[11px] font-semibold text-accent-secondary hover:underline"
          >
            <ShieldCheck size={12} aria-hidden="true" />
            <span>Datenschutz</span>
          </button>
        </div>

        <ul className="mt-2 divide-y divide-[var(--color-divider)] text-xs">
          {HEALTH_CONNECT_PERMISSIONS.map((perm) => {
            const granted = grantedSet.has(perm.key);
            return (
              <li
                key={perm.key}
                className="flex items-center justify-between gap-2 py-1.5"
              >
                <div className="min-w-0">
                  <span className="font-medium text-ink">{perm.label}</span>
                  {perm.optional && (
                    <span className="ml-1.5 text-[10px] text-ink-muted">
                      (optional)
                    </span>
                  )}
                  <span className="block truncate text-[10px] text-ink-muted">
                    {perm.description}
                  </span>
                </div>
                <span
                  className={`shrink-0 font-mono text-[11px] font-semibold ${
                    granted ? 'text-accent' : 'text-ink-muted'
                  }`}
                >
                  {granted ? 'Erlaubt' : 'Offen'}
                </span>
              </li>
            );
          })}
        </ul>

        {snapshot &&
          !snapshot.isBrowserPreview &&
          (snapshot.missingCorePermissions.length > 0 ||
            snapshot.missingOptionalPermissions.length > 0) && (
            <button
              type="button"
              onClick={() => {
                const bridge = (
                  window as unknown as {
                    AndroidHealthConnect?: { requestPermissions?: () => void };
                  }
                ).AndroidHealthConnect;
                if (bridge?.requestPermissions) {
                  bridge.requestPermissions();
                  setNotice(
                    'Health-Connect-Rechte-Dialog geöffnet. Bitte dort auch „Körpergewicht“ (Withings-Waage) und „Ernährung“ freigeben.'
                  );
                } else {
                  triggerOpenHealthConnectSettings();
                }
              }}
              className="mt-2.5 flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-accent-border)] bg-accent-soft px-3 text-xs font-semibold text-accent transition-colors hover:bg-accent/20"
            >
              <ShieldCheck size={14} aria-hidden="true" />
              <span>Fehlende Health-Connect-Rechte jetzt freigeben</span>
            </button>
          )}

        {showPrivacyRationale && (
          <div className="mt-2 rounded-[var(--radius-sm)] border border-[var(--color-accent-border)] bg-oled p-2.5 text-[11px] leading-relaxed text-ink-secondary">
            <p className="font-semibold text-accent">
              100 % lokal ohne Internet-Berechtigung
            </p>
            <p className="mt-1">
              Alle aus Health Connect gelesenen Daten (Schritte, Schlaf,
              Trainings, gegessene Kalorien &amp; Makros, Ruhepuls &amp; HRV)
              bleiben ausschließlich in deiner lokalen SQLite-Datenbank. Manuell
              eingetragene Werte werden niemals überschrieben.
            </p>
          </div>
        )}
      </div>

      {/* Hinweis 30-Tage-Rückwirkung */}
      <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-muted">
        <Info size={13} className="mt-0.5 shrink-0 text-ink-muted" />
        <span>
          Health Connect liefert bis zu 30 Tage rückwirkend. Bei Ernährung werden
          ausschließlich gegessene Kalorien und Makros übernommen.
        </span>
      </p>

      {/* ===== HAUPT-AKTIONEN ===== */}
      <div className="mt-3 grid grid-cols-1 gap-2">
        <button
          type="button"
          disabled={syncing}
          onClick={() => void handleSyncNow(false)}
          className="flex min-h-[var(--spacing-touch-lg)] w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-accent px-4 text-sm font-bold text-ink-on-accent shadow-[var(--shadow-accent-cta)] transition-transform active:scale-[0.98] disabled:opacity-60"
        >
          <RefreshCw
            size={16}
            className={syncing ? 'animate-spin' : ''}
            aria-hidden="true"
          />
          <span>
            {syncing
              ? 'Synchronisiere Health Connect …'
              : effectiveStatusCode === 'permissions_missing'
                ? 'Berechtigungen anfordern'
                : sourceFilterDirty
                  ? 'Filter anwenden & neu synchronisieren'
                  : snapshot?.isBrowserPreview
                    ? 'Jetzt synchronisieren (Browser-Testdaten)'
                    : 'Jetzt synchronisieren'}
          </span>
        </button>

        {effectiveStatusCode === 'ready' && (
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleSyncNow(true)}
            className="flex min-h-[var(--spacing-touch)] w-full items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-3 text-xs font-semibold text-ink-secondary hover:border-[var(--color-accent-border)] hover:text-ink disabled:opacity-60"
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>Alte HC-Werte bereinigen &amp; mit Filter neu laden</span>
          </button>
        )}

        {effectiveStatusCode === 'ready' && (
          <div className="rounded-[var(--radius-control)] border border-hairline bg-surface-elevated">
            <button
              type="button"
              onClick={handleToggleRawInspector}
              className="flex min-h-[var(--spacing-touch)] w-full items-center justify-between gap-2 px-3 text-xs font-semibold text-ink-secondary hover:text-ink"
            >
              <span className="flex items-center gap-1.5">
                <Search size={13} aria-hidden="true" />
                <span>Health-Connect-Rohdaten prüfen (je App · 14 Tage)</span>
              </span>
              {showRawInspector ? (
                <ChevronUp size={14} aria-hidden="true" />
              ) : (
                <ChevronDown size={14} aria-hidden="true" />
              )}
            </button>

            {showRawInspector && (
              <div className="border-t border-[var(--color-divider)] p-2.5 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-ink-secondary">
                    Zeigt exakt, welche Zahlen jede App an Health Connect
                    geschrieben hat vs. was aktuell in deiner Datenbank steht.
                  </p>
                  <button
                    type="button"
                    disabled={inspectingRaw}
                    onClick={() => void handleInspectRawDays()}
                    className="shrink-0 rounded-[var(--radius-sm)] border border-hairline bg-surface px-2 py-1 text-[11px] font-semibold text-ink hover:border-[var(--color-accent-border)] disabled:opacity-60"
                  >
                    {inspectingRaw ? 'Prüfe …' : 'Neu laden'}
                  </button>
                </div>

                {!rawInspectionSupported ? (
                  <p className="mt-2 text-ink-muted">
                    Nur in der installierten Android-APK verfügbar.
                  </p>
                ) : inspectingRaw && rawInspectionDays === null ? (
                  <p className="mt-2 text-ink-muted">
                    Lese Health-Connect-Rohdaten pro App …
                  </p>
                ) : rawInspectionDays && rawInspectionDays.length > 0 ? (
                  <div className="mt-2.5 max-h-[340px] space-y-2 overflow-y-auto pr-0.5">
                    {rawInspectionDays
                      .filter(
                        (d) =>
                          d.apps.length > 0 ||
                          d.storedSteps !== null ||
                          d.storedSleepMinutes !== null
                      )
                      .map((day) => (
                        <div
                          key={day.dateIso}
                          className="rounded-[var(--radius-sm)] border border-hairline bg-surface p-2"
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-ink tabular-nums">
                              {formatIsoDateDe(day.dateIso)}
                            </span>
                            <span className="font-mono text-[10px] text-ink-muted tabular-nums">
                              HC Alle Apps: {formatStepsDe(day.allAppsSteps)}
                            </span>
                          </div>

                          <p className="mt-1 text-[11px] text-ink-secondary tabular-nums">
                            <strong className="text-ink">In App:</strong>{' '}
                            {day.storedSteps !== null
                              ? `${formatStepsDe(day.storedSteps)} Schr. (${formatSourceLabelDe(day.storedStepsSource)})`
                              : '–'}
                            {day.storedSleepMinutes !== null
                              ? ` · Schlaf ${formatMinutesDe(day.storedSleepMinutes)} (${formatSourceLabelDe(day.storedSleepSource)})`
                              : ''}
                          </p>

                          {day.apps.length > 0 ? (
                            <ul className="mt-1.5 space-y-1 border-t border-[var(--color-divider)] pt-1.5">
                              {day.apps.map((app) => {
                                const diffWarning =
                                  app.rawRecordCount > 0 &&
                                  app.aggregatedSteps !== app.rawStepsSum;
                                return (
                                  <li
                                    key={`${day.dateIso}-${app.packageName}`}
                                    className="font-mono text-[10px] leading-snug text-ink-secondary tabular-nums"
                                  >
                                    <span className="font-sans font-semibold text-ink">
                                      {app.label}:
                                    </span>{' '}
                                    {formatStepsDe(app.aggregatedSteps)} Schr.
                                    {app.rawRecordCount > 0 && (
                                      <span
                                        className={
                                          diffWarning
                                            ? ' text-score-2'
                                            : ' text-ink-muted'
                                        }
                                      >
                                        {' '}
                                        (Roh: {formatStepsDe(app.rawStepsSum)} ·{' '}
                                        {app.rawRecordCount} Bl.
                                        {app.firstStepTime && app.lastStepTime
                                          ? ` · ${app.firstStepTime}–${app.lastStepTime}`
                                          : ''}
                                        {app.zoneOffsets.length > 0
                                          ? ` · ${app.zoneOffsets.join('/')}`
                                          : ''}
                                        )
                                      </span>
                                    )}
                                    {app.sleepRecordCount > 0 && (
                                      <span className="text-ink-muted">
                                        {' '}
                                        · Schlaf {formatMinutesDe(app.sleepMinutes)}{' '}
                                        ({app.sleepRecordCount} Bl.)
                                      </span>
                                    )}
                                  </li>
                                );
                              })}
                            </ul>
                          ) : (
                            <p className="mt-1 text-[10px] text-ink-muted">
                              Keine Health-Connect-Einträge an diesem Tag.
                            </p>
                          )}
                        </div>
                      ))}
                  </div>
                ) : (
                  <p className="mt-2 text-ink-muted">
                    Keine Einträge in den letzten 14 Tagen gefunden.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={onOpenSettings}
          className="flex min-h-[var(--spacing-touch)] w-full items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-3 text-xs font-semibold text-ink-secondary hover:border-[var(--color-accent-border)] hover:text-ink"
        >
          <SlidersHorizontal size={14} aria-hidden="true" />
          <span>Cardio-Trainingstypen in Einstellungen konfigurieren</span>
        </button>
      </div>

      {notice && (
        <div
          role="status"
          className="mt-2.5 rounded-[var(--radius-sm)] border border-[var(--color-accent-border)] bg-accent-soft p-2.5 text-xs font-medium text-ink"
        >
          {notice}
        </div>
      )}

      {lastResult && (
        <p className="mt-2 font-mono text-[11px] text-ink-secondary tabular-nums">
          Lauf #{lastResult.batchId}: Schritte {lastResult.stepsDaysCount} ·
          Schlaf {lastResult.sleepDaysCount}
          {lastResult.weightDaysCount > 0
            ? ` · Gewicht ${lastResult.weightDaysCount}`
            : ''}{' '}
          · Ernährung {lastResult.nutritionDaysCount} · Trainings{' '}
          {lastResult.exerciseSessionsStored} ·{' '}
          {lastResult.protectedManualFields} manuell geschützt.
        </p>
      )}

      {snapshot?.isBrowserPreview && (
        <div className="mt-3 border-t border-[var(--color-divider)] pt-2.5">
          <p className="text-[10px] font-semibold tracking-wide text-ink-muted uppercase">
            Vorschau-Zustand (nur Browser-Emulator)
          </p>
          <div className="mt-1.5 grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'hc_missing', label: 'HC fehlt' },
                { id: 'permissions_missing', label: 'Rechte fehlen' },
                { id: 'ready', label: 'Letzter Sync' },
              ] as const
            ).map((opt) => {
              const active = effectiveStatusCode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPreviewOverride(opt.id)}
                  className={`min-h-[38px] rounded-[var(--radius-sm)] border px-2 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'border-accent-secondary bg-surface-pressed text-accent-secondary'
                      : 'border-hairline bg-oled text-ink-muted hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </AppCard>
  );
}
