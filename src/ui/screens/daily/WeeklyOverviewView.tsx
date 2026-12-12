import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { AppCard } from '../../components/AppCard';
import {
  formatDecimalDe,
  formatDurationMinutesHhMm,
  formatIntegerDe,
  formatIsoDateShortDe,
  formatWeekdayShortDe,
  formatWeightDe,
} from '../../format/deFormat';
import {
  aggregateDayWorkouts,
  type GlucoseUnit,
} from '../../../data/daily/types';
import type { ProgramWeekReport } from '../../../data/daily/weekAggregator';

type WeekGroupTab =
  | 'ueberblick'
  | 'ernaehrung'
  | 'aktivitaet'
  | 'schlaf'
  | 'biofeedback'
  | 'biometrie';

const WEEK_GROUP_TABS: ReadonlyArray<{ id: WeekGroupTab; label: string }> = [
  { id: 'ueberblick', label: 'Überblick' },
  { id: 'ernaehrung', label: 'Ernährung' },
  { id: 'aktivitaet', label: 'Aktivität' },
  { id: 'schlaf', label: 'Schlaf' },
  { id: 'biofeedback', label: 'Biofeedback' },
  { id: 'biometrie', label: 'Biometrie' },
];

interface WeeklyOverviewViewProps {
  report: ProgramWeekReport;
  programName: string;
  glucoseUnit: GlucoseUnit;
  todayIso: string;
  selectedDateIso: string;
  onShiftWeek: (deltaWeeks: number) => void;
  onJumpToCurrentWeek: () => void;
  onSelectDay: (isoDate: string) => void;
}

function getScoreBadgeClasses(score: number | null, inverted = false): string {
  if (score === null) return 'text-ink-muted';
  const rounded = Math.max(1, Math.min(5, Math.round(score)));
  const effective = inverted ? 6 - rounded : rounded;
  switch (effective) {
    case 1:
      return 'text-score-1 font-bold';
    case 2:
      return 'text-score-2 font-bold';
    case 3:
      return 'text-score-3 font-bold';
    case 4:
      return 'text-score-4 font-bold';
    default:
      return 'text-score-5 font-bold';
  }
}

function formatWeekLabel(weekNumber: number): string {
  return `KW ${weekNumber}`;
}

/**
 * Klassische Kalenderwoche (Mo–So) mit Durchschnittszeile:
 * - 7 Tageszeilen (Mo, Di, Mi, Do, Fr, Sa, So) + hervorgehobene Zeile DURCHSCHNITT.
 * - Durchschnitt ohne leere Tage, Cardio als Summe, Krafttrainings & Muskelkater als Anzahl,
 *   Schlafenszeit über Mitternacht korrekt gemittelt (<12:00 als +24 h).
 */
