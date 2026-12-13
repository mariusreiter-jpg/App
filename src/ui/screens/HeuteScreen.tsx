import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Download,
  Flame,
  Footprints,
  HardDrive,
  Moon,
  X,
} from 'lucide-react';
import { DailyTrackerView } from './daily/DailyTrackerView';
import { WeeklyOverviewView } from './daily/WeeklyOverviewView';
import {
  MetricWeekDetailSheet,
  type MetricWeekKind,
} from './daily/MetricWeekDetailSheet';
import { PWAInstallButton } from '../components/PWAInstallButton';
import {
  getDailyLogForDate,
  getDailyTrackerMeta,
  getLatestLoggedBodyweight,
  getOldestUserDataDateIso,
  getProgramWeekReport,
  getRollingWeightTrend,
  resetFieldToAutomatic,
  saveManualDailyPatch,
  type DailyManualPatch,
  type DailyTrackerMeta,
  type RollingWeightTrend,
} from '../../data/daily/dailyRepository';
import {
  exportDatabaseBackup,
  getBackupReminderStatus,
  snoozeBackupReminder,
  type BackupReminderStatus,
} from '../../data/backup/backupRepository';
import {
  createEmptyDailyLog,
  type AutoCapableDailyFieldKey,
  type DailyLogRecord,
} from '../../data/daily/types';
import {
  getHealthConnectStatusSnapshot,
  type HealthConnectStatusSnapshot,
} from '../../data/healthconnect/healthConnectRepository';
import {
  getProgramWeekWindow,
  shiftIsoDate,
  type ProgramWeekReport,
} from '../../data/daily/weekAggregator';
import {
  getActiveProgramPlan,
  getLocalTodayIso,
} from '../../data/workout/workoutRepository';
import type { RotationDayRecord } from '../../data/workout/types';
import {
  formatDecimalDe,
  formatDurationMinutesHhMm,
  formatIsoDateDe,
  formatWeekdayLongDe,
  formatWeightDe,
} from '../format/deFormat';

interface HeuteScreenProps {
  refreshTick?: number;
  selectedRotationDayLabel: string | null;
  onSelectRotationDayLabel: (label: string) => void;
  onStartWorkout: () => void;
  onOpenVerlauf: () => void;
  onOpenImportSync: () => void;
  onOpenSettings?: () => void;
  onDataChanged: () => void;
}

type TrackerMode = 'day' | 'week';
type MacroLabelLang = 'de' | 'en';

const MACRO_LANG_STORAGE_KEY = 'eisen_macro_label_lang';

function readStoredMacroLang(): MacroLabelLang {
  try {
    return localStorage.getItem(MACRO_LANG_STORAGE_KEY) === 'en' ? 'en' : 'de';
  } catch {
    return 'de';
  }
}

function formatSyncBadge(
  hcLastSyncedAt: string | null,
  hcStatus: HealthConnectStatusSnapshot | null
): { label: string; dotClass: string } {
  const ts = hcLastSyncedAt ?? hcStatus?.lastSyncedAtIso ?? null;
  if (ts) {
    const match = ts.match(/T(\d{2}:\d{2})/);
    return {
      label: match ? `HC ${match[1]}` : 'HC aktiv',
      dotClass: 'bg-accent-secondary',
    };
  }
  if (hcStatus?.statusCode === 'permissions_missing') {
    return {
      label: 'HC Rechte',
      dotClass: 'bg-accent-tertiary',
    };
  }
  if (
    hcStatus?.statusCode === 'hc_missing' ||
    hcStatus?.statusCode === 'hc_update_required'
  ) {
    return {
      label: hcStatus.isBrowserPreview ? 'Offline' : 'HC fehlt',
      dotClass: 'bg-ink-muted',
    };
  }
  return {
    label: 'HC bereit',
    dotClass: 'bg-accent-secondary',
  };
}

function computeMacroShares(
  proteinG: number | null,
  carbsG: number | null,
  fatG: number | null
): { proteinPct: number; carbsPct: number; fatPct: number } | null {
  const p = proteinG !== null && proteinG > 0 ? proteinG * 4 : 0;
  const c = carbsG !== null && carbsG > 0 ? carbsG * 4 : 0;
  const f = fatG !== null && fatG > 0 ? fatG * 9 : 0;
  const total = p + c + f;
  if (total <= 0) return null;
  const proteinPct = Math.round((p / total) * 100);
  const carbsPct = Math.round((c / total) * 100);
  const fatPct = Math.max(0, 100 - proteinPct - carbsPct);
  return { proteinPct, carbsPct, fatPct };
}

