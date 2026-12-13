import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Activity,
  ArrowUpRight,
  Dumbbell,
  Flame,
  Footprints,
  HeartPulse,
  Layers,
  Moon,
  Scale,
} from 'lucide-react';
import { AppCard } from '../components/AppCard';
import {
  DraggableCardBoard,
  type DraggableBoardItem,
} from '../components/DraggableCardBoard';
import {
  BodyVolumeHeatmap,
  MuscleGroupIllustration,
  getMuscleHeatColor,
} from '../components/MuscleAnatomyVisual';
import {
  getDailyTrendPoints,
  getExerciseProgression,
  getLoggedExerciseSetups,
  getMuscleGroupVolumeReport,
  getRecentWorkoutsForVolumeFilter,
  type BiofeedbackMetricKey,
  type DailyTrendPoint,
  type ExerciseProgressPoint,
  type LoggedSetupSummary,
  type MuscleVolumeReport,
  type WorkoutVolumeOption,
} from '../../data/verlauf/verlaufRepository';
import {
  formatDecimalDe,
  formatDurationMinutesHhMm,
  formatIntegerDe,
  formatIsoDateDe,
  formatWeightDe,
} from '../format/deFormat';

interface VerlaufScreenProps {
  onOpenHeute: () => void;
  onOpenTraining: () => void;
  onOpenImportSync: () => void;
}

type TimeRangeOption = {
  id: '14' | '30' | '90' | 'all';
  label: string;
  limitDays: number | null;
};

const TIME_RANGES: TimeRangeOption[] = [
  { id: '14', label: '14 Tage', limitDays: 14 },
  { id: '30', label: '30 Tage', limitDays: 30 },
  { id: '90', label: '90 Tage', limitDays: 90 },
  { id: 'all', label: 'Alle', limitDays: null },
];

type MetricMeta = {
  key: BiofeedbackMetricKey;
  label: string;
  stroke: string;
  fillId: string;
  icon: typeof Scale;
  extract: (p: DailyTrendPoint) => number | null;
  formatValue: (v: number) => string;
  formatDelta: (d: number) => string;
};

const BIOFEEDBACK_METRICS: MetricMeta[] = [
  {
    key: 'bodyweight',
    label: 'Gewicht',
    stroke: '#2F80ED',
    fillId: 'grad-weight',
    icon: Scale,
    extract: (p) => p.bodyweightKg,
    formatValue: (v) => `${formatWeightDe(v)} kg`,
    formatDelta: (d) => `${d > 0 ? '+' : ''}${formatWeightDe(d)} kg`,
  },
  {
    key: 'calories',
    label: 'Gegessen (kcal)',
    stroke: '#F59E0B',
    fillId: 'grad-calories',
    icon: Flame,
    extract: (p) => p.caloriesKcal,
    formatValue: (v) => `${Math.round(v).toLocaleString('de-DE')} kcal`,
    formatDelta: (d) =>
      `${d > 0 ? '+' : ''}${Math.round(d).toLocaleString('de-DE')} kcal`,
  },
  {
    key: 'hrv',
    label: 'HRV',
    stroke: '#FB923C',
    fillId: 'grad-hrv',
    icon: Activity,
    extract: (p) => p.hrvMs,
    formatValue: (v) => `${Math.round(v)} ms`,
    formatDelta: (d) => `${d > 0 ? '+' : ''}${Math.round(d)} ms`,
  },
  {
    key: 'sleep',
    label: 'Schlaf',
    stroke: '#38BDF8',
    fillId: 'grad-sleep',
    icon: Moon,
    extract: (p) => p.sleepDurationMinutes,
    formatValue: (v) => formatDurationMinutesHhMm(Math.round(v)),
    formatDelta: (d) => `${d > 0 ? '+' : ''}${Math.round(d)} min`,
  },
  {
    key: 'steps',
    label: 'Schritte',
    stroke: '#22C55E',
    fillId: 'grad-steps',
    icon: Footprints,
    extract: (p) => p.steps,
    formatValue: (v) => Math.round(v).toLocaleString('de-DE'),
    formatDelta: (d) =>
      `${d > 0 ? '+' : ''}${Math.round(d).toLocaleString('de-DE')}`,
  },
  {
    key: 'resting_hr',
    label: 'Ruhepuls',
    stroke: '#F43F5E',
    fillId: 'grad-rhr',
    icon: HeartPulse,
    extract: (p) => p.restingHrBpm,
    formatValue: (v) => `${Math.round(v)} bpm`,
    formatDelta: (d) => `${d > 0 ? '+' : ''}${Math.round(d)} bpm`,
  },
];

