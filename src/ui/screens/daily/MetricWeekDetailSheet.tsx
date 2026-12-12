import { useEffect, useState } from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Footprints,
  Moon,
  X,
} from 'lucide-react';
import { getProgramWeekReport } from '../../../data/daily/dailyRepository';
import {
  shiftIsoDate,
  type ProgramWeekReport,
} from '../../../data/daily/weekAggregator';
import type { DailyLogRecord } from '../../../data/daily/types';
import {
  formatDurationMinutesHhMm,
  formatIntegerDe,
  formatIsoDateShortDe,
  formatWeekdayShortDe,
} from '../../format/deFormat';

export type MetricWeekKind = 'steps' | 'sleep' | 'hrv';

interface MetricWeekDetailSheetProps {
  metric: MetricWeekKind;
  initialDateIso: string;
  todayIso: string;
  programStartDate: string;
  onClose: () => void;
  onJumpToDate: (isoDate: string) => void;
}

interface MetricVisualConfig {
  title: string;
  accentHex: string;
  accentTextClass: string;
  barFillClass: string;
  todayRingClass: string;
  icon: typeof Footprints;
}

const METRIC_CONFIG: Record<MetricWeekKind, MetricVisualConfig> = {
  steps: {
    title: 'Schritte',
    accentHex: '#60A5FA',
    accentTextClass: 'text-[#60A5FA]',
    barFillClass: 'bg-[#60A5FA]',
    todayRingClass: 'ring-[#60A5FA]/60',
    icon: Footprints,
  },
  sleep: {
    title: 'Schlaf',
    accentHex: '#A78BFA',
    accentTextClass: 'text-[#A78BFA]',
    barFillClass: 'bg-[#A78BFA]',
    todayRingClass: 'ring-[#A78BFA]/60',
    icon: Moon,
  },
  hrv: {
    title: 'HRV',
    accentHex: '#34D399',
    accentTextClass: 'text-[#34D399]',
    barFillClass: 'bg-[#34D399]',
    todayRingClass: 'ring-[#34D399]/60',
    icon: Activity,
  },
};

function getDayMetricValue(day: DailyLogRecord, metric: MetricWeekKind): number | null {
  if (metric === 'steps') return day.steps;
  if (metric === 'sleep') return day.sleepDurationMinutes;
  return day.hrvMs;
}

function formatCompactBarValue(val: number | null, metric: MetricWeekKind): string {
  if (val === null) return '';
  if (metric === 'steps') {
    if (val >= 1000) return `${(val / 1000).toFixed(1).replace('.', ',')}k`;
    return String(Math.round(val));
  }
  if (metric === 'sleep') {
    const h = Math.floor(val / 60);
    const m = Math.round(val % 60);
    return `${h}:${String(m).padStart(2, '0')}`;
  }
  return `${Math.round(val)}`;
}

/**
 * Kalenderwochen-Detailansicht (Mo–So) für Schritte, Schlaf oder HRV:
 * - Oben: Wochenzusammenfassung (KW Mo–So) + 7-Tage-Balkengrafik
 * - Unten: Einzelne Tageswerte Mo–So (Zukunftstage gesperrt; vergangene/heute antippbar)
 */
