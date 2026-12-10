import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Flame,
  Footprints,
  Moon,
} from 'lucide-react';
import { DailyTrackerView } from './daily/DailyTrackerView';
import { WeeklyOverviewView } from './daily/WeeklyOverviewView';
import { PWAInstallButton } from '../components/PWAInstallButton';
import {
  getDailyLogForDate,
  getDailyTrackerMeta,
  getLatestLoggedBodyweight,
  getProgramWeekReport,
  resetFieldToAutomatic,
  saveManualDailyPatch,
  type DailyManualPatch,
  type DailyTrackerMeta,
} from '../../data/daily/dailyRepository';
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
  onDataChanged: () => void;
}

type TrackerMode = 'day' | 'week';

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
  onDataChanged,
}: HeuteScreenProps) {
  const todayIso = getLocalTodayIso();
  const [mode, setMode] = useState<TrackerMode>('day');
  const [selectedDateIso, setSelectedDateIso] = useState<string>(todayIso);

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
  const [rotationDays, setRotationDays] = useState<RotationDayRecord[]>([]);
  const [hcStatus, setHcStatus] = useState<HealthConnectStatusSnapshot | null>(
    null
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadForDate = useCallback(async (targetIso: string) => {
    setError(null);
    try {
      const [trackerMeta, dayLog, plan, lastWeight, hcSnap] = await Promise.all([
        getDailyTrackerMeta(),
        getDailyLogForDate(targetIso),
        getActiveProgramPlan(),
        getLatestLoggedBodyweight(targetIso),
        getHealthConnectStatusSnapshot(),
      ]);
      const report = await getProgramWeekReport(
        targetIso,
        trackerMeta.programStartDate
      );
      setMeta(trackerMeta);
      setLog(dayLog);
      setWeekReport(report);
      setFallbackWeight(lastWeight);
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
        const refreshedWeek = await getProgramWeekReport(
          selectedDateIso,
          meta.programStartDate
        );
        setWeekReport(refreshedWeek);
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
  const weekHeading =
    currentWindow.weekNumber >= 1
      ? `Woche ${currentWindow.weekNumber} · ${meta.programName}`
      : meta.programName;
  const isToday = selectedDateIso === todayIso;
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

  return (
    <div className="flex min-h-full flex-col bg-oled pb-6">
      {/* ===== TAGESBILANZ HERO (OHNE DOPPELTE NAVIGATION) ===== */}
      <section className="hero-fluted-backdrop px-[var(--spacing-screen-x)] pt-3.5 pb-5">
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
        <div className="mt-4 flex items-center justify-between gap-2">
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
                onClick={() => setSelectedDateIso((d) => shiftIsoDate(d, 1))}
                aria-label="Nächster Tag"
                className="flex h-[34px] w-[34px] items-center justify-center rounded-[9px] text-white/80 transition-colors hover:bg-white/[0.12] hover:text-white"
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

        {/* Tagesbilanz: Gewicht + Gegessene Kalorien & Makros */}
        <div className="mt-4 rounded-[20px] bg-white/[0.06] p-3.5 ring-1 ring-white/[0.08]">
          {/* Zeile 1: Körpergewicht & Gegessene Kalorien */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="block text-[11px] font-medium text-ink-secondary">
                {mode === 'day'
                  ? isHeroWeightToday
                    ? `Gewicht${log.weighInTime ? ` · ${log.weighInTime}` : ''}`
                    : 'Letztes Gewicht'
                  : 'Ø Gewicht (Woche)'}
              </span>
              <p className="mt-1 font-display text-[28px] font-semibold leading-none tracking-tight text-white tabular-nums">
                {mode === 'week'
                  ? weekReport?.summary.avgBodyweightKg !== null &&
                    weekReport?.summary.avgBodyweightKg !== undefined
                    ? `${formatWeightDe(weekReport.summary.avgBodyweightKg)}`
                    : '–'
                  : heroWeight !== null
                    ? `${formatWeightDe(heroWeight)}`
                    : '–'}
                <span className="ml-1 text-sm font-medium text-ink-secondary">
                  kg
                </span>
              </p>
            </div>

            <div className="border-l border-white/10 pl-3">
              <span className="flex items-center gap-1 text-[11px] font-medium text-ink-secondary">
                <Flame size={12} className="text-[#F59E0B]" aria-hidden="true" />
                <span>
                  {mode === 'week' ? 'Ø Gegessen' : 'Gegessen'}
                </span>
              </span>
              <p className="mt-1 font-display text-[28px] font-semibold leading-none tracking-tight text-white tabular-nums">
                {shownKcal !== null ? shownKcal.toLocaleString('de-DE') : '–'}
                <span className="ml-1 text-sm font-medium text-ink-secondary">
                  kcal
                </span>
              </p>
            </div>
          </div>

          {/* Zeile 2: Gegessener Makro-Split (Eiweiß / Carbs / Fett) */}
          <div className="mt-3.5 border-t border-white/10 pt-3">
            <div className="grid grid-cols-3 gap-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#2F80ED]" />
                  <span className="text-[11px] text-ink-secondary">Eiweiß</span>
                </div>
                <p className="mt-0.5 font-mono text-sm font-bold text-white tabular-nums">
                  {shownProtein !== null ? `${Math.round(shownProtein)} g` : '– g'}
                  {macroShares && (
                    <span className="ml-1 text-[10px] font-medium text-ink-muted">
                      {macroShares.proteinPct}%
                    </span>
                  )}
                </p>
              </div>

              <div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#34D399]" />
                  <span className="text-[11px] text-ink-secondary">Carbs</span>
                </div>
                <p className="mt-0.5 font-mono text-sm font-bold text-white tabular-nums">
                  {shownCarbs !== null ? `${Math.round(shownCarbs)} g` : '– g'}
                  {macroShares && (
                    <span className="ml-1 text-[10px] font-medium text-ink-muted">
                      {macroShares.carbsPct}%
                    </span>
                  )}
                </p>
              </div>

              <div>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
                  <span className="text-[11px] text-ink-secondary">Fett</span>
                </div>
                <p className="mt-0.5 font-mono text-sm font-bold text-white tabular-nums">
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
          </div>
        </div>

        {/* Kompakte 3er-Kachelreihe: Schritte · Schlaf · HRV */}
        <div className="mt-2.5 grid grid-cols-3 gap-2">
          <div className="rounded-[16px] bg-white/[0.06] px-3 py-2.5 ring-1 ring-white/[0.06]">
            <div className="flex items-center gap-1.5 text-[11px] text-ink-secondary">
              <Footprints size={13} className="text-[#60A5FA]" aria-hidden="true" />
              <span>{mode === 'week' ? 'Ø Schritte' : 'Schritte'}</span>
            </div>
            <p className="mt-1 font-mono text-base font-bold text-white tabular-nums">
              {shownSteps !== null ? shownSteps.toLocaleString('de-DE') : '–'}
            </p>
          </div>

          <div className="rounded-[16px] bg-white/[0.06] px-3 py-2.5 ring-1 ring-white/[0.06]">
            <div className="flex items-center gap-1.5 text-[11px] text-ink-secondary">
              <Moon size={13} className="text-[#A78BFA]" aria-hidden="true" />
              <span>{mode === 'week' ? 'Ø Schlaf' : 'Schlaf'}</span>
            </div>
            <p className="mt-1 font-mono text-base font-bold text-white tabular-nums">
              {shownSleep !== null ? formatDurationMinutesHhMm(shownSleep) : '–'}
            </p>
          </div>

          <div className="rounded-[16px] bg-white/[0.06] px-3 py-2.5 ring-1 ring-white/[0.06]">
            <div className="flex items-center gap-1.5 text-[11px] text-ink-secondary">
              <Activity size={13} className="text-[#34D399]" aria-hidden="true" />
              <span>{mode === 'week' ? 'Ø HRV' : 'HRV'}</span>
            </div>
            <p className="mt-1 font-mono text-base font-bold text-white tabular-nums">
              {shownHrv !== null ? `${Math.round(shownHrv)} ms` : '–'}
            </p>
          </div>
        </div>
      </section>

      {/* ===== HAUPTINHALT: TAGESANSICHT ODER WOCHE FR–DO ===== */}
      <div className="flex flex-col gap-3 px-[var(--spacing-screen-x)] pt-1">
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
              setSelectedDateIso((d) => shiftIsoDate(d, deltaWeeks * 7))
            }
            onJumpToCurrentWeek={() => setSelectedDateIso(todayIso)}
            onSelectDay={(isoDate) => {
              setSelectedDateIso(isoDate);
              setMode('day');
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