type StrengthMode = 'top_load' | 'e1rm' | 'volume';
type VolumeScopeMode = 'workout' | 'week7' | 'month30';

interface ChartSeriesPoint {
  label: string;
  value: number;
}

function CleanAreaChart({
  points,
  stroke,
  gradientId,
  formatY,
}: {
  points: ChartSeriesPoint[];
  stroke: string;
  gradientId: string;
  formatY: (v: number) => string;
}) {
  if (points.length === 0) return null;

  const width = 320;
  const height = 148;
  const padX = 10;
  const padTop = 14;
  const padBottom = 22;
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBottom;

  const values = points.map((p) => p.value);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const span = rawMax - rawMin || Math.max(1, Math.abs(rawMax) * 0.08);
  const minVal = rawMin - span * 0.12;
  const maxVal = rawMax + span * 0.12;
  const range = maxVal - minVal || 1;

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? padX + innerW / 2
        : padX + (idx / (points.length - 1)) * innerW;
    const y = padTop + innerH - ((p.value - minVal) / range) * innerH;
    return { x, y, ...p };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(
          padTop + innerH
        ).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + innerH).toFixed(
          1
        )} Z`
      : '';

  const first = coords[0];
  const last = coords[coords.length - 1];

  return (
    <div className="mt-3">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-[148px] w-full overflow-visible"
        role="img"
        aria-label="Verlaufsdiagramm"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
            <stop offset="100%" stopColor={stroke} stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {/* Subtile horizontale Referenzlinien */}
        {[0, 0.5, 1].map((ratio) => {
          const y = padTop + innerH * ratio;
          return (
            <line
              key={ratio}
              x1={padX}
              y1={y}
              x2={width - padX}
              y2={y}
              stroke="rgba(255,255,255,0.06)"
              strokeWidth="1"
            />
          );
        })}

        {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}

        {coords.length > 1 && (
          <path
            d={linePath}
            fill="none"
            stroke={stroke}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {coords.map((c, idx) => {
          const isLast = idx === coords.length - 1;
          return (
            <circle
              key={`${c.label}-${idx}`}
              cx={c.x}
              cy={c.y}
              r={isLast ? 4 : coords.length <= 12 ? 2.5 : 0}
              fill={isLast ? '#FFFFFF' : stroke}
              stroke={stroke}
              strokeWidth={isLast ? 2 : 0}
            />
          );
        })}

        {/* Datums-Beschriftung unten links/rechts */}
        <text
          x={padX}
          y={height - 4}
          fill="#71717A"
          fontSize="10"
          fontFamily="IBM Plex Mono, monospace"
        >
          {first.label}
        </text>
        {coords.length > 1 && (
          <text
            x={width - padX}
            y={height - 4}
            textAnchor="end"
            fill="#A1A1AA"
            fontSize="10"
            fontFamily="IBM Plex Mono, monospace"
          >
            {last.label}
          </text>
        )}
      </svg>

      <div className="mt-1 flex items-center justify-between text-[11px] text-ink-muted tabular-nums">
        <span>Min {formatY(rawMin)}</span>
        <span>Max {formatY(rawMax)}</span>
      </div>
    </div>
  );
}

/**
 * Verlauf-Screen im Clean-Dark-Stil:
 * - Biofeedback & Biometrie (Gewicht, HRV, Schlaf, Schritte, Ruhepuls) aus SQLite daily_logs
 * - Kraftverlauf pro Übungs-Setup (Top-Gewicht, gesch. 1RM, Volumen) aus workout_sets
 */
export function VerlaufScreen({
  onOpenHeute,
  onOpenTraining,
  onOpenImportSync,
}: VerlaufScreenProps) {
  const [rangeId, setRangeId] = useState<TimeRangeOption['id']>('30');
  const [activeMetric, setActiveMetric] =
    useState<BiofeedbackMetricKey>('bodyweight');
  const [dailyPoints, setDailyPoints] = useState<DailyTrendPoint[]>([]);
  const [loggedSetups, setLoggedSetups] = useState<LoggedSetupSummary[]>([]);
  const [selectedSetupId, setSelectedSetupId] = useState<number | null>(null);
  const [strengthMode, setStrengthMode] = useState<StrengthMode>('top_load');
  const [exerciseProgress, setExerciseProgress] = useState<
    ExerciseProgressPoint[]
  >([]);
  const [recentWorkouts, setRecentWorkouts] = useState<WorkoutVolumeOption[]>([]);
  const [volumeScope, setVolumeScope] = useState<VolumeScopeMode>('week7');
  const [selectedVolumeWorkoutId, setSelectedVolumeWorkoutId] = useState<
    number | null
  >(null);
  const [muscleVolumeReport, setMuscleVolumeReport] =
    useState<MuscleVolumeReport | null>(null);
  const [highlightedMuscle, setHighlightedMuscle] = useState<string | null>(
    null
  );
  const [loading, setLoading] = useState(true);

  const selectedRange =
    TIME_RANGES.find((r) => r.id === rangeId) ?? TIME_RANGES[1];

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const [trends, setups, workouts] = await Promise.all([
        getDailyTrendPoints(selectedRange.limitDays),
        getLoggedExerciseSetups(),
        getRecentWorkoutsForVolumeFilter(25),
      ]);
      setDailyPoints(trends);
      setLoggedSetups(setups);
      setRecentWorkouts(workouts);
      setSelectedSetupId((prev) => {
        if (prev && setups.some((s) => s.setupId === prev)) return prev;
        return setups.length > 0 ? setups[0].setupId : null;
      });
      setSelectedVolumeWorkoutId((prev) => {
        if (prev && workouts.some((w) => w.workoutId === prev)) return prev;
        return workouts.length > 0 ? workouts[0].workoutId : null;
      });
    } finally {
      setLoading(false);
    }
  }, [selectedRange.limitDays]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    let cancelled = false;
    const loadVolume = async () => {
      if (volumeScope === 'workout') {
        if (selectedVolumeWorkoutId === null) {
          setMuscleVolumeReport({
            totalHardSets: 0,
            totalTonnageKg: 0,
            sessionCount: 0,
            items: [],
          });
          return;
        }
        const rep = await getMuscleGroupVolumeReport({
          mode: 'workout',
          workoutId: selectedVolumeWorkoutId,
        });
        if (!cancelled) {
          setMuscleVolumeReport(rep);
          setHighlightedMuscle(null);
        }
        return;
      }

      const rep = await getMuscleGroupVolumeReport({
        mode: 'days',
        days: volumeScope === 'week7' ? 7 : 30,
      });
      if (!cancelled) {
        setMuscleVolumeReport(rep);
        setHighlightedMuscle(null);
      }
    };
    void loadVolume();
    return () => {
      cancelled = true;
    };
  }, [volumeScope, selectedVolumeWorkoutId]);

  useEffect(() => {
    if (selectedSetupId === null) {
      setExerciseProgress([]);
      return;
    }
    let cancelled = false;
    void getExerciseProgression(selectedSetupId).then((rows) => {
      if (!cancelled) setExerciseProgress(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedSetupId]);

  const metricMeta =
    BIOFEEDBACK_METRICS.find((m) => m.key === activeMetric) ??
    BIOFEEDBACK_METRICS[0];

  const filteredMetricSeries = useMemo(() => {
    return dailyPoints
      .map((p) => {
        const val = metricMeta.extract(p);
        if (val === null) return null;
        return {
          label: formatIsoDateDe(p.logDate).slice(0, 5),
          value: val,
        };
      })
      .filter((item): item is ChartSeriesPoint => item !== null);
  }, [dailyPoints, metricMeta]);

  const metricStats = useMemo(() => {
    if (filteredMetricSeries.length === 0) return null;
    const latest = filteredMetricSeries[filteredMetricSeries.length - 1].value;
    const first = filteredMetricSeries[0].value;
    const avg =
      filteredMetricSeries.reduce((acc, p) => acc + p.value, 0) /
      filteredMetricSeries.length;
    const delta =
      filteredMetricSeries.length > 1 ? latest - first : null;
    return { latest, avg, delta };
  }, [filteredMetricSeries]);

  const strengthSeries = useMemo(() => {
    return exerciseProgress.map((p) => ({
      label: formatIsoDateDe(p.workoutDate).slice(0, 5),
      value:
        strengthMode === 'top_load'
          ? p.topLoadKg
          : strengthMode === 'e1rm'
            ? p.estimated1RmKg
            : p.volumeKg,
    }));
  }, [exerciseProgress, strengthMode]);

  const selectedSetup = loggedSetups.find((s) => s.setupId === selectedSetupId);

  return (
    <div className="flex min-h-full flex-col gap-3.5 bg-transparent px-[var(--spacing-screen-x)] pt-4 pb-6">
      <header>
        <p className="text-xs font-medium text-ink-muted">
          Trends &amp; Progression
        </p>
        <h1 className="mt-0.5 font-display text-[28px] font-semibold leading-tight tracking-tight text-white">
          Verlauf
        </h1>
      </header>

      {/* Zeitraum-Filter im ruhigen C24-Chip-Stil */}
      <div
        role="tablist"
        aria-label="Zeitraum wählen"
        className="flex items-center gap-2 overflow-x-auto pb-0.5 clean-scroll"
      >
        {TIME_RANGES.map((opt) => {
          const active = opt.id === rangeId;
          return (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setRangeId(opt.id)}
              className={`min-h-[38px] shrink-0 rounded-full border px-3.5 text-xs font-medium transition-colors ${
                active
                  ? 'border-white/25 bg-white text-black'
                  : 'border-white/[0.10] bg-surface text-ink-secondary hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {(() => {
        const renderBiofeedbackCard = (dragHandle: ReactNode) => (
      <AppCard>
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-1.5">
            {dragHandle}
            <div className="min-w-0">
              <p className="text-xs font-medium text-ink-secondary">
                {metricMeta.label}
              </p>
              <p className="mt-0.5 font-display text-2xl font-semibold text-white tabular-nums">
                {metricStats ? metricMeta.formatValue(metricStats.latest) : '–'}
              </p>
            </div>
          </div>

          {metricStats && (
            <div className="text-right tabular-nums">
              <p className="text-[11px] text-ink-muted">
                Ø {metricMeta.formatValue(metricStats.avg)}
              </p>
              {metricStats.delta !== null && (
                <p className="mt-0.5 font-mono text-xs font-semibold text-ink-secondary">
                  {metricMeta.formatDelta(metricStats.delta)}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Metrik-Auswahl */}
        <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1 clean-scroll">
          {BIOFEEDBACK_METRICS.map((m) => {
            const Icon = m.icon;
            const active = m.key === activeMetric;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => setActiveMetric(m.key)}
                className={`flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-[12px] px-3 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-accent text-white'
                    : 'bg-surface-elevated text-ink-secondary hover:text-white'
                }`}
              >
                <Icon size={14} aria-hidden="true" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="mt-3 h-[148px] animate-pulse rounded-[14px] bg-surface-elevated" />
        ) : filteredMetricSeries.length > 0 ? (
          <CleanAreaChart
            points={filteredMetricSeries}
            stroke={metricMeta.stroke}
            gradientId={metricMeta.fillId}
            formatY={metricMeta.formatValue}
          />
        ) : (
          <div className="mt-4 rounded-[16px] bg-surface-elevated/70 p-4 text-center">
            <p className="text-sm font-medium text-white">
              Noch keine Werte für {metricMeta.label}
            </p>
            <p className="mt-1 text-xs text-ink-secondary">
              Trage Daten unter „Heute“ ein oder importiere deine Health-Connect- oder CSV-Daten.
            </p>
            <div className="mt-3 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={onOpenHeute}
                className="min-h-[42px] rounded-full bg-white px-4 text-xs font-semibold text-black"
              >
                Zu Heute
              </button>
              <button
                type="button"
                onClick={onOpenImportSync}
                className="min-h-[42px] rounded-full bg-surface-pressed px-4 text-xs font-medium text-white"
              >
                Import &amp; Sync
              </button>
            </div>
          </div>
        )}
      </AppCard>
        );

        const renderMuscleVolumeCard = (dragHandle: ReactNode) => (
      <AppCard>
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {dragHandle}
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
              <Layers size={17} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-white">
                Muskelgruppen-Volumen
              </h2>
              <p className="text-xs text-ink-secondary">
                Arbeitssätze &amp; Verteilung je Einheit oder Zeitraum
              </p>
            </div>
          </div>
          {muscleVolumeReport && muscleVolumeReport.totalHardSets > 0 && (
            <div className="shrink-0 text-right font-mono tabular-nums">
              <p className="text-sm font-bold text-white">
                {muscleVolumeReport.totalHardSets} Sätze
              </p>
              <p className="text-[11px] text-ink-muted">
                {formatIntegerDe(Math.round(muscleVolumeReport.totalTonnageKg))} kg
              </p>
            </div>
          )}
        </div>

        {/* Scope-Umschalter: Pro Einheit | Diese Woche (7 T.) | 30 Tage */}
        <div
          role="tablist"
          aria-label="Volumen-Ansicht wählen"
          className="mt-3 grid grid-cols-3 gap-1.5 rounded-[14px] bg-surface-elevated p-1"
        >
          {(
            [
              { id: 'workout', label: 'Pro Einheit' },
              { id: 'week7', label: '7 Tage' },
              { id: 'month30', label: '30 Tage' },
            ] as const
          ).map((tab) => {
            const active = volumeScope === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setVolumeScope(tab.id)}
                className={`min-h-[38px] rounded-[10px] text-xs font-medium transition-colors ${
                  active
                    ? 'bg-white text-black'
                    : 'text-ink-secondary hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Einheiten-Dropdown bei „Pro Einheit“ */}
        {volumeScope === 'workout' && recentWorkouts.length > 0 && (
          <div className="mt-2.5">
            <label htmlFor="verlauf-volume-workout-select" className="sr-only">
              Trainingseinheit für Volumen-Auswertung wählen
            </label>
            <select
              id="verlauf-volume-workout-select"
              value={selectedVolumeWorkoutId ?? ''}
              onChange={(e) =>
                setSelectedVolumeWorkoutId(Number(e.target.value))
              }
              className="min-h-[var(--spacing-touch)] w-full rounded-[14px] border border-white/[0.08] bg-surface-elevated px-3.5 text-sm font-medium text-white focus:border-accent focus:outline-none"
            >
              {recentWorkouts.map((w) => (
                <option key={w.workoutId} value={w.workoutId}>
                  {formatIsoDateDe(w.workoutDate)} · {w.title} ({w.hardSets}{' '}
                  {w.hardSets === 1 ? 'Satz' : 'Sätze'})
                </option>
              ))}
            </select>
          </div>
        )}

        {muscleVolumeReport && muscleVolumeReport.items.length > 0 ? (
          <div className="mt-3 flex flex-col gap-3">
            {/* Anatomie-Heatmap Vorder- & Rückseite (Hellgelb -> Dunkelrot) */}
            <BodyVolumeHeatmap
              items={muscleVolumeReport.items}
              selectedMuscleName={highlightedMuscle}
              onSelectMuscle={setHighlightedMuscle}
              referenceMaxSets={
                volumeScope === 'workout'
                  ? 6
                  : volumeScope === 'week7'
                    ? 12
                    : 30
              }
            />

            {/* Sortierte Volumen-Balken mit Muskel-Illustration & Anteil */}
            <ul className="flex flex-col gap-2">
              {muscleVolumeReport.items.map((item) => {
                const isSelected = highlightedMuscle === item.muscleGroupName;
                const isDimmed =
                  highlightedMuscle !== null && !isSelected;
                const maxSets = muscleVolumeReport.items[0]?.hardSets ?? 1;
                const heatColor = getMuscleHeatColor(
                  item.hardSets,
                  maxSets,
                  volumeScope === 'workout'
                    ? 6
                    : volumeScope === 'week7'
                      ? 12
                      : 30
                );
                return (
                  <li key={item.muscleGroupId}>
                    <button
                      type="button"
                      onClick={() =>
                        setHighlightedMuscle(
                          isSelected ? null : item.muscleGroupName
                        )
                      }
                      className={`flex w-full items-center gap-3 rounded-[14px] border px-3 py-2.5 text-left transition-all ${
                        isSelected
                          ? 'border-white/30 bg-surface-elevated'
                          : 'border-white/[0.06] bg-surface-elevated/70 hover:border-white/15'
                      } ${isDimmed ? 'opacity-50' : ''}`}
                    >
                      <MuscleGroupIllustration
                        muscleName={item.muscleGroupName}
                        size="xs"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-sm font-semibold text-white">
                            {item.muscleGroupName}
                          </span>
                          <span className="shrink-0 font-mono text-xs font-semibold text-white tabular-nums">
                            {item.hardSets}{' '}
                            {item.hardSets === 1 ? 'Satz' : 'Sätze'}{' '}
                            <span className="text-ink-muted">
                              ({item.sharePercent} %)
                            </span>
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${Math.max(6, item.sharePercent)}%`,
                              backgroundColor: heatColor,
                            }}
                          />
                        </div>
                        <p className="mt-1 font-mono text-[11px] text-ink-muted tabular-nums">
                          Tonnage:{' '}
                          {formatIntegerDe(Math.round(item.tonnageKg))} kg
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <div className="mt-4 rounded-[16px] bg-surface-elevated/70 p-4 text-center">
            <p className="text-sm font-medium text-white">
              Keine Arbeitssätze in diesem Zeitraum
            </p>
            <p className="mt-1 text-xs text-ink-secondary">
              Sobald du Sätze im Training loggst, leuchten hier die beanspruchten
              Muskelgruppen nach Volumen auf.
            </p>
            <button
              type="button"
              onClick={onOpenTraining}
              className="mt-3 inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-accent px-4 text-xs font-semibold text-white"
            >
              <span>Zum Training</span>
              <ArrowUpRight size={14} />
            </button>
          </div>
        )}
      </AppCard>
        );

        const renderStrengthCard = (dragHandle: ReactNode) => (
      <AppCard>
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {dragHandle}
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-elevated text-white">
              <Dumbbell size={17} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-white">
                Kraftverlauf
              </h2>
              <p className="text-xs text-ink-secondary">
                Fortschritt je Übung &amp; Setup
              </p>
            </div>
          </div>
          {loggedSetups.length > 0 && (
            <span className="font-mono text-xs text-ink-muted tabular-nums">
              {loggedSetups.length} aktiv
            </span>
          )}
        </div>

        {loggedSetups.length === 0 ? (
          <div className="mt-4 rounded-[16px] bg-surface-elevated/70 p-4 text-center">
            <p className="text-sm font-medium text-white">
              Noch keine Arbeitssätze geloggt
            </p>
            <p className="mt-1 text-xs text-ink-secondary">
              Sobald du dein erstes Training abschließt, siehst du hier Top-Gewicht,
              geschätztes 1RM und Volumen pro Übung.
            </p>
            <button
              type="button"
              onClick={onOpenTraining}
              className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-accent px-4 text-xs font-semibold text-white shadow-[var(--shadow-accent-cta)]"
            >
              <span>Training starten</span>
              <ArrowUpRight size={14} />
            </button>
          </div>
        ) : (
          <>
            {/* Setup-Auswahl */}
            <div className="mt-3">
              <label htmlFor="verlauf-setup-select" className="sr-only">
                Übung und Setup auswählen
              </label>
              <select
                id="verlauf-setup-select"
                value={selectedSetupId ?? ''}
                onChange={(e) => setSelectedSetupId(Number(e.target.value))}
                className="min-h-[var(--spacing-touch)] w-full rounded-[14px] border border-white/[0.08] bg-surface-elevated px-3.5 text-sm font-medium text-white focus:border-accent focus:outline-none"
              >
                {loggedSetups.map((s) => (
                  <option key={s.setupId} value={s.setupId}>
                    {s.exerciseName}
                    {s.machineName ? ` · ${s.machineName}` : ''}
                    {s.setupLabel ? ` (${s.setupLabel})` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Modus-Umschalter */}
            <div className="mt-2.5 grid grid-cols-3 gap-1.5 rounded-[14px] bg-surface-elevated p-1">
              {(
                [
                  { id: 'top_load', label: 'Top-Gewicht' },
                  { id: 'e1rm', label: 'Gesch. 1RM' },
                  { id: 'volume', label: 'Volumen' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStrengthMode(tab.id)}
                  className={`min-h-[36px] rounded-[10px] text-xs font-medium transition-colors ${
                    strengthMode === tab.id
                      ? 'bg-white text-black'
                      : 'text-ink-secondary hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {selectedSetup && (
              <div className="mt-3 flex items-baseline justify-between">
                <span className="text-xs text-ink-secondary">
                  {selectedSetup.sessionCount}{' '}
                  {selectedSetup.sessionCount === 1 ? 'Einheit' : 'Einheiten'}
                </span>
                <span className="font-mono text-xs font-semibold text-white tabular-nums">
                  Bestwert {formatWeightDe(selectedSetup.bestWeightKg)} kg
                </span>
              </div>
            )}

            <CleanAreaChart
              points={strengthSeries}
              stroke="#2F80ED"
              gradientId="grad-strength"
              formatY={(v) =>
                strengthMode === 'volume'
                  ? `${Math.round(v).toLocaleString('de-DE')} kg`
                  : `${formatDecimalDe(v, 1)} kg`
              }
            />

            {/* Einheiten-Historie als saubere gruppierte Liste */}
            <ul className="mt-3 divide-y divide-[var(--color-divider)] rounded-[16px] bg-surface-elevated/60">
              {[...exerciseProgress]
                .reverse()
                .slice(0, 6)
                .map((row) => (
                  <li
                    key={row.workoutId}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-white">
                        {row.workoutTitle}
                      </p>
                      <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                        {formatIsoDateDe(row.workoutDate)} ·{' '}
                        {row.workingSetsCount} Sätze
                      </p>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <p className="font-semibold text-white">
                        {formatWeightDe(row.topLoadKg)} kg × {row.topReps}
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        e1RM {formatDecimalDe(row.estimated1RmKg, 1)} kg
                      </p>
                    </div>
                  </li>
                ))}
            </ul>
          </>
        )}
      </AppCard>
        );

        const boardItems: DraggableBoardItem[] = [
          {
            id: 'biofeedback',
            label: metricMeta.label,
            render: renderBiofeedbackCard,
          },
          {
            id: 'muscle_volume',
            label: 'Muskelgruppen-Volumen',
            render: renderMuscleVolumeCard,
          },
          {
            id: 'strength',
            label: 'Kraftverlauf',
            render: renderStrengthCard,
          },
        ];

        return (
          <DraggableCardBoard
            storageKey="train_thrive_verlauf"
            items={boardItems}
            defaultLandscapeColumns={{
              left: ['biofeedback', 'strength'],
              right: ['muscle_volume'],
            }}
            gapClass="gap-3.5"
          />
        );
      })()}
    </div>
  );
}