/**
 * Clean-Dark-Startscreen ohne doppelte Navigationsbuttons:
 * - Kompakte Tagesbilanz im Hero: Körpergewicht, gegessene Kalorien & Makro-Verteilung
 *   (strikt gegessen, kein Bedarf!), Schritte, Schlaf & HRV
 * - Kompakter Umschalter Tag | Woche (Fr–Do)
 */
export function HeuteScreen({
  refreshTick = 0,
  selectedRotationDayLabel,
  onSelectRotationDayLabel,
  onStartWorkout,
  onOpenImportSync,
  onOpenSettings,
  onDataChanged,
}: HeuteScreenProps) {
  const todayIso = getLocalTodayIso();
  const [mode, setMode] = useState<TrackerMode>('day');
  const [selectedDateIso, setSelectedDateIso] = useState<string>(todayIso);
  const [activeMetricSheet, setActiveMetricSheet] =
    useState<MetricWeekKind | null>(null);
  const [macroLang, setMacroLang] = useState<MacroLabelLang>(() =>
    readStoredMacroLang()
  );

  const toggleMacroLang = useCallback(() => {
    setMacroLang((prev) => {
      const next: MacroLabelLang = prev === 'de' ? 'en' : 'de';
      try {
        localStorage.setItem(MACRO_LANG_STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const [meta, setMeta] = useState<DailyTrackerMeta>({
    programName: 'Diät',
    programStartDate: '2026-05-15',
    glucoseUnit: 'mmol/L',
  });
  const [log, setLog] = useState<DailyLogRecord>(() =>
    createEmptyDailyLog(todayIso)
  );
  const [weekReport, setWeekReport] = useState<ProgramWeekReport | null>(null);
  const [fallbackWeight, setFallbackWeight] = useState<number | null>(null);
  const [weightTrend, setWeightTrend] = useState<RollingWeightTrend | null>(
    null
  );
  const [backupReminder, setBackupReminder] =
    useState<BackupReminderStatus | null>(null);
  const [quickBackupRunning, setQuickBackupRunning] = useState(false);
  const [quickBackupFeedback, setQuickBackupFeedback] = useState<string | null>(
    null
  );
  const [rotationDays, setRotationDays] = useState<RotationDayRecord[]>([]);
  const [hcStatus, setHcStatus] = useState<HealthConnectStatusSnapshot | null>(
    null
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadForDate = useCallback(async (targetIso: string) => {
    setError(null);
    try {
      const [
        trackerMeta,
        dayLog,
        plan,
        lastWeight,
        hcSnap,
        trend,
        oldestDataDate,
      ] = await Promise.all([
        getDailyTrackerMeta(),
        getDailyLogForDate(targetIso),
        getActiveProgramPlan(),
        getLatestLoggedBodyweight(targetIso),
        getHealthConnectStatusSnapshot(),
        getRollingWeightTrend(targetIso),
        getOldestUserDataDateIso(),
      ]);
      const report = await getProgramWeekReport(
        targetIso,
        trackerMeta.programStartDate
      );
      setMeta(trackerMeta);
      setLog(dayLog);
      setWeekReport(report);
      setFallbackWeight(lastWeight);
      setWeightTrend(trend);
      setBackupReminder(getBackupReminderStatus(oldestDataDate));
      setRotationDays(plan.rotationDays);
      setHcStatus(hcSnap);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Fehler beim Laden des täglichen Trackers.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadForDate(selectedDateIso);
  }, [loadForDate, selectedDateIso, refreshTick]);

  const handleSavePatch = useCallback(
    async (patch: DailyManualPatch) => {
      try {
        const updated = await saveManualDailyPatch(selectedDateIso, patch);
        setLog(updated);
        const [refreshedWeek, refreshedTrend] = await Promise.all([
          getProgramWeekReport(selectedDateIso, meta.programStartDate),
          patch.bodyweightKg !== undefined
            ? getRollingWeightTrend(selectedDateIso)
            : Promise.resolve(null),
        ]);
        setWeekReport(refreshedWeek);
        if (refreshedTrend) {
          setWeightTrend(refreshedTrend);
        }
        if (patch.bodyweightKg !== undefined && patch.bodyweightKg !== null) {
          setFallbackWeight(patch.bodyweightKg);
        }
        onDataChanged();
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Wert konnte nicht gespeichert werden.'
        );
      }
    },
    [meta.programStartDate, onDataChanged, selectedDateIso]
  );

  const handleQuickBackup = useCallback(async () => {
    setQuickBackupRunning(true);
    setQuickBackupFeedback(null);
    try {
      await exportDatabaseBackup();
      setBackupReminder((prev) =>
        prev
          ? {
              ...prev,
              shouldRemind: false,
              daysSinceLastBackup: 0,
              neverBackedUp: false,
              lastBackupIso: new Date().toISOString(),
            }
          : null
      );
      setQuickBackupFeedback('Lokales Backup erstellt.');
      window.setTimeout(() => setQuickBackupFeedback(null), 4000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg !== 'Teilen abgebrochen.') {
        setQuickBackupFeedback(
          msg || 'Backup konnte nicht gestartet werden.'
        );
      }
    } finally {
      setQuickBackupRunning(false);
    }
  }, []);

  const handleDismissBackupReminder = useCallback(() => {
    snoozeBackupReminder(3);
    setBackupReminder((prev) =>
      prev ? { ...prev, shouldRemind: false } : null
    );
  }, []);

  const handleResetToAuto = useCallback(
    async (field: AutoCapableDailyFieldKey) => {
      try {
        const updated = await resetFieldToAutomatic(selectedDateIso, field);
        setLog(updated);
        const refreshedWeek = await getProgramWeekReport(
          selectedDateIso,
          meta.programStartDate
        );
        setWeekReport(refreshedWeek);
        onDataChanged();
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Feld konnte nicht auf automatisch zurückgesetzt werden.'
        );
      }
    },
    [meta.programStartDate, onDataChanged, selectedDateIso]
  );

  const currentWindow = getProgramWeekWindow(
    meta.programStartDate,
    selectedDateIso
  );
  const weekHeading = `KW ${currentWindow.weekNumber} · ${meta.programName}`;
  const isToday = selectedDateIso === todayIso;
  const canGoNextDay = selectedDateIso < todayIso;
  const syncBadge = formatSyncBadge(log.hcLastSyncedAt, hcStatus);

  const heroWeight = log.bodyweightKg ?? fallbackWeight;
  const isHeroWeightToday = log.bodyweightKg !== null;

  // Strikte Anzeige ausschließlich gegessener Kalorien & Makros (Tageswerte oder Ø Woche)
  const shownKcal =
    mode === 'week' ? weekReport?.summary.avgCaloriesKcal ?? null : log.caloriesKcal;
  const shownProtein =
    mode === 'week' ? weekReport?.summary.avgProteinG ?? null : log.proteinG;
  const shownCarbs =
    mode === 'week' ? weekReport?.summary.avgCarbsG ?? null : log.carbsG;
  const shownFat =
    mode === 'week' ? weekReport?.summary.avgFatG ?? null : log.fatG;
  const macroShares = computeMacroShares(shownProtein, shownCarbs, shownFat);

  const shownSteps =
    mode === 'week' ? weekReport?.summary.avgSteps ?? null : log.steps;
  const shownSleep =
    mode === 'week'
      ? weekReport?.summary.avgSleepDurationMinutes ?? null
      : log.sleepDurationMinutes;
  const shownHrv =
    mode === 'week' ? weekReport?.summary.avgHrvMs ?? null : log.hrvMs;

  const macroLabels =
    macroLang === 'de'
      ? { protein: 'Eiweiß', carbs: 'Kohlenhydrate', fat: 'Fett' }
      : { protein: 'Proteins', carbs: 'Carbs', fat: 'Fats' };

  return (
    <div className="flex min-h-full flex-col bg-transparent pb-6">
      {/* ===== OBERER KOPF (PROGRAMM, SYNC & TAG/WOCHE) ===== */}
      <section className="hero-fluted-backdrop px-[var(--spacing-screen-x)] pt-3.5 pb-2.5">
        {/* Obere Leiste: Programm/Datum + Sync-Status */}
        <header className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.12] text-xs font-semibold tracking-wide text-white"
            >
              MR
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-white/90">
                {weekHeading}
              </p>
              <p className="truncate text-[11px] text-ink-secondary tabular-nums">
                {formatWeekdayLongDe(selectedDateIso)}, {formatIsoDateDe(selectedDateIso)}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <PWAInstallButton variant="compact" />
            <button
              type="button"
              onClick={onOpenImportSync}
              aria-label="Sync-Status öffnen"
              className="flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full bg-white/[0.10] px-3 text-[11px] font-medium text-white/90 backdrop-blur-xs transition-colors hover:bg-white/[0.16]"
            >
              <span className={`h-1.5 w-1.5 rounded-full ${syncBadge.dotClass}`} />
              <span className="tabular-nums">{syncBadge.label}</span>
            </button>
          </div>
        </header>

        {/* Kompakte Zeile: Tag/Woche-Umschalter + Datumswechsel */}
        <div className="mt-3.5 flex items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Ansicht wählen"
            className="inline-flex rounded-[12px] bg-white/[0.08] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'day'}
              onClick={() => setMode('day')}
              className={`min-h-[34px] rounded-[9px] px-3.5 text-xs font-semibold transition-colors ${
                mode === 'day'
                  ? 'bg-accent text-white'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              Tag
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'week'}
              onClick={() => setMode('week')}
              className={`min-h-[34px] rounded-[9px] px-3.5 text-xs font-semibold transition-colors ${
                mode === 'week'
                  ? 'bg-accent text-white'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              Woche
            </button>
          </div>

          {mode === 'day' ? (
            <div className="inline-flex items-center gap-0.5 rounded-[12px] bg-white/[0.08] p-1">
              <button
                type="button"
                onClick={() => setSelectedDateIso((d) => shiftIsoDate(d, -1))}
                aria-label="Vorheriger Tag"
                className="flex h-[34px] w-[34px] items-center justify-center rounded-[9px] text-white/80 transition-colors hover:bg-white/[0.12] hover:text-white"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={() => setSelectedDateIso(todayIso)}
                className="px-2.5 text-xs font-semibold text-white tabular-nums"
              >
                {isToday ? 'Heute' : formatIsoDateDe(selectedDateIso)}
              </button>
              <button
                type="button"
                disabled={!canGoNextDay}
                onClick={() =>
                  setSelectedDateIso((d) => {
                    const next = shiftIsoDate(d, 1);
                    return next > todayIso ? todayIso : next;
                  })
                }
                aria-label="Nächster Tag"
                className="flex h-[34px] w-[34px] items-center justify-center rounded-[9px] text-white/80 transition-colors hover:bg-white/[0.12] hover:text-white disabled:pointer-events-none disabled:opacity-30"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          ) : (
            <span className="text-xs font-medium text-ink-secondary tabular-nums">
              {formatIsoDateDe(currentWindow.startDateIso)} –{' '}
              {formatIsoDateDe(currentWindow.endDateIso)}
            </span>
          )}
        </div>
      </section>

      {/* ===== FEST OBEN ANGEPINNTE TAGESBILANZ: GEWICHT + GEGESSENE KALORIEN & MAKROS ===== */}
      <div className="sticky top-0 z-20 bg-black/82 px-[var(--spacing-screen-x)] pt-1.5 pb-2.5 backdrop-blur-md">
        <div className="rounded-[20px] bg-white/[0.06] p-3.5 ring-1 ring-white/[0.09] tablet-land:grid tablet-land:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] tablet-land:items-center tablet-land:gap-4 tablet-land:py-2.5">
          {/* Zeile 1: Körpergewicht & Gegessene Kalorien */}
          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <span className="block truncate text-[11px] font-medium text-ink-secondary">
                {mode === 'day'
                  ? isHeroWeightToday
                    ? `Gewicht${log.weighInTime ? ` · ${log.weighInTime}` : ''}`
                    : 'Letztes Gewicht'
                  : 'Ø Gewicht (Woche)'}
              </span>
              <p className="mt-1 flex items-baseline gap-1 whitespace-nowrap font-display text-[23px] font-semibold leading-none tracking-tight text-white tabular-nums sm:text-[28px]">
                <span>
                  {mode === 'week'
                    ? weekReport?.summary.avgBodyweightKg !== null &&
                      weekReport?.summary.avgBodyweightKg !== undefined
                      ? `${formatWeightDe(weekReport.summary.avgBodyweightKg)}`
                      : '–'
                    : heroWeight !== null
                      ? `${formatWeightDe(heroWeight)}`
                      : '–'}
                </span>
                <span className="text-xs font-medium text-ink-secondary sm:text-sm">
                  kg
                </span>
              </p>
              {weightTrend && weightTrend.avg7dKg !== null && (
                <p className="mt-1 flex items-center gap-1 truncate font-mono text-[10px] text-ink-secondary tabular-nums sm:text-[11px]">
                  <span className="truncate">
                    7T Ø {formatWeightDe(weightTrend.avg7dKg)}
                  </span>
                  {weightTrend.deltaVsPrev7dKg !== null && (
                    <span
                      className={`shrink-0 font-semibold ${
                        weightTrend.deltaVsPrev7dKg < 0
                          ? 'text-accent-secondary'
                          : weightTrend.deltaVsPrev7dKg > 0
                            ? 'text-[#60A5FA]'
                            : 'text-ink-muted'
                      }`}
                    >
                      {weightTrend.deltaVsPrev7dKg > 0
                        ? `↑+${formatDecimalDe(weightTrend.deltaVsPrev7dKg, 1)}`
                        : weightTrend.deltaVsPrev7dKg < 0
                          ? `↓${formatDecimalDe(weightTrend.deltaVsPrev7dKg, 1)}`
                          : '→0,0'}
                    </span>
                  )}
                </p>
              )}
            </div>

            <div className="min-w-0 border-l border-white/10 pl-3">
              <span className="flex items-center gap-1 truncate text-[11px] font-medium text-ink-secondary">
                <Flame size={12} className="shrink-0 text-[#F59E0B]" aria-hidden="true" />
                <span className="truncate">
                  {mode === 'week' ? 'Ø Gegessen' : 'Gegessen'}
                </span>
              </span>
              <p className="mt-1 flex items-baseline gap-1 whitespace-nowrap font-display text-[23px] font-semibold leading-none tracking-tight text-white tabular-nums sm:text-[28px]">
                <span>
                  {shownKcal !== null ? shownKcal.toLocaleString('de-DE') : '–'}
                </span>
                <span className="text-xs font-medium text-ink-secondary sm:text-sm">
                  kcal
                </span>
              </p>
            </div>
          </div>

          {/* Zeile 2: Gegessener Makro-Split (Antippen wechselt Deutsch <-> Englisch) */}
          <button
            type="button"
            onClick={toggleMacroLang}
            aria-label={
              macroLang === 'de'
                ? 'Makro-Bezeichnungen auf Englisch wechseln (Proteins, Carbs, Fats)'
                : 'Makro-Bezeichnungen auf Deutsch wechseln (Eiweiß, Kohlenhydrate, Fett)'
            }
            className="mt-3 block w-full rounded-[12px] border-t border-white/10 pt-2.5 text-left transition-opacity active:opacity-80 tablet-land:mt-0 tablet-land:rounded-none tablet-land:border-t-0 tablet-land:border-l tablet-land:pt-0 tablet-land:pl-4"
          >
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1fr)] gap-1.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#2F80ED]" />
                  <span className="truncate text-[10px] text-ink-secondary sm:text-[11px]">
                    {macroLabels.protein}
                  </span>
                </div>
                <p className="mt-0.5 font-mono text-xs font-bold text-white tabular-nums sm:text-sm">
                  {shownProtein !== null ? `${Math.round(shownProtein)} g` : '– g'}
                  {macroShares && (
                    <span className="ml-1 text-[10px] font-medium text-ink-muted">
                      {macroShares.proteinPct}%
                    </span>
                  )}
                </p>
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#34D399]" />
                  <span className="truncate text-[10px] text-ink-secondary sm:text-[11px]">
                    {macroLabels.carbs}
                  </span>
                </div>
                <p className="mt-0.5 font-mono text-xs font-bold text-white tabular-nums sm:text-sm">
                  {shownCarbs !== null ? `${Math.round(shownCarbs)} g` : '– g'}
                  {macroShares && (
                    <span className="ml-1 text-[10px] font-medium text-ink-muted">
                      {macroShares.carbsPct}%
                    </span>
                  )}
                </p>
              </div>

              <div className="min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <div className="flex min-w-0 items-center gap-1">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#F59E0B]" />
                    <span className="truncate text-[10px] text-ink-secondary sm:text-[11px]">
                      {macroLabels.fat}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[9px] font-semibold text-white/35 uppercase">
                    {macroLang}
                  </span>
                </div>
                <p className="mt-0.5 font-mono text-xs font-bold text-white tabular-nums sm:text-sm">
                  {shownFat !== null ? `${Math.round(shownFat)} g` : '– g'}
                  {macroShares && (
                    <span className="ml-1 text-[10px] font-medium text-ink-muted">
                      {macroShares.fatPct}%
                    </span>
                  )}
                </p>
              </div>
            </div>

            {/* Proportionaler Balken aus den tatsächlich gegessenen Makros */}
            <div
              aria-label="Makronährstoff-Verteilung der gegessenen Kalorien"
              className="mt-2.5 flex h-2 w-full overflow-hidden rounded-full bg-white/10"
            >
              {macroShares ? (
                <>
                  <div
                    style={{ width: `${macroShares.proteinPct}%` }}
                    className="h-full bg-[#2F80ED] transition-all duration-300"
                  />
                  <div
                    style={{ width: `${macroShares.carbsPct}%` }}
                    className="h-full bg-[#34D399] transition-all duration-300"
                  />
                  <div
                    style={{ width: `${macroShares.fatPct}%` }}
                    className="h-full bg-[#F59E0B] transition-all duration-300"
                  />
                </>
              ) : (
                <div className="h-full w-full bg-white/5" />
              )}
            </div>
          </button>
        </div>
      </div>

      {/* Kompakte 3er-Kachelreihe: Schritte · Schlaf · HRV (antippbar -> KW-Detailansicht) */}
      <div className="px-[var(--spacing-screen-x)] pb-3">
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setActiveMetricSheet('steps')}
            aria-label="Schritte Wochenübersicht öffnen"
            className="rounded-[16px] bg-white/[0.06] px-3 py-2.5 text-left ring-1 ring-white/[0.06] transition-all hover:bg-white/[0.10] active:scale-[0.98]"
          >
            <div className="flex items-center gap-1.5 text-[11px] text-ink-secondary">
              <Footprints size={13} className="shrink-0 text-[#60A5FA]" aria-hidden="true" />
              <span className="truncate">{mode === 'week' ? 'Ø Schritte' : 'Schritte'}</span>
              <ChevronRight size={12} className="ml-auto shrink-0 text-white/35" aria-hidden="true" />
            </div>
            <p className="mt-1 font-mono text-base font-bold text-white tabular-nums">
              {shownSteps !== null ? shownSteps.toLocaleString('de-DE') : '–'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveMetricSheet('sleep')}
            aria-label="Schlaf Wochenübersicht öffnen"
            className="rounded-[16px] bg-white/[0.06] px-3 py-2.5 text-left ring-1 ring-white/[0.06] transition-all hover:bg-white/[0.10] active:scale-[0.98]"
          >
            <div className="flex items-center gap-1.5 text-[11px] text-ink-secondary">
              <Moon size={13} className="shrink-0 text-[#A78BFA]" aria-hidden="true" />
              <span className="truncate">{mode === 'week' ? 'Ø Schlaf' : 'Schlaf'}</span>
              <ChevronRight size={12} className="ml-auto shrink-0 text-white/35" aria-hidden="true" />
            </div>
            <p className="mt-1 font-mono text-base font-bold text-white tabular-nums">
              {shownSleep !== null ? formatDurationMinutesHhMm(shownSleep) : '–'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveMetricSheet('hrv')}
            aria-label="HRV Wochenübersicht öffnen"
            className="rounded-[16px] bg-white/[0.06] px-3 py-2.5 text-left ring-1 ring-white/[0.06] transition-all hover:bg-white/[0.10] active:scale-[0.98]"
          >
            <div className="flex items-center gap-1.5 text-[11px] text-ink-secondary">
              <Activity size={13} className="shrink-0 text-[#34D399]" aria-hidden="true" />
              <span className="truncate">{mode === 'week' ? 'Ø HRV' : 'HRV'}</span>
              <ChevronRight size={12} className="ml-auto shrink-0 text-white/35" aria-hidden="true" />
            </div>
            <p className="mt-1 font-mono text-base font-bold text-white tabular-nums">
              {shownHrv !== null ? `${Math.round(shownHrv)} ms` : '–'}
            </p>
          </button>
        </div>
      </div>

      {/* ===== HAUPTINHALT: TAGESANSICHT ODER KALENDERWOCHE MO–SO ===== */}
      <div className="flex flex-col gap-3 px-[var(--spacing-screen-x)] pt-1">
        {backupReminder?.shouldRemind && (
          <div
            role="status"
            className="flex items-center justify-between gap-2 rounded-[16px] border border-amber-400/25 bg-amber-400/[0.07] px-3 py-2"
          >
            <div className="flex min-w-0 items-center gap-2">
              <HardDrive
                size={15}
                className="shrink-0 text-amber-300"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-white">
                  {backupReminder.neverBackedUp
                    ? 'Noch kein lokales Backup'
                    : `Letztes Backup vor ${backupReminder.daysSinceLastBackup} Tagen`}
                </p>
                <p className="truncate text-[10px] text-ink-secondary">
                  Alle Daten liegen lokal auf diesem Gerät.
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                disabled={quickBackupRunning}
                onClick={() => void handleQuickBackup()}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-[9px] bg-accent px-2.5 text-[11px] font-semibold text-white transition-opacity active:opacity-80 disabled:opacity-50"
              >
                <Download size={12} aria-hidden="true" />
                <span>{quickBackupRunning ? 'Sichere…' : 'Sichern'}</span>
              </button>
              <button
                type="button"
                onClick={handleDismissBackupReminder}
                aria-label="Backup-Hinweis 3 Tage ausblenden"
                className="flex h-7 w-7 items-center justify-center rounded-[8px] text-ink-muted transition-colors hover:bg-white/[0.08] hover:text-white"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        {quickBackupFeedback && (
          <div
            role="status"
            className="flex items-center justify-between gap-2 rounded-[14px] border border-[var(--color-accent-border)] bg-accent-soft px-3 py-2 text-xs font-medium text-ink"
          >
            <span className="truncate">{quickBackupFeedback}</span>
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="shrink-0 text-[11px] font-semibold text-accent underline"
              >
                Backup
              </button>
            )}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-[var(--radius-control)] border border-score-1/40 bg-score-1/10 p-3 text-xs font-medium text-score-1"
          >
            {error}
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            <div className="h-28 animate-pulse rounded-[var(--radius-card)] bg-surface" />
            <div className="h-40 animate-pulse rounded-[var(--radius-card)] bg-surface" />
          </div>
        ) : mode === 'day' ? (
          <DailyTrackerView
            log={log}
            glucoseUnit={meta.glucoseUnit}
            fallbackBodyweightKg={fallbackWeight}
            rotationDays={rotationDays}
            selectedRotationDayLabel={selectedRotationDayLabel}
            onSelectRotationDayLabel={onSelectRotationDayLabel}
            onStartWorkout={onStartWorkout}
            onSavePatch={handleSavePatch}
            onResetToAuto={handleResetToAuto}
          />
        ) : weekReport ? (
          <WeeklyOverviewView
            report={weekReport}
            programName={meta.programName}
            glucoseUnit={meta.glucoseUnit}
            todayIso={todayIso}
            selectedDateIso={selectedDateIso}
            onShiftWeek={(deltaWeeks) =>
              setSelectedDateIso((d) => {
                const target = shiftIsoDate(d, deltaWeeks * 7);
                return target > todayIso ? todayIso : target;
              })
            }
            onJumpToCurrentWeek={() => setSelectedDateIso(todayIso)}
            onSelectDay={(isoDate) => {
              if (isoDate > todayIso) return;
              setSelectedDateIso(isoDate);
              setMode('day');
            }}
          />
        ) : null}
      </div>

      {activeMetricSheet && (
        <MetricWeekDetailSheet
          metric={activeMetricSheet}
          initialDateIso={selectedDateIso}
          todayIso={todayIso}
          programStartDate={meta.programStartDate}
          onClose={() => setActiveMetricSheet(null)}
          onJumpToDate={(isoDate) => {
            if (isoDate > todayIso) return;
            setSelectedDateIso(isoDate);
            setMode('day');
          }}
        />
      )}
    </div>
  );
}