export function WeeklyOverviewView({
  report,
  programName,
  glucoseUnit,
  todayIso,
  selectedDateIso,
  onShiftWeek,
  onJumpToCurrentWeek,
  onSelectDay,
}: WeeklyOverviewViewProps) {
  const [groupTab, setGroupTab] = useState<WeekGroupTab>('ueberblick');
  const { window: win, days, summary } = report;
  const isCurrentWeek = win.dates.includes(todayIso);
  const canGoNextWeek = win.endDateIso < todayIso;

  return (
    <div className="flex flex-col gap-2.5">
      {/* Wochen-Navigation Mo–So (KW) */}
      <AppCard className="p-2.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onShiftWeek(-1)}
            aria-label="Vorherige Kalenderwoche"
            className="flex min-h-[var(--spacing-touch)] min-w-[var(--spacing-touch)] items-center justify-center rounded-[var(--radius-control)] border border-hairline bg-surface-elevated text-ink transition-colors hover:border-[var(--color-accent-border)] focus-visible:outline-2 focus-visible:outline-accent"
          >
            <ChevronLeft size={18} />
          </button>

          <div className="min-w-0 flex-1 text-center">
            <p className="font-display text-base font-bold text-headline">
              {formatWeekLabel(win.weekNumber)} · {programName}
            </p>
            <p className="font-mono text-xs text-ink-secondary tabular-nums">
              {formatWeekdayShortDe(win.startDateIso)}.{' '}
              {formatIsoDateShortDe(win.startDateIso)} –{' '}
              {formatWeekdayShortDe(win.endDateIso)}.{' '}
              {formatIsoDateShortDe(win.endDateIso)}
            </p>
          </div>

          <button
            type="button"
            disabled={!canGoNextWeek}
            onClick={() => {
              if (canGoNextWeek) onShiftWeek(1);
            }}
            aria-label="Nächste Kalenderwoche"
            className="flex min-h-[var(--spacing-touch)] min-w-[var(--spacing-touch)] items-center justify-center rounded-[var(--radius-control)] border border-hairline bg-surface-elevated text-ink transition-colors hover:border-[var(--color-accent-border)] focus-visible:outline-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-30"
          >
            <ChevronRight size={18} />
          </button>
        </div>

        {!isCurrentWeek && (
          <button
            type="button"
            onClick={onJumpToCurrentWeek}
            className="mt-2 min-h-[40px] w-full rounded-[var(--radius-control)] border border-hairline bg-surface-elevated text-xs font-semibold text-accent-secondary hover:text-ink"
          >
            Zur aktuellen KW springen
          </button>
        )}
      </AppCard>

      {/* Kompakte Wochen-KPIs (Regel 3.10) */}
      <div className="grid grid-cols-3 gap-1.5">
        <AppCard className="p-2.5">
          <span className="block text-[11px] text-ink-muted">Ø Gewicht</span>
          <span className="mt-0.5 block font-mono text-sm font-bold text-ink tabular-nums">
            {summary.avgBodyweightKg !== null
              ? `${formatWeightDe(summary.avgBodyweightKg)} kg`
              : '–'}
          </span>
        </AppCard>
        <AppCard className="p-2.5">
          <span className="block text-[11px] text-ink-muted">Ø Schritte</span>
          <span className="mt-0.5 block font-mono text-sm font-bold text-ink tabular-nums">
            {summary.avgSteps !== null ? formatIntegerDe(summary.avgSteps) : '–'}
          </span>
        </AppCard>
        <AppCard className="p-2.5">
          <span className="block text-[11px] text-ink-muted">Σ Cardio</span>
          <span className="mt-0.5 block font-mono text-sm font-bold text-ink tabular-nums">
            {summary.sumCardioMinutes !== null
              ? `${formatIntegerDe(summary.sumCardioMinutes)} min`
              : '–'}
          </span>
        </AppCard>
        <AppCard className="p-2.5">
          <span className="block text-[11px] text-ink-muted">Trainings</span>
          <span className="mt-0.5 block font-mono text-sm font-bold text-accent tabular-nums">
            {summary.workoutDaysCount} Tage
          </span>
        </AppCard>
        <AppCard className="p-2.5">
          <span className="block text-[11px] text-ink-muted">Ø Schlaf</span>
          <span className="mt-0.5 block font-mono text-sm font-bold text-ink tabular-nums">
            {formatDurationMinutesHhMm(summary.avgSleepDurationMinutes)}
          </span>
        </AppCard>
        <AppCard className="p-2.5">
          <span className="block text-[11px] text-ink-muted">Ø HRV</span>
          <span className="mt-0.5 block font-mono text-sm font-bold text-ink tabular-nums">
            {summary.avgHrvMs !== null ? `${summary.avgHrvMs} ms` : '–'}
          </span>
        </AppCard>
      </div>

      {/* Abschnitts-Auswahl (exakt wie Sheet-Gruppen) */}
      <div
        role="tablist"
        aria-label="Wochenansicht Abschnitte"
        className="grid grid-cols-3 gap-1.5"
      >
        {WEEK_GROUP_TABS.map((tab) => {
          const active = groupTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setGroupTab(tab.id)}
              className={`min-h-[44px] rounded-[var(--radius-control)] border px-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                active
                  ? 'border-[var(--color-accent-border)] bg-accent-soft text-accent'
                  : 'border-hairline bg-surface text-ink-secondary hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* 7 Tageszeilen Fr–Do + Zeile DURCHSCHNITT */}
      <AppCard className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-hairline bg-surface-elevated text-[11px] font-semibold text-ink-muted">
                <th className="py-2.5 pr-2 pl-3 font-semibold">Tag</th>
                {groupTab === 'ueberblick' && (
                  <>
                    <th className="px-2 py-2.5 text-right">kg</th>
                    <th className="px-2 py-2.5 text-right">Schritte</th>
                    <th className="px-2 py-2.5 text-right">Schlaf</th>
                    <th className="py-2.5 pr-3 pl-2 text-right">Training</th>
                  </>
                )}
                {groupTab === 'ernaehrung' && (
                  <>
                    <th className="px-2 py-2.5 text-right">kcal (geg.)</th>
                    <th className="px-2 py-2.5 text-right">E / KH / F</th>
                    <th className="px-2 py-2.5 text-center">Hunger</th>
                    <th className="py-2.5 pr-3 pl-2">Notiz</th>
                  </>
                )}
                {groupTab === 'aktivitaet' && (
                  <>
                    <th className="px-2 py-2.5 text-right">Schritte</th>
                    <th className="px-2 py-2.5 text-right">Cardio</th>
                    <th className="px-2 py-2.5">Workout</th>
                    <th className="py-2.5 pr-3 pl-2 text-center">1–5</th>
                  </>
                )}
                {groupTab === 'schlaf' && (
                  <>
                    <th className="px-2 py-2.5 text-right">Dauer</th>
                    <th className="px-2 py-2.5 text-center">Qual.</th>
                    <th className="px-2 py-2.5 text-right">Bett</th>
                    <th className="py-2.5 pr-3 pl-2 text-right">Aufw.</th>
                  </>
                )}
                {groupTab === 'biofeedback' && (
                  <>
                    <th className="px-1.5 py-2.5 text-center">En</th>
                    <th className="px-1.5 py-2.5 text-center">Sti</th>
                    <th className="px-1.5 py-2.5 text-center">Str</th>
                    <th className="px-1.5 py-2.5 text-center">Reg</th>
                    <th className="py-2.5 pr-3 pl-1.5 text-center">MK</th>
                  </>
                )}
                {groupTab === 'biometrie' && (
                  <>
                    <th className="px-2 py-2.5 text-right">RHR</th>
                    <th className="px-2 py-2.5 text-right">HRV</th>
                    <th className="px-2 py-2.5 text-right">BD</th>
                    <th className="py-2.5 pr-3 pl-2 text-right">
                      BZ ({glucoseUnit === 'mmol/L' ? 'mmol' : 'mg'})
                    </th>
                  </>
                )}
              </tr>
            </thead>

            <tbody className="divide-y divide-[var(--color-divider)]">
              {days.map((day) => {
                const isToday = day.logDate === todayIso;
                const isFuture = day.logDate > todayIso;
                const isSelected = day.logDate === selectedDateIso;
                const workoutAgg = aggregateDayWorkouts(day.workouts);

                return (
                  <tr
                    key={day.logDate}
                    onClick={() => {
                      if (!isFuture) onSelectDay(day.logDate);
                    }}
                    className={`transition-colors ${
                      isFuture
                        ? 'cursor-default opacity-35'
                        : 'cursor-pointer hover:bg-surface-elevated'
                    } ${isSelected ? 'bg-accent-soft' : ''}`}
                  >
                    <td className="py-2.5 pr-2 pl-3 font-mono whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          isToday ? 'text-accent' : 'text-ink'
                        }`}
                      >
                        {formatWeekdayShortDe(day.logDate)}.
                      </span>{' '}
                      <span className="text-ink-muted">
                        {formatIsoDateShortDe(day.logDate)}
                      </span>
                    </td>

                    {groupTab === 'ueberblick' && (
                      <>
                        <td className="px-2 py-2.5 text-right font-mono text-ink">
                          {day.bodyweightKg !== null
                            ? formatWeightDe(day.bodyweightKg)
                            : '–'}
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono text-ink">
                          {day.steps !== null ? formatIntegerDe(day.steps) : '–'}
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono text-ink">
                          {formatDurationMinutesHhMm(day.sleepDurationMinutes)}
                        </td>
                        <td className="max-w-[96px] truncate py-2.5 pr-3 pl-2 text-right font-medium text-ink-secondary">
                          {workoutAgg.titlesJoined ?? '–'}
                        </td>
                      </>
                    )}

                    {groupTab === 'ernaehrung' && (
                      <>
                        <td className="px-2 py-2.5 text-right font-mono text-ink">
                          {day.caloriesKcal !== null
                            ? formatIntegerDe(Math.round(day.caloriesKcal))
                            : '–'}
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono text-[11px] whitespace-nowrap text-ink-secondary">
                          {day.proteinG !== null ||
                          day.carbsG !== null ||
                          day.fatG !== null
                            ? `${day.proteinG !== null ? Math.round(day.proteinG) : '–'}/${day.carbsG !== null ? Math.round(day.carbsG) : '–'}/${day.fatG !== null ? Math.round(day.fatG) : '–'}`
                            : '–'}
                        </td>
                        <td
                          className={`px-2 py-2.5 text-center font-mono ${getScoreBadgeClasses(
                            day.hungerScore,
                            true
                          )}`}
                        >
                          {day.hungerScore ?? '–'}
                        </td>
                        <td className="max-w-[76px] truncate py-2.5 pr-3 pl-2 text-ink-secondary">
                          {day.offPlanMealsText ??
                            day.cravingsText ??
                            day.digestionIssuesText ??
                            '–'}
                        </td>
                      </>
                    )}

                    {groupTab === 'aktivitaet' && (
                      <>
                        <td className="px-2 py-2.5 text-right font-mono text-ink">
                          {day.steps !== null ? formatIntegerDe(day.steps) : '–'}
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono text-ink">
                          {day.cardioMinutes !== null
                            ? `${day.cardioMinutes}m`
                            : '–'}
                        </td>
                        <td className="max-w-[90px] truncate px-2 py-2.5 text-ink">
                          {workoutAgg.titlesJoined ?? '–'}
                        </td>
                        <td
                          className={`py-2.5 pr-3 pl-2 text-center font-mono ${getScoreBadgeClasses(
                            workoutAgg.avgRating
                          )}`}
                        >
                          {workoutAgg.avgRating !== null
                            ? formatDecimalDe(workoutAgg.avgRating, 1)
                            : '–'}
                        </td>
                      </>
                    )}

                    {groupTab === 'schlaf' && (
                      <>
                        <td className="px-2 py-2.5 text-right font-mono text-ink">
                          {formatDurationMinutesHhMm(day.sleepDurationMinutes)}
                        </td>
                        <td
                          className={`px-2 py-2.5 text-center font-mono ${getScoreBadgeClasses(
                            day.sleepQualityScore
                          )}`}
                        >
                          {day.sleepQualityScore ?? '–'}
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono text-ink-secondary">
                          {day.bedtime ?? '–'}
                        </td>
                        <td className="py-2.5 pr-3 pl-2 text-right font-mono text-ink-secondary">
                          {day.waketime ?? '–'}
                        </td>
                      </>
                    )}

                    {groupTab === 'biofeedback' && (
                      <>
                        <td
                          className={`px-1.5 py-2.5 text-center font-mono ${getScoreBadgeClasses(
                            day.energyScore
                          )}`}
                        >
                          {day.energyScore ?? '–'}
                        </td>
                        <td
                          className={`px-1.5 py-2.5 text-center font-mono ${getScoreBadgeClasses(
                            day.moodScore
                          )}`}
                        >
                          {day.moodScore ?? '–'}
                        </td>
                        <td
                          className={`px-1.5 py-2.5 text-center font-mono ${getScoreBadgeClasses(
                            day.stressScore,
                            true
                          )}`}
                        >
                          {day.stressScore ?? '–'}
                        </td>
                        <td
                          className={`px-1.5 py-2.5 text-center font-mono ${getScoreBadgeClasses(
                            day.recoveryScore
                          )}`}
                        >
                          {day.recoveryScore ?? '–'}
                        </td>
                        <td
                          className={`py-2.5 pr-3 pl-1.5 text-center font-semibold ${
                            day.soreness === 'Ja'
                              ? 'text-score-2'
                              : day.soreness === 'Nein'
                                ? 'text-ink-secondary'
                                : 'text-ink-muted'
                          }`}
                        >
                          {day.soreness ?? '–'}
                        </td>
                      </>
                    )}

                    {groupTab === 'biometrie' && (
                      <>
                        <td className="px-2 py-2.5 text-right font-mono text-ink">
                          {day.restingHrBpm ?? '–'}
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono text-ink">
                          {day.hrvMs !== null ? Math.round(day.hrvMs) : '–'}
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono text-ink-secondary">
                          {day.bpSystolic !== null && day.bpDiastolic !== null
                            ? `${day.bpSystolic}/${day.bpDiastolic}`
                            : '–'}
                        </td>
                        <td className="py-2.5 pr-3 pl-2 text-right font-mono text-ink">
                          {day.bloodGlucose !== null
                            ? formatDecimalDe(day.bloodGlucose, 1)
                            : '–'}
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>

            {/* DURCHSCHNITTSZEILE (SPEC 3.10) */}
            <tfoot>
              <tr className="border-t-2 border-[var(--color-accent-border)] bg-surface-elevated font-mono font-bold text-ink">
                <td className="py-3 pr-2 pl-3 font-sans text-[11px] tracking-wide text-headline uppercase">
                  Ø / Woche
                </td>

                {groupTab === 'ueberblick' && (
                  <>
                    <td className="px-2 py-3 text-right text-accent">
                      {summary.avgBodyweightKg !== null
                        ? formatWeightDe(summary.avgBodyweightKg)
                        : '–'}
                    </td>
                    <td className="px-2 py-3 text-right">
                      {summary.avgSteps !== null
                        ? formatIntegerDe(summary.avgSteps)
                        : '–'}
                    </td>
                    <td className="px-2 py-3 text-right">
                      {formatDurationMinutesHhMm(
                        summary.avgSleepDurationMinutes
                      )}
                    </td>
                    <td className="py-3 pr-3 pl-2 text-right text-accent">
                      {summary.workoutDaysCount}×
                    </td>
                  </>
                )}

                {groupTab === 'ernaehrung' && (
                  <>
                    <td className="px-2 py-3 text-right text-accent">
                      {summary.avgCaloriesKcal !== null
                        ? formatIntegerDe(summary.avgCaloriesKcal)
                        : '–'}
                    </td>
                    <td className="px-2 py-3 text-right text-[11px] whitespace-nowrap">
                      {summary.avgProteinG !== null ||
                      summary.avgCarbsG !== null ||
                      summary.avgFatG !== null
                        ? `${summary.avgProteinG !== null ? Math.round(summary.avgProteinG) : '–'}/${summary.avgCarbsG !== null ? Math.round(summary.avgCarbsG) : '–'}/${summary.avgFatG !== null ? Math.round(summary.avgFatG) : '–'}`
                        : '–'}
                    </td>
                    <td
                      className={`px-2 py-3 text-center ${getScoreBadgeClasses(
                        summary.avgHungerScore,
                        true
                      )}`}
                    >
                      {summary.avgHungerScore !== null
                        ? formatDecimalDe(summary.avgHungerScore, 1)
                        : '–'}
                    </td>
                    <td className="py-3 pr-3 pl-2 text-right font-sans text-[11px] font-normal text-ink-muted">
                      {summary.loggedDaysCount}/7 T.
                    </td>
                  </>
                )}

                {groupTab === 'aktivitaet' && (
                  <>
                    <td className="px-2 py-3 text-right">
                      {summary.avgSteps !== null
                        ? formatIntegerDe(summary.avgSteps)
                        : '–'}
                    </td>
                    <td className="px-2 py-3 text-right text-accent-secondary">
                      {summary.sumCardioMinutes !== null
                        ? `Σ ${summary.sumCardioMinutes}m`
                        : '–'}
                    </td>
                    <td className="px-2 py-3 text-accent">
                      {summary.workoutDaysCount} Tage
                    </td>
                    <td
                      className={`py-3 pr-3 pl-2 text-center ${getScoreBadgeClasses(
                        summary.avgStrengthRating
                      )}`}
                    >
                      {summary.avgStrengthRating !== null
                        ? formatDecimalDe(summary.avgStrengthRating, 1)
                        : '–'}
                    </td>
                  </>
                )}

                {groupTab === 'schlaf' && (
                  <>
                    <td className="px-2 py-3 text-right text-accent">
                      {formatDurationMinutesHhMm(
                        summary.avgSleepDurationMinutes
                      )}
                    </td>
                    <td
                      className={`px-2 py-3 text-center ${getScoreBadgeClasses(
                        summary.avgSleepQualityScore
                      )}`}
                    >
                      {summary.avgSleepQualityScore !== null
                        ? formatDecimalDe(summary.avgSleepQualityScore, 1)
                        : '–'}
                    </td>
                    <td
                      className="px-2 py-3 text-right"
                      title="Über Mitternacht gemittelt (< 12:00 als +24 h)"
                    >
                      {summary.avgBedtime ?? '–'}
                    </td>
                    <td className="py-3 pr-3 pl-2 text-right">
                      {summary.avgWaketime ?? '–'}
                    </td>
                  </>
                )}

                {groupTab === 'biofeedback' && (
                  <>
                    <td
                      className={`px-1.5 py-3 text-center ${getScoreBadgeClasses(
                        summary.avgEnergyScore
                      )}`}
                    >
                      {summary.avgEnergyScore !== null
                        ? formatDecimalDe(summary.avgEnergyScore, 1)
                        : '–'}
                    </td>
                    <td
                      className={`px-1.5 py-3 text-center ${getScoreBadgeClasses(
                        summary.avgMoodScore
                      )}`}
                    >
                      {summary.avgMoodScore !== null
                        ? formatDecimalDe(summary.avgMoodScore, 1)
                        : '–'}
                    </td>
                    <td
                      className={`px-1.5 py-3 text-center ${getScoreBadgeClasses(
                        summary.avgStressScore,
                        true
                      )}`}
                    >
                      {summary.avgStressScore !== null
                        ? formatDecimalDe(summary.avgStressScore, 1)
                        : '–'}
                    </td>
                    <td
                      className={`px-1.5 py-3 text-center ${getScoreBadgeClasses(
                        summary.avgRecoveryScore
                      )}`}
                    >
                      {summary.avgRecoveryScore !== null
                        ? formatDecimalDe(summary.avgRecoveryScore, 1)
                        : '–'}
                    </td>
                    <td className="py-3 pr-3 pl-1.5 text-center text-score-2">
                      {summary.sorenessYesDaysCount}×
                    </td>
                  </>
                )}

                {groupTab === 'biometrie' && (
                  <>
                    <td className="px-2 py-3 text-right">
                      {summary.avgRestingHrBpm ?? '–'}
                    </td>
                    <td className="px-2 py-3 text-right text-accent">
                      {summary.avgHrvMs ?? '–'}
                    </td>
                    <td className="px-2 py-3 text-right text-ink-secondary">
                      {summary.avgBpSystolic !== null &&
                      summary.avgBpDiastolic !== null
                        ? `${summary.avgBpSystolic}/${summary.avgBpDiastolic}`
                        : '–'}
                    </td>
                    <td className="py-3 pr-3 pl-2 text-right">
                      {summary.avgBloodGlucose !== null
                        ? formatDecimalDe(summary.avgBloodGlucose, 1)
                        : '–'}
                    </td>
                  </>
                )}
              </tr>
            </tfoot>
          </table>
        </div>
      </AppCard>

      <p className="px-1 text-[11px] text-ink-muted">
        Regel 3.10: Leere Tage zählen nicht in Durchschnitte · Cardio = Summe ·
        Krafttraining &amp; Muskelkater = Anzahl · Schlafenszeit über Mitternacht
        gemittelt · Zeile antippen öffnet den Tag.
      </p>
    </div>
  );
}