export function MetricWeekDetailSheet({
  metric,
  initialDateIso,
  todayIso,
  programStartDate,
  onClose,
  onJumpToDate,
}: MetricWeekDetailSheetProps) {
  const [anchorDateIso, setAnchorDateIso] = useState<string>(
    initialDateIso > todayIso ? todayIso : initialDateIso
  );
  const [report, setReport] = useState<ProgramWeekReport | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const cfg = METRIC_CONFIG[metric];
  const Icon = cfg.icon;

  useEffect(() => {
    let active = true;
    setLoading(true);
    void getProgramWeekReport(anchorDateIso, programStartDate)
      .then((res) => {
        if (active) setReport(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [anchorDateIso, programStartDate]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const win = report?.window ?? null;
  const days = report?.days ?? [];
  const summary = report?.summary ?? null;

  const isCurrentWeek = win ? win.dates.includes(todayIso) : true;
  const canGoNextWeek = win ? win.endDateIso < todayIso : false;

  // Nur Werte bis einschließlich heute für Wochen-Statistiken & Skalierung
  const validValues = days
    .filter((d) => d.logDate <= todayIso)
    .map((d) => getDayMetricValue(d, metric))
    .filter((v): v is number => v !== null && Number.isFinite(v));

  const maxVal = validValues.length > 0 ? Math.max(...validValues) : 0;
  const minVal = validValues.length > 0 ? Math.min(...validValues) : 0;
  const sumVal =
    validValues.length > 0 ? validValues.reduce((acc, v) => acc + v, 0) : null;

  const handleShiftWeek = (deltaWeeks: number) => {
    setAnchorDateIso((prev) => {
      const next = shiftIsoDate(prev, deltaWeeks * 7);
      return next > todayIso ? todayIso : next;
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${cfg.title} Wochenübersicht`}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[24px] bg-[#111216] ring-1 ring-white/[0.12] sm:rounded-[24px]"
      >
        {/* Kopfzeile */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-white/[0.07]">
              <Icon size={18} className={cfg.accentTextClass} aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-white">
                {cfg.title}
                {win ? ` · KW ${win.weekNumber}` : ''}
              </h2>
              <p className="text-[11px] text-ink-secondary">
                Kalenderwoche (Mo–So)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.08] text-white/80 transition-colors hover:bg-white/[0.14] hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollbarer Inhalt */}
        <div className="flex-1 space-y-3 overflow-y-auto px-4 pt-3 pb-6">
          {/* KW-Navigation */}
          <div className="flex items-center justify-between gap-2 rounded-[14px] bg-white/[0.05] p-1.5 ring-1 ring-white/[0.07]">
            <button
              type="button"
              onClick={() => handleShiftWeek(-1)}
              aria-label="Vorherige Kalenderwoche"
              className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-white/[0.06] text-white/85 transition-colors hover:bg-white/[0.12]"
            >
              <ChevronLeft size={16} />
            </button>

            <div className="min-w-0 flex-1 text-center">
              {win ? (
                <>
                  <p className="font-mono text-xs font-semibold text-white tabular-nums">
                    KW {win.weekNumber} · {formatWeekdayShortDe(win.startDateIso)}.{' '}
                    {formatIsoDateShortDe(win.startDateIso)} –{' '}
                    {formatWeekdayShortDe(win.endDateIso)}.{' '}
                    {formatIsoDateShortDe(win.endDateIso)}
                  </p>
                </>
              ) : (
                <p className="text-xs text-ink-muted">Lädt …</p>
              )}
            </div>

            <button
              type="button"
              disabled={!canGoNextWeek}
              onClick={() => {
                if (canGoNextWeek) handleShiftWeek(1);
              }}
              aria-label="Nächste Kalenderwoche"
              className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-white/[0.06] text-white/85 transition-colors hover:bg-white/[0.12] disabled:pointer-events-none disabled:opacity-30"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          {!isCurrentWeek && (
            <button
              type="button"
              onClick={() => setAnchorDateIso(todayIso)}
              className="min-h-[36px] w-full rounded-[12px] border border-white/[0.08] bg-white/[0.04] text-xs font-semibold text-accent-secondary hover:bg-white/[0.08]"
            >
              Zur aktuellen KW springen
            </button>
          )}

          {loading || !report || !summary ? (
            <div className="space-y-3">
              <div className="h-44 animate-pulse rounded-[18px] bg-white/[0.05]" />
              <div className="h-56 animate-pulse rounded-[18px] bg-white/[0.05]" />
            </div>
          ) : (
            <>
              {/* Wochen-Zusammenfassung + 7-Tage-Balkenchart */}
              <div className="rounded-[18px] bg-white/[0.05] p-3.5 ring-1 ring-white/[0.08]">
                <div className="grid grid-cols-3 gap-2">
                  {metric === 'steps' && (
                    <>
                      <div>
                        <span className="block text-[11px] text-ink-muted">
                          Wochensumme
                        </span>
                        <span className="mt-0.5 block font-mono text-base font-bold text-white tabular-nums">
                          {sumVal !== null ? formatIntegerDe(Math.round(sumVal)) : '–'}
                        </span>
                      </div>
                      <div className="border-l border-white/10 pl-2.5">
                        <span className="block text-[11px] text-ink-muted">
                          Ø / Tag
                        </span>
                        <span
                          className={`mt-0.5 block font-mono text-base font-bold tabular-nums ${cfg.accentTextClass}`}
                        >
                          {summary.avgSteps !== null
                            ? formatIntegerDe(summary.avgSteps)
                            : '–'}
                        </span>
                      </div>
                      <div className="border-l border-white/10 pl-2.5">
                        <span className="block text-[11px] text-ink-muted">
                          Bester Tag
                        </span>
                        <span className="mt-0.5 block font-mono text-base font-bold text-white tabular-nums">
                          {validValues.length > 0
                            ? formatIntegerDe(Math.round(maxVal))
                            : '–'}
                        </span>
                      </div>
                    </>
                  )}

                  {metric === 'sleep' && (
                    <>
                      <div>
                        <span className="block text-[11px] text-ink-muted">
                          Ø Dauer
                        </span>
                        <span
                          className={`mt-0.5 block font-mono text-base font-bold tabular-nums ${cfg.accentTextClass}`}
                        >
                          {formatDurationMinutesHhMm(
                            summary.avgSleepDurationMinutes
                          )}
                        </span>
                      </div>
                      <div className="border-l border-white/10 pl-2.5">
                        <span className="block text-[11px] text-ink-muted">
                          Ø Bett / Aufw.
                        </span>
                        <span className="mt-0.5 block font-mono text-xs font-bold leading-6 text-white tabular-nums">
                          {summary.avgBedtime || summary.avgWaketime
                            ? `${summary.avgBedtime ?? '–'}–${summary.avgWaketime ?? '–'}`
                            : '–'}
                        </span>
                      </div>
                      <div className="border-l border-white/10 pl-2.5">
                        <span className="block text-[11px] text-ink-muted">
                          Längste Nacht
                        </span>
                        <span className="mt-0.5 block font-mono text-base font-bold text-white tabular-nums">
                          {validValues.length > 0
                            ? formatDurationMinutesHhMm(Math.round(maxVal))
                            : '–'}
                        </span>
                      </div>
                    </>
                  )}

                  {metric === 'hrv' && (
                    <>
                      <div>
                        <span className="block text-[11px] text-ink-muted">
                          Ø HRV
                        </span>
                        <span
                          className={`mt-0.5 block font-mono text-base font-bold tabular-nums ${cfg.accentTextClass}`}
                        >
                          {summary.avgHrvMs !== null
                            ? `${summary.avgHrvMs} ms`
                            : '–'}
                        </span>
                      </div>
                      <div className="border-l border-white/10 pl-2.5">
                        <span className="block text-[11px] text-ink-muted">
                          Min – Max
                        </span>
                        <span className="mt-0.5 block font-mono text-sm font-bold leading-6 text-white tabular-nums">
                          {validValues.length > 0
                            ? `${Math.round(minVal)}–${Math.round(maxVal)}`
                            : '–'}
                        </span>
                      </div>
                      <div className="border-l border-white/10 pl-2.5">
                        <span className="block text-[11px] text-ink-muted">
                          Ø Ruhepuls
                        </span>
                        <span className="mt-0.5 block font-mono text-base font-bold text-white tabular-nums">
                          {summary.avgRestingHrBpm !== null
                            ? `${summary.avgRestingHrBpm} bpm`
                            : '–'}
                        </span>
                      </div>
                    </>
                  )}
                </div>

                {/* 7-Tage-Balkenchart (Mo–So) */}
                <div className="mt-4 grid grid-cols-7 gap-1.5 border-t border-white/[0.08] pt-3.5">
                  {days.map((day) => {
                    const isToday = day.logDate === todayIso;
                    const isFuture = day.logDate > todayIso;
                    const val = isFuture ? null : getDayMetricValue(day, metric);
                    const pct =
                      val !== null && maxVal > 0
                        ? Math.max(12, Math.round((val / maxVal) * 100))
                        : 0;

                    return (
                      <div
                        key={day.logDate}
                        className="flex flex-col items-center gap-1.5"
                      >
                        <span className="h-3.5 font-mono text-[9px] text-ink-muted tabular-nums">
                          {formatCompactBarValue(val, metric)}
                        </span>
                        <div
                          className={`flex h-20 w-full items-end rounded-[8px] bg-white/[0.05] p-1 ${
                            isToday ? `ring-1 ${cfg.todayRingClass}` : ''
                          } ${isFuture ? 'opacity-35' : ''}`}
                        >
                          {val !== null ? (
                            <div
                              style={{ height: `${pct}%` }}
                              className={`w-full rounded-[5px] transition-all duration-300 ${cfg.barFillClass} ${
                                isToday ? 'opacity-100' : 'opacity-80'
                              }`}
                            />
                          ) : null}
                        </div>
                        <span
                          className={`font-mono text-[10px] font-semibold ${
                            isToday
                              ? cfg.accentTextClass
                              : isFuture
                                ? 'text-white/25'
                                : 'text-ink-secondary'
                          }`}
                        >
                          {formatWeekdayShortDe(day.logDate)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Einzelne Tageswerte (Mo–So) */}
              <div className="overflow-hidden rounded-[18px] bg-white/[0.05] ring-1 ring-white/[0.08]">
                <div className="border-b border-white/[0.08] px-3.5 py-2.5">
                  <span className="text-[11px] font-semibold tracking-wide text-ink-muted uppercase">
                    Tageswerte (Mo–So)
                  </span>
                </div>

                <div className="divide-y divide-white/[0.06]">
                  {days.map((day) => {
                    const isToday = day.logDate === todayIso;
                    const isFuture = day.logDate > todayIso;

                    return (
                      <button
                        key={day.logDate}
                        type="button"
                        disabled={isFuture}
                        onClick={() => {
                          if (!isFuture) {
                            onJumpToDate(day.logDate);
                            onClose();
                          }
                        }}
                        className={`flex min-h-[50px] w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors ${
                          isFuture
                            ? 'cursor-default opacity-35'
                            : 'hover:bg-white/[0.05] active:bg-white/[0.08]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={`w-7 shrink-0 font-mono text-xs font-bold ${
                              isToday ? cfg.accentTextClass : 'text-white'
                            }`}
                          >
                            {formatWeekdayShortDe(day.logDate)}.
                          </span>
                          <span className="font-mono text-xs text-ink-secondary tabular-nums">
                            {formatIsoDateShortDe(day.logDate)}
                          </span>
                          {isToday && (
                            <span className="rounded-[6px] bg-white/[0.09] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                              Heute
                            </span>
                          )}
                        </div>

                        <div className="text-right font-mono tabular-nums">
                          {isFuture ? (
                            <span className="text-xs text-ink-muted">–</span>
                          ) : metric === 'steps' ? (
                            <>
                              <p className="text-sm font-bold text-white">
                                {day.steps !== null
                                  ? formatIntegerDe(day.steps)
                                  : '–'}
                              </p>
                              {day.cardioMinutes !== null && (
                                <p className="text-[10px] text-ink-muted">
                                  Cardio {day.cardioMinutes} min
                                </p>
                              )}
                            </>
                          ) : metric === 'sleep' ? (
                            <>
                              <p className="text-sm font-bold text-white">
                                {formatDurationMinutesHhMm(
                                  day.sleepDurationMinutes
                                )}
                              </p>
                              {(day.bedtime ||
                                day.waketime ||
                                day.sleepQualityScore !== null) && (
                                <p className="text-[10px] text-ink-muted">
                                  {day.bedtime || day.waketime
                                    ? `${day.bedtime ?? '–'}–${day.waketime ?? '–'}`
                                    : ''}
                                  {day.sleepQualityScore !== null
                                    ? `${day.bedtime || day.waketime ? ' · ' : ''}Q ${day.sleepQualityScore}/5`
                                    : ''}
                                </p>
                              )}
                            </>
                          ) : (
                            <>
                              <p className="text-sm font-bold text-white">
                                {day.hrvMs !== null
                                  ? `${Math.round(day.hrvMs)} ms`
                                  : '–'}
                              </p>
                              {day.restingHrBpm !== null && (
                                <p className="text-[10px] text-ink-muted">
                                  RHR {day.restingHrBpm} bpm
                                </p>
                              )}
                            </>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
