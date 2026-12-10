import { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  ListChecks,
  RefreshCw,
  TrendingUp,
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

/**
 * Clean-Dark-Startscreen (inspiriert vom C24-Home-Layout):
 * - Subtil geriffelter dunkler Hero mit Körpergewicht, Programmwoche & Datumswähler
 * - 4 runde Schnellaktions-Kacheln (Training, Woche/Tag, Verlauf, Sync)
 * - Darunter die vollständige Tagesansicht (alle 5 Abschnitte) oder Woche Fr–Do
 */
export function HeuteScreen({
  selectedRotationDayLabel,
  onSelectRotationDayLabel,
  onStartWorkout,
  onOpenVerlauf,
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
  }, [loadForDate, selectedDateIso]);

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

  return (
    <div className="flex min-h-full flex-col bg-oled pb-6">
      {/* ===== RUHIGER FLUTED-DARK HERO (C24-INSPIRIERT) ===== */}
      <section className="hero-fluted-backdrop px-[var(--spacing-screen-x)] pt-3.5 pb-5">
        {/* Obere Leiste: Profil-Initialen · Woche · Sync-Chip */}
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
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

        {/* Zentrierte Hauptmetrik */}
        <div className="mt-5 flex flex-col items-center text-center">
          <span className="text-xs font-medium text-ink-secondary">
            {mode === 'day'
              ? isHeroWeightToday
                ? `Gewicht${log.weighInTime ? ` · ${log.weighInTime} Uhr` : ''}`
                : 'Letztes Gewicht'
              : 'Woche Fr–Do · Durchschnitt'}
          </span>

          <h1 className="mt-1 font-display text-[36px] font-semibold leading-none tracking-tight text-white tabular-nums">
            {mode === 'week'
              ? weekReport?.summary.avgBodyweightKg !== null &&
                weekReport?.summary.avgBodyweightKg !== undefined
                ? `${formatWeightDe(weekReport.summary.avgBodyweightKg)} kg`
                : '– kg'
              : heroWeight !== null
                ? `${formatWeightDe(heroWeight)} kg`
                : '– kg'}
          </h1>

          {/* Kompakte 3er-Kennzahlenzeile (unboxed, clean) */}
          <div className="mt-2.5 flex items-center justify-center gap-3 text-xs text-ink-secondary tabular-nums">
            <span>
              Schritte{' '}
              <strong className="font-semibold text-white">
                {log.steps !== null ? log.steps.toLocaleString('de-DE') : '–'}
              </strong>
            </span>
            <span className="text-white/20">·</span>
            <span>
              Schlaf{' '}
              <strong className="font-semibold text-white">
                {log.sleepDurationMinutes !== null
                  ? formatDurationMinutesHhMm(log.sleepDurationMinutes)
                  : '–'}
              </strong>
            </span>
            <span className="text-white/20">·</span>
            <span>
              HRV{' '}
              <strong className="font-semibold text-white">
                {log.hrvMs !== null ? `${Math.round(log.hrvMs)} ms` : '–'}
              </strong>
            </span>
          </div>

          {/* Kompakter Datums-Pill direkt unter der Metrik */}
          {mode === 'day' && (
            <div className="mt-4 inline-flex items-center gap-1 rounded-full bg-white/[0.09] p-1 backdrop-blur-xs">
              <button
                type="button"
                onClick={() => setSelectedDateIso((d) => shiftIsoDate(d, -1))}
                aria-label="Vorheriger Tag"
                className="flex h-8 w-8 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/[0.12] hover:text-white"
              >
                <ChevronLeft size={16} />
              </button>

              <button
                type="button"
                onClick={() => setSelectedDateIso(todayIso)}
                className="px-3 text-xs font-medium text-white tabular-nums"
              >
                {isToday ? 'Heute' : formatIsoDateDe(selectedDateIso)}
              </button>

              <button
                type="button"
                onClick={() => setSelectedDateIso((d) => shiftIsoDate(d, 1))}
                aria-label="Nächster Tag"
                className="flex h-8 w-8 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/[0.12] hover:text-white"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </div>

        {/* 4 abgerundete Schnellaktions-Kacheln (exakt wie C24 Senden/Umbuchen/Erhalten/Mehr) */}
        <div className="mt-5 grid grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={onStartWorkout}
            className="group flex flex-col items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-accent"
          >
            <span className="flex h-13 w-13 items-center justify-center rounded-[18px] bg-accent text-white shadow-[var(--shadow-accent-cta)] transition-transform duration-150 group-active:scale-95">
              <Dumbbell size={20} strokeWidth={2} />
            </span>
            <span className="text-[11.5px] font-medium text-white/90">
              Training
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMode((m) => (m === 'day' ? 'week' : 'day'))}
            className="group flex flex-col items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-accent"
          >
            <span
              className={`flex h-13 w-13 items-center justify-center rounded-[18px] transition-all duration-150 group-active:scale-95 ${
                mode === 'week'
                  ? 'bg-white text-black'
                  : 'bg-white/[0.11] text-white hover:bg-white/[0.16]'
              }`}
            >
              {mode === 'day' ? (
                <CalendarDays size={20} strokeWidth={1.85} />
              ) : (
                <ListChecks size={20} strokeWidth={1.85} />
              )}
            </span>
            <span className="text-[11.5px] font-medium text-white/90">
              {mode === 'day' ? 'Woche' : 'Tageslog'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenVerlauf}
            className="group flex flex-col items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-accent"
          >
            <span className="flex h-13 w-13 items-center justify-center rounded-[18px] bg-white/[0.11] text-white transition-all duration-150 hover:bg-white/[0.16] group-active:scale-95">
              <TrendingUp size={20} strokeWidth={1.85} />
            </span>
            <span className="text-[11.5px] font-medium text-white/90">
              Verlauf
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenImportSync}
            className="group flex flex-col items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-accent"
          >
            <span className="flex h-13 w-13 items-center justify-center rounded-[18px] bg-white/[0.11] text-white transition-all duration-150 hover:bg-white/[0.16] group-active:scale-95">
              <RefreshCw size={19} strokeWidth={1.85} />
            </span>
            <span className="text-[11.5px] font-medium text-white/90">
              Sync
            </span>
          </button>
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
