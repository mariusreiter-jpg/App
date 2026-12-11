import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Dumbbell,
  Minus,
  Plus,
  Sparkles,
} from 'lucide-react';
import { AppCard } from '../../components/AppCard';
import { ScoreSelector } from '../../components/ScoreSelector';
import { SourceIcon } from '../../components/SourceIcon';
import { FieldSourceControl } from './FieldSourceControl';
import {
  formatDecimalDe,
  formatDurationMinutesHhMm,
  formatWeightDe,
  parseDeNumberInput,
} from '../../format/deFormat';
import {
  aggregateDayWorkouts,
  type AutoCapableDailyFieldKey,
  type DailyLogRecord,
  type GlucoseUnit,
  type SorenessValue,
} from '../../../data/daily/types';
import type { DailyManualPatch } from '../../../data/daily/dailyRepository';
import { computeSleepMinutesFromTimes } from '../../../data/daily/weekAggregator';
import type { RotationDayRecord } from '../../../data/workout/types';

interface DailyTrackerViewProps {
  log: DailyLogRecord;
  glucoseUnit: GlucoseUnit;
  fallbackBodyweightKg: number | null;
  rotationDays: RotationDayRecord[];
  selectedRotationDayLabel: string | null;
  onSelectRotationDayLabel: (label: string) => void;
  onStartWorkout: () => void;
  onSavePatch: (patch: DailyManualPatch) => Promise<void>;
  onResetToAuto: (field: AutoCapableDailyFieldKey) => Promise<void>;
}

function getScoreTextColor(score: number, inverted = false): string {
  const effective = inverted ? 6 - Math.round(score) : Math.round(score);
  switch (effective) {
    case 1:
      return 'text-score-1';
    case 2:
      return 'text-score-2';
    case 3:
      return 'text-score-3';
    case 4:
      return 'text-score-4';
    default:
      return 'text-score-5';
  }
}

/**
 * Tagesansicht im freigegebenen kompakten Design (Variante B, SPEC Abschnitt 5)
 * in den 5 Tabellen-Abschnitten laut SPEC 3.7, 3.9 & 3.10:
 * Körpergewicht & Wiegezeit, Ernährung, Aktivität, Schlaf, Biofeedback, Biometrie.
 */
export function DailyTrackerView({
  log,
  glucoseUnit,
  fallbackBodyweightKg,
  rotationDays,
  selectedRotationDayLabel,
  onSelectRotationDayLabel,
  onStartWorkout,
  onSavePatch,
  onResetToAuto,
}: DailyTrackerViewProps) {
  // Lokale Entwurfs-Strings für saubere deutsche Komma- & Texteingabe (onBlur / Enter speichern)
  const [weightInput, setWeightInput] = useState('');
  const [weighTimeInput, setWeighTimeInput] = useState('');
  const [caloriesInput, setCaloriesInput] = useState('');
  const [proteinInput, setProteinInput] = useState('');
  const [carbsInput, setCarbsInput] = useState('');
  const [fatInput, setFatInput] = useState('');
  const [cravingsInput, setCravingsInput] = useState('');
  const [offPlanInput, setOffPlanInput] = useState('');
  const [digestionInput, setDigestionInput] = useState('');
  const [stepsInput, setStepsInput] = useState('');
  const [cardioInput, setCardioInput] = useState('');
  const [sleepHoursInput, setSleepHoursInput] = useState('');
  const [sleepMinsInput, setSleepMinsInput] = useState('');
  const [bedtimeInput, setBedtimeInput] = useState('');
  const [waketimeInput, setWaketimeInput] = useState('');
  const [rhrInput, setRhrInput] = useState('');
  const [hrvInput, setHrvInput] = useState('');
  const [bpSysInput, setBpSysInput] = useState('');
  const [bpDiaInput, setBpDiaInput] = useState('');
  const [glucoseInput, setGlucoseInput] = useState('');

  useEffect(() => {
    setWeightInput(
      log.bodyweightKg !== null ? formatWeightDe(log.bodyweightKg) : ''
    );
    setWeighTimeInput(log.weighInTime ?? '');
    setCaloriesInput(log.caloriesKcal !== null ? String(log.caloriesKcal) : '');
    setProteinInput(
      log.proteinG !== null ? String(Math.round(log.proteinG)) : ''
    );
    setCarbsInput(log.carbsG !== null ? String(Math.round(log.carbsG)) : '');
    setFatInput(log.fatG !== null ? String(Math.round(log.fatG)) : '');
    setCravingsInput(log.cravingsText ?? '');
    setOffPlanInput(log.offPlanMealsText ?? '');
    setDigestionInput(log.digestionIssuesText ?? '');
    setStepsInput(log.steps !== null ? String(log.steps) : '');
    setCardioInput(log.cardioMinutes !== null ? String(log.cardioMinutes) : '');

    if (log.sleepDurationMinutes !== null) {
      const h = Math.floor(log.sleepDurationMinutes / 60);
      const m = log.sleepDurationMinutes % 60;
      setSleepHoursInput(String(h));
      setSleepMinsInput(String(m).padStart(2, '0'));
    } else {
      setSleepHoursInput('');
      setSleepMinsInput('');
    }

    setBedtimeInput(log.bedtime ?? '');
    setWaketimeInput(log.waketime ?? '');
    setRhrInput(log.restingHrBpm !== null ? String(log.restingHrBpm) : '');
    setHrvInput(
      log.hrvMs !== null ? formatDecimalDe(log.hrvMs, 1) : ''
    );
    setBpSysInput(log.bpSystolic !== null ? String(log.bpSystolic) : '');
    setBpDiaInput(log.bpDiastolic !== null ? String(log.bpDiastolic) : '');
    setGlucoseInput(
      log.bloodGlucose !== null ? formatDecimalDe(log.bloodGlucose, 1) : ''
    );
  }, [log]);

  const commitWeight = async () => {
    const parsed = parseDeNumberInput(weightInput);
    if (parsed !== null && parsed > 20 && parsed < 300) {
      const rounded = Number(parsed.toFixed(1));
      if (rounded !== log.bodyweightKg) {
        await onSavePatch({ bodyweightKg: rounded });
      } else {
        setWeightInput(formatWeightDe(rounded));
      }
    } else if (weightInput.trim() === '' && log.bodyweightKg !== null) {
      await onSavePatch({ bodyweightKg: null });
    } else if (log.bodyweightKg !== null) {
      setWeightInput(formatWeightDe(log.bodyweightKg));
    }
  };

  const stepWeight = async (delta: number) => {
    const base = log.bodyweightKg ?? fallbackBodyweightKg ?? 90.0;
    const next = Number(Math.max(30, Math.min(250, base + delta)).toFixed(1));
    await onSavePatch({ bodyweightKg: next });
  };

  const commitWeighInTime = async (nextVal: string) => {
    setWeighTimeInput(nextVal);
    const cleaned = nextVal.trim() || null;
    if (cleaned !== log.weighInTime) {
      await onSavePatch({ weighInTime: cleaned });
    }
  };

  const commitSleepDuration = async (nextH: string, nextM: string) => {
    const hTrim = nextH.trim();
    const mTrim = nextM.trim();
    if (!hTrim && !mTrim) {
      if (log.sleepDurationMinutes !== null) {
        await onSavePatch({ sleepDurationMinutes: null });
      }
      return;
    }
    const hours = Math.max(0, Math.min(24, Number(hTrim || '0')));
    const mins = Math.max(0, Math.min(59, Number(mTrim || '0')));
    if (!Number.isFinite(hours) || !Number.isFinite(mins)) return;
    const total = Math.round(hours) * 60 + Math.round(mins);
    if (total !== log.sleepDurationMinutes) {
      await onSavePatch({ sleepDurationMinutes: total });
    }
  };

  const computedSleepFromTimes = computeSleepMinutesFromTimes(
    bedtimeInput,
    waketimeInput
  );

  const dayWorkoutAgg = aggregateDayWorkouts(log.workouts);
  const activeDayChoice =
    selectedRotationDayLabel ?? rotationDays[0]?.label ?? 'PUSH A';

  return (
    <div className="flex flex-col gap-2.5">
      {/* ===== KÖRPERGEWICHT & WIEGEZEIT (immer manuell, automatische Wiegezeit) ===== */}
      <AppCard className="p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-ink-secondary">
            Körpergewicht (kg)
          </span>
          <FieldSourceControl source={log.fieldSources.bodyweight_kg} />
        </div>

        <div className="mt-2 flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--color-accent-border)] bg-surface-elevated px-3 py-1.5 shadow-[var(--shadow-accent-ring)]">
          <div className="flex min-w-0 flex-1 items-baseline gap-1.5">
            <input
              type="text"
              inputMode="decimal"
              value={weightInput}
              onChange={(e) => setWeightInput(e.target.value)}
              onBlur={() => void commitWeight()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur();
                }
              }}
              aria-label="Körpergewicht in Kilogramm"
              placeholder={
                fallbackBodyweightKg !== null
                  ? formatWeightDe(fallbackBodyweightKg)
                  : 'z. B. 104,4'
              }
              className="min-h-[40px] w-full min-w-0 flex-1 bg-transparent font-mono text-2xl font-bold text-ink tabular-nums placeholder:text-ink-muted focus:outline-none"
            />
            <span className="shrink-0 font-mono text-sm font-medium text-ink-secondary">
              kg
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => void stepWeight(-0.1)}
              aria-label="Körpergewicht um 0,1 kg verringern"
              className="flex min-h-[var(--spacing-touch)] min-w-[var(--spacing-touch)] items-center justify-center rounded-[var(--radius-sm)] border border-hairline bg-surface text-ink transition-colors hover:bg-surface-pressed focus-visible:outline-2 focus-visible:outline-accent"
            >
              <Minus size={18} />
            </button>
            <button
              type="button"
              onClick={() => void stepWeight(0.1)}
              aria-label="Körpergewicht um 0,1 kg erhöhen"
              className="flex min-h-[var(--spacing-touch)] min-w-[var(--spacing-touch)] items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-accent-border)] bg-accent-soft text-accent transition-colors hover:bg-accent hover:text-ink-on-accent focus-visible:outline-2 focus-visible:outline-accent"
            >
              <Plus size={18} />
            </button>
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[var(--color-divider)] pt-2">
          <div className="flex items-center gap-1.5 text-xs text-ink-secondary">
            <Clock size={13} className="text-ink-muted" aria-hidden="true" />
            <span>Wiegezeit (auto beim Eintragen)</span>
          </div>
          <div className="flex items-center gap-2">
            {log.fieldSources.weigh_in_time && (
              <SourceIcon source={log.fieldSources.weigh_in_time} />
            )}
            <input
              type="time"
              value={weighTimeInput}
              onChange={(e) => void commitWeighInTime(e.target.value)}
              aria-label="Zeit des Wiegens"
              className="min-h-[40px] rounded-[var(--radius-sm)] border border-hairline bg-surface-elevated px-2.5 font-mono text-sm font-semibold text-ink tabular-nums focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>
        </div>
      </AppCard>

      {/* ===== ABSCHNITT 1: ERNÄHRUNG (GEGESSENE KALORIEN & MAKROS + HUNGER) ===== */}
      <AppCard className="p-3">
        <div className="mb-1 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-ink">Ernährung</h2>
            <p className="text-[11px] text-ink-muted">
              Tatsächlich gegessen · Health Connect oder manuell
            </p>
          </div>
          <FieldSourceControl source={log.fieldSources.hunger_score} />
        </div>

        {/* Gegessene Kalorien & Makronährstoffe */}
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          {/* Gegessene Kalorien */}
          <div className="rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2.5">
            <div className="flex items-center justify-between gap-1">
              <label
                htmlFor="daily-calories"
                className="text-xs font-medium text-ink-secondary"
              >
                Gegessen (kcal)
              </label>
              <FieldSourceControl
                source={log.fieldSources.calories_kcal}
                autoCapable
                hasCachedAutoValue={Boolean(log.autoCache.calories_kcal)}
                onResetToAuto={() => void onResetToAuto('calories_kcal')}
              />
            </div>
            <input
              id="daily-calories"
              type="text"
              inputMode="numeric"
              value={caloriesInput}
              onChange={(e) =>
                setCaloriesInput(e.target.value.replace(/[^\d]/g, ''))
              }
              onBlur={() => {
                const next = caloriesInput.trim() ? Number(caloriesInput) : null;
                if (next !== log.caloriesKcal) {
                  void onSavePatch({ caloriesKcal: next });
                }
              }}
              placeholder="z. B. 2350"
              className="mt-1.5 min-h-[40px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface px-2.5 font-mono text-base font-bold text-ink tabular-nums placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>

          {/* Eiweiß */}
          <div className="rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2.5">
            <div className="flex items-center justify-between gap-1">
              <label
                htmlFor="daily-protein"
                className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary"
              >
                <span className="h-2 w-2 rounded-full bg-[#2F80ED]" />
                <span>Eiweiß (g)</span>
              </label>
              <FieldSourceControl
                source={log.fieldSources.protein_g}
                autoCapable
                hasCachedAutoValue={Boolean(log.autoCache.protein_g)}
                onResetToAuto={() => void onResetToAuto('protein_g')}
              />
            </div>
            <input
              id="daily-protein"
              type="text"
              inputMode="decimal"
              value={proteinInput}
              onChange={(e) => setProteinInput(e.target.value)}
              onBlur={() => {
                const next = parseDeNumberInput(proteinInput);
                if (next !== log.proteinG) {
                  void onSavePatch({ proteinG: next });
                }
              }}
              placeholder="z. B. 200"
              className="mt-1.5 min-h-[40px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface px-2.5 font-mono text-base font-bold text-ink tabular-nums placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>

          {/* Kohlenhydrate */}
          <div className="rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2.5">
            <div className="flex items-center justify-between gap-1">
              <label
                htmlFor="daily-carbs"
                className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary"
              >
                <span className="h-2 w-2 shrink-0 rounded-full bg-[#34D399]" />
                <span className="truncate">Kohlenhydrate (g)</span>
              </label>
              <FieldSourceControl
                source={log.fieldSources.carbs_g}
                autoCapable
                hasCachedAutoValue={Boolean(log.autoCache.carbs_g)}
                onResetToAuto={() => void onResetToAuto('carbs_g')}
              />
            </div>
            <input
              id="daily-carbs"
              type="text"
              inputMode="decimal"
              value={carbsInput}
              onChange={(e) => setCarbsInput(e.target.value)}
              onBlur={() => {
                const next = parseDeNumberInput(carbsInput);
                if (next !== log.carbsG) {
                  void onSavePatch({ carbsG: next });
                }
              }}
              placeholder="z. B. 250"
              className="mt-1.5 min-h-[40px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface px-2.5 font-mono text-base font-bold text-ink tabular-nums placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>

          {/* Fett */}
          <div className="rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2.5">
            <div className="flex items-center justify-between gap-1">
              <label
                htmlFor="daily-fat"
                className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary"
              >
                <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
                <span>Fett (g)</span>
              </label>
              <FieldSourceControl
                source={log.fieldSources.fat_g}
                autoCapable
                hasCachedAutoValue={Boolean(log.autoCache.fat_g)}
                onResetToAuto={() => void onResetToAuto('fat_g')}
              />
            </div>
            <input
              id="daily-fat"
              type="text"
              inputMode="decimal"
              value={fatInput}
              onChange={(e) => setFatInput(e.target.value)}
              onBlur={() => {
                const next = parseDeNumberInput(fatInput);
                if (next !== log.fatG) {
                  void onSavePatch({ fatG: next });
                }
              }}
              placeholder="z. B. 60"
              className="mt-1.5 min-h-[40px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface px-2.5 font-mono text-base font-bold text-ink tabular-nums placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-2.5 border-t border-[var(--color-divider)] pt-1.5">
          <ScoreSelector
            label="Hunger"
            value={log.hungerScore}
            onChange={(val) => void onSavePatch({ hungerScore: val })}
            onClear={() => void onSavePatch({ hungerScore: null })}
            styleMode="numbers"
            density="compact"
            inverted
            invertedHint="1 niedrig · 5 hoch"
          />
        </div>

        <div className="mt-2 space-y-2 border-t border-[var(--color-divider)] pt-2.5">
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label
                htmlFor="daily-cravings"
                className="text-xs font-medium text-ink-secondary"
              >
                Heißhunger
              </label>
              {log.fieldSources.cravings_text && (
                <SourceIcon source={log.fieldSources.cravings_text} showLabel />
              )}
            </div>
            <input
              id="daily-cravings"
              type="text"
              value={cravingsInput}
              onChange={(e) => setCravingsInput(e.target.value)}
              onBlur={() => {
                const next = cravingsInput.trim() || null;
                if (next !== log.cravingsText) {
                  void onSavePatch({ cravingsText: next });
                }
              }}
              placeholder="– (kein Eintrag)"
              className="min-h-[var(--spacing-touch)] w-full rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-3 text-sm text-ink placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label
                htmlFor="daily-offplan"
                className="text-xs font-medium text-ink-secondary"
              >
                Außerhalb von Plan Mahlzeiten
              </label>
              {log.fieldSources.off_plan_meals_text && (
                <SourceIcon
                  source={log.fieldSources.off_plan_meals_text}
                  showLabel
                />
              )}
            </div>
            <input
              id="daily-offplan"
              type="text"
              value={offPlanInput}
              onChange={(e) => setOffPlanInput(e.target.value)}
              onBlur={() => {
                const next = offPlanInput.trim() || null;
                if (next !== log.offPlanMealsText) {
                  void onSavePatch({ offPlanMealsText: next });
                }
              }}
              placeholder="– (im Plan)"
              className="min-h-[var(--spacing-touch)] w-full rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-3 text-sm text-ink placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label
                htmlFor="daily-digestion"
                className="text-xs font-medium text-ink-secondary"
              >
                Verdauungsprobleme?
              </label>
              {log.fieldSources.digestion_issues_text && (
                <SourceIcon
                  source={log.fieldSources.digestion_issues_text}
                  showLabel
                />
              )}
            </div>
            <input
              id="daily-digestion"
              type="text"
              value={digestionInput}
              onChange={(e) => setDigestionInput(e.target.value)}
              onBlur={() => {
                const next = digestionInput.trim() || null;
                if (next !== log.digestionIssuesText) {
                  void onSavePatch({ digestionIssuesText: next });
                }
              }}
              placeholder="– (keine)"
              className="min-h-[var(--spacing-touch)] w-full rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-3 text-sm text-ink placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>
        </div>
      </AppCard>

      {/* ===== ABSCHNITT 2: AKTIVITÄT ===== */}
      <AppCard className="p-3">
        <h2 className="text-sm font-semibold text-ink">Aktivität</h2>

        <div className="mt-2.5 grid grid-cols-2 gap-2">
          {/* Schritte */}
          <div className="rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2.5">
            <div className="flex items-center justify-between gap-1">
              <label
                htmlFor="daily-steps"
                className="text-xs font-medium text-ink-secondary"
              >
                Schritte
              </label>
              <FieldSourceControl
                source={log.fieldSources.steps}
                autoCapable
                hasCachedAutoValue={Boolean(log.autoCache.steps)}
                onResetToAuto={() => void onResetToAuto('steps')}
              />
            </div>
            <input
              id="daily-steps"
              type="text"
              inputMode="numeric"
              value={stepsInput}
              onChange={(e) => setStepsInput(e.target.value.replace(/[^\d]/g, ''))}
              onBlur={() => {
                const next = stepsInput.trim() ? Number(stepsInput) : null;
                if (next !== log.steps) {
                  void onSavePatch({ steps: next });
                }
              }}
              placeholder="z. B. 12500"
              className="mt-1.5 min-h-[40px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface px-2.5 font-mono text-base font-bold text-ink tabular-nums placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>

          {/* Cardio */}
          <div className="rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2.5">
            <div className="flex items-center justify-between gap-1">
              <label
                htmlFor="daily-cardio"
                className="text-xs font-medium text-ink-secondary"
              >
                Cardio (min)
              </label>
              <FieldSourceControl
                source={log.fieldSources.cardio_minutes}
                autoCapable
                hasCachedAutoValue={Boolean(log.autoCache.cardio_minutes)}
                onResetToAuto={() => void onResetToAuto('cardio_minutes')}
              />
            </div>
            <input
              id="daily-cardio"
              type="text"
              inputMode="numeric"
              value={cardioInput}
              onChange={(e) => setCardioInput(e.target.value.replace(/[^\d]/g, ''))}
              onBlur={() => {
                const next = cardioInput.trim() ? Number(cardioInput) : null;
                if (next !== log.cardioMinutes) {
                  void onSavePatch({ cardioMinutes: next });
                }
              }}
              placeholder="z. B. 25"
              className="mt-1.5 min-h-[40px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface px-2.5 font-mono text-base font-bold text-ink tabular-nums placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>
        </div>

        {/* Einzelne Health-Connect-Trainings des Tages (SPEC 3.7) */}
        {log.hcExerciseSessions.length > 0 && (
          <div className="mt-2.5 border-t border-[var(--color-divider)] pt-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink-secondary">
                Band-Trainings (Health Connect)
              </span>
              <SourceIcon source="health_connect" showLabel />
            </div>
            <ul className="mt-1.5 divide-y divide-[var(--color-divider)] rounded-[var(--radius-control)] border border-hairline bg-surface-elevated">
              {log.hcExerciseSessions.map((session) => (
                <li
                  key={session.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink">
                      {session.label}
                      {session.title && session.title !== session.label
                        ? ` · ${session.title}`
                        : ''}
                    </p>
                    <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                      {session.startTime}–{session.endTime}
                      {session.sourceApp ? ` · ${session.sourceApp}` : ''}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span
                      className={`block font-mono text-xs font-bold tabular-nums ${
                        session.countedAsCardio
                          ? 'text-accent-secondary'
                          : 'text-ink-muted'
                      }`}
                    >
                      {session.durationMinutes} min
                    </span>
                    <span
                      className={`block text-[10px] ${
                        session.countedAsCardio
                          ? 'text-accent'
                          : 'text-ink-muted'
                      }`}
                    >
                      {session.countedAsCardio ? 'Cardio' : 'kein Cardio'}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Automatische Brücke A <-> B: verknüpfte Workouts über daily_log_id */}
        <div className="mt-2.5 border-t border-[var(--color-divider)] pt-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
              <Dumbbell size={13} className="text-accent" aria-hidden="true" />
              <span>Krafttraining (verknüpft)</span>
            </span>
            {dayWorkoutAgg.avgRating !== null && (
              <span
                className={`font-mono text-xs font-bold tabular-nums ${getScoreTextColor(
                  dayWorkoutAgg.avgRating
                )}`}
              >
                Leistung {formatDecimalDe(dayWorkoutAgg.avgRating, 1)}/5
              </span>
            )}
          </div>

          {dayWorkoutAgg.hasWorkout ? (
            <div className="mt-1.5 rounded-[var(--radius-control)] border border-[var(--color-accent-border)] bg-accent-soft p-2.5">
              <p className="text-sm font-bold text-ink">
                {dayWorkoutAgg.titlesJoined}
              </p>
              {dayWorkoutAgg.notesJoined && (
                <p className="mt-0.5 text-xs text-ink-secondary">
                  Hinweis: {dayWorkoutAgg.notesJoined}
                </p>
              )}
            </div>
          ) : (
            <p className="mt-1 text-xs text-ink-muted">
              Noch kein Workout an diesem Tag geloggt.
            </p>
          )}
        </div>
      </AppCard>

      {/* ===== ABSCHNITT 3: SCHLAF ===== */}
      <AppCard className="p-3">
        <h2 className="text-sm font-semibold text-ink">Schlaf</h2>

        {/* Schlafdauer */}
        <div className="mt-2 rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-ink-secondary">
              Schlafdauer (std:min)
            </span>
            <FieldSourceControl
              source={log.fieldSources.sleep_duration_minutes}
              autoCapable
              hasCachedAutoValue={Boolean(log.autoCache.sleep_duration_minutes)}
              onResetToAuto={() => void onResetToAuto('sleep_duration_minutes')}
            />
          </div>

          <div className="mt-1.5 flex items-center gap-2">
            <div className="flex items-center gap-1">
              <input
                type="text"
                inputMode="numeric"
                value={sleepHoursInput}
                onChange={(e) =>
                  setSleepHoursInput(e.target.value.replace(/[^\d]/g, '').slice(0, 2))
                }
                onBlur={() => void commitSleepDuration(sleepHoursInput, sleepMinsInput)}
                aria-label="Schlafdauer Stunden"
                placeholder="08"
                className="min-h-[44px] w-14 rounded-[var(--radius-sm)] border border-hairline bg-surface px-2 text-center font-mono text-base font-bold text-ink tabular-nums placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
              />
              <span className="font-mono text-sm font-bold text-ink-muted">:</span>
              <input
                type="text"
                inputMode="numeric"
                value={sleepMinsInput}
                onChange={(e) =>
                  setSleepMinsInput(e.target.value.replace(/[^\d]/g, '').slice(0, 2))
                }
                onBlur={() => void commitSleepDuration(sleepHoursInput, sleepMinsInput)}
                aria-label="Schlafdauer Minuten"
                placeholder="00"
                className="min-h-[44px] w-14 rounded-[var(--radius-sm)] border border-hairline bg-surface px-2 text-center font-mono text-base font-bold text-ink tabular-nums placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
              />
              <span className="ml-1 text-xs text-ink-muted">Std</span>
            </div>

            {computedSleepFromTimes !== null &&
              computedSleepFromTimes !== log.sleepDurationMinutes && (
                <button
                  type="button"
                  onClick={() =>
                    void onSavePatch({
                      sleepDurationMinutes: computedSleepFromTimes,
                    })
                  }
                  className="ml-auto inline-flex min-h-[36px] items-center gap-1 rounded-[var(--radius-sm)] border border-hairline bg-surface px-2.5 text-[11px] font-semibold text-accent-secondary hover:border-accent-secondary hover:text-ink"
                >
                  <Sparkles size={12} aria-hidden="true" />
                  <span>
                    {formatDurationMinutesHhMm(computedSleepFromTimes)} übernehmen
                  </span>
                </button>
              )}
          </div>
        </div>

        {/* Schlafenszeit & Weckzeit */}
        <div className="mt-2 grid grid-cols-2 gap-2">
          <div className="rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2.5">
            <div className="flex items-center justify-between gap-1">
              <label
                htmlFor="daily-bedtime"
                className="text-xs font-medium text-ink-secondary"
              >
                Schlafenszeit
              </label>
              <FieldSourceControl
                source={log.fieldSources.bedtime}
                autoCapable
                hasCachedAutoValue={Boolean(log.autoCache.bedtime)}
                onResetToAuto={() => void onResetToAuto('bedtime')}
              />
            </div>
            <input
              id="daily-bedtime"
              type="time"
              value={bedtimeInput}
              onChange={(e) => {
                const val = e.target.value;
                setBedtimeInput(val);
                void onSavePatch({ bedtime: val || null });
              }}
              className="mt-1.5 min-h-[40px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface px-2.5 font-mono text-sm font-bold text-ink tabular-nums focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>

          <div className="rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2.5">
            <div className="flex items-center justify-between gap-1">
              <label
                htmlFor="daily-waketime"
                className="text-xs font-medium text-ink-secondary"
              >
                Weckzeit
              </label>
              <FieldSourceControl
                source={log.fieldSources.waketime}
                autoCapable
                hasCachedAutoValue={Boolean(log.autoCache.waketime)}
                onResetToAuto={() => void onResetToAuto('waketime')}
              />
            </div>
            <input
              id="daily-waketime"
              type="time"
              value={waketimeInput}
              onChange={(e) => {
                const val = e.target.value;
                setWaketimeInput(val);
                void onSavePatch({ waketime: val || null });
              }}
              className="mt-1.5 min-h-[40px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface px-2.5 font-mono text-sm font-bold text-ink tabular-nums focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>
        </div>

        {/* Schlafqualität */}
        <div className="mt-2 border-t border-[var(--color-divider)] pt-1.5">
          <div className="flex items-center justify-end">
            <FieldSourceControl source={log.fieldSources.sleep_quality_score} />
          </div>
          <ScoreSelector
            label="Schlafqualität"
            value={log.sleepQualityScore}
            onChange={(val) => void onSavePatch({ sleepQualityScore: val })}
            onClear={() => void onSavePatch({ sleepQualityScore: null })}
            styleMode="numbers"
            density="compact"
          />
        </div>
      </AppCard>

      {/* ===== ABSCHNITT 4: BIOFEEDBACK ===== */}
      <AppCard className="p-3">
        <div className="mb-1 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">Biofeedback</h2>
          <SourceIcon source="manual" showLabel />
        </div>

        <div className="divide-y divide-[var(--color-divider)]">
          <ScoreSelector
            label="Energie"
            value={log.energyScore}
            onChange={(val) => void onSavePatch({ energyScore: val })}
            onClear={() => void onSavePatch({ energyScore: null })}
            styleMode="numbers"
            density="compact"
          />
          <ScoreSelector
            label="Stimmung"
            value={log.moodScore}
            onChange={(val) => void onSavePatch({ moodScore: val })}
            onClear={() => void onSavePatch({ moodScore: null })}
            styleMode="numbers"
            density="compact"
          />
          <ScoreSelector
            label="Stress"
            value={log.stressScore}
            onChange={(val) => void onSavePatch({ stressScore: val })}
            onClear={() => void onSavePatch({ stressScore: null })}
            styleMode="numbers"
            density="compact"
            inverted
            invertedHint="1 ruhig · 5 hoch"
          />
          <ScoreSelector
            label="Regeneration"
            value={log.recoveryScore}
            onChange={(val) => void onSavePatch({ recoveryScore: val })}
            onClear={() => void onSavePatch({ recoveryScore: null })}
            styleMode="numbers"
            density="compact"
          />
        </div>

        <div className="mt-2 flex items-center justify-between gap-2 border-t border-[var(--color-divider)] pt-2">
          <div>
            <span className="block text-sm font-medium text-ink">
              Muskelkater
            </span>
            <span className="block text-[11px] text-ink-muted">
              Erneut tippen leert Auswahl
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(['Nein', 'Ja'] as const).map((choice: SorenessValue) => {
              const active = log.soreness === choice;
              return (
                <button
                  key={choice}
                  type="button"
                  onClick={() =>
                    void onSavePatch({
                      soreness: active ? null : choice,
                    })
                  }
                  className={`min-h-[var(--spacing-touch)] min-w-[68px] rounded-[var(--radius-control)] border px-3 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                    active
                      ? choice === 'Ja'
                        ? 'border-score-2 bg-surface-pressed text-score-2'
                        : 'border-[var(--color-accent-border)] bg-accent-soft text-accent'
                      : 'border-hairline bg-surface-elevated text-ink-secondary hover:text-ink'
                  }`}
                >
                  {choice}
                </button>
              );
            })}
          </div>
        </div>
      </AppCard>

      {/* ===== ABSCHNITT 5: BIOMETRIE ===== */}
      <AppCard className="p-3">
        <h2 className="text-sm font-semibold text-ink">Biometrie</h2>

        <div className="mt-2.5 grid grid-cols-2 gap-2">
          {/* Ruhepuls */}
          <div className="rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2.5">
            <div className="flex items-center justify-between gap-1">
              <label
                htmlFor="daily-rhr"
                className="text-xs font-medium text-ink-secondary"
              >
                Ruhepuls (bpm)
              </label>
              <FieldSourceControl
                source={log.fieldSources.resting_hr_bpm}
                autoCapable
                hasCachedAutoValue={Boolean(log.autoCache.resting_hr_bpm)}
                onResetToAuto={() => void onResetToAuto('resting_hr_bpm')}
              />
            </div>
            <input
              id="daily-rhr"
              type="text"
              inputMode="numeric"
              value={rhrInput}
              onChange={(e) => setRhrInput(e.target.value.replace(/[^\d]/g, ''))}
              onBlur={() => {
                const next = rhrInput.trim() ? Number(rhrInput) : null;
                if (next !== log.restingHrBpm) {
                  void onSavePatch({ restingHrBpm: next });
                }
              }}
              placeholder="z. B. 54"
              className="mt-1.5 min-h-[40px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface px-2.5 font-mono text-base font-bold text-ink tabular-nums placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>

          {/* HRV */}
          <div className="rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2.5">
            <div className="flex items-center justify-between gap-1">
              <label
                htmlFor="daily-hrv"
                className="text-xs font-medium text-ink-secondary"
              >
                HRV (ms)
              </label>
              <FieldSourceControl
                source={log.fieldSources.hrv_ms}
                autoCapable
                hasCachedAutoValue={Boolean(log.autoCache.hrv_ms)}
                onResetToAuto={() => void onResetToAuto('hrv_ms')}
              />
            </div>
            <input
              id="daily-hrv"
              type="text"
              inputMode="decimal"
              value={hrvInput}
              onChange={(e) => setHrvInput(e.target.value)}
              onBlur={() => {
                const next = parseDeNumberInput(hrvInput);
                if (next !== log.hrvMs) {
                  void onSavePatch({ hrvMs: next });
                }
              }}
              placeholder="z. B. 48"
              className="mt-1.5 min-h-[40px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface px-2.5 font-mono text-base font-bold text-ink tabular-nums placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>
        </div>

        {/* Blutdruck sys/dia & Nüchternblutzucker */}
        <div className="mt-2 grid grid-cols-1 gap-2">
          <div className="rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-ink-secondary">
                Blutdruck (sys / dia mmHg)
              </span>
              <FieldSourceControl
                source={
                  log.fieldSources.bp_systolic ?? log.fieldSources.bp_diastolic
                }
              />
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                value={bpSysInput}
                onChange={(e) =>
                  setBpSysInput(e.target.value.replace(/[^\d]/g, '').slice(0, 3))
                }
                onBlur={() => {
                  const next = bpSysInput.trim() ? Number(bpSysInput) : null;
                  if (next !== log.bpSystolic) {
                    void onSavePatch({ bpSystolic: next });
                  }
                }}
                aria-label="Blutdruck systolisch"
                placeholder="122"
                className="min-h-[44px] w-20 rounded-[var(--radius-sm)] border border-hairline bg-surface px-2.5 text-center font-mono text-base font-bold text-ink tabular-nums placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
              />
              <span className="font-mono text-base font-bold text-ink-muted">/</span>
              <input
                type="text"
                inputMode="numeric"
                value={bpDiaInput}
                onChange={(e) =>
                  setBpDiaInput(e.target.value.replace(/[^\d]/g, '').slice(0, 3))
                }
                onBlur={() => {
                  const next = bpDiaInput.trim() ? Number(bpDiaInput) : null;
                  if (next !== log.bpDiastolic) {
                    void onSavePatch({ bpDiastolic: next });
                  }
                }}
                aria-label="Blutdruck diastolisch"
                placeholder="72"
                className="min-h-[44px] w-20 rounded-[var(--radius-sm)] border border-hairline bg-surface px-2.5 text-center font-mono text-base font-bold text-ink tabular-nums placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
              />
              <span className="ml-auto font-mono text-xs text-ink-muted tabular-nums">
                {log.bpSystolic !== null && log.bpDiastolic !== null
                  ? `${log.bpSystolic}/${log.bpDiastolic} mmHg`
                  : 'mmHg'}
              </span>
            </div>
          </div>

          <div className="rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="daily-glucose"
                className="text-xs font-medium text-ink-secondary"
              >
                Nüchternblutzucker ({glucoseUnit})
              </label>
              <FieldSourceControl source={log.fieldSources.blood_glucose} />
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                id="daily-glucose"
                type="text"
                inputMode="decimal"
                value={glucoseInput}
                onChange={(e) => setGlucoseInput(e.target.value)}
                onBlur={() => {
                  const next = parseDeNumberInput(glucoseInput);
                  if (next !== log.bloodGlucose) {
                    void onSavePatch({ bloodGlucose: next });
                  }
                }}
                placeholder={glucoseUnit === 'mmol/L' ? 'z. B. 4,9' : 'z. B. 88'}
                className="min-h-[44px] w-28 rounded-[var(--radius-sm)] border border-hairline bg-surface px-2.5 font-mono text-base font-bold text-ink tabular-nums placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
              />
              <span className="font-mono text-xs font-medium text-ink-secondary">
                {glucoseUnit}
              </span>
            </div>
          </div>
        </div>
      </AppCard>

      {/* ===== UNTERES DRITTEL: SCHNELLSTART TRAININGSEINHEIT (echte SQLite-Trainingstage) ===== */}
      {rotationDays.length > 0 && (
        <AppCard className="p-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">
              Trainingstag starten
            </h2>
            <span className="text-[11px] text-ink-muted">
              Freie Auswahl
            </span>
          </div>

          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {rotationDays.map((day) => {
              const active = day.label === activeDayChoice;
              return (
                <button
                  key={day.id}
                  type="button"
                  onClick={() => onSelectRotationDayLabel(day.label)}
                  className={`min-h-[var(--spacing-touch)] truncate rounded-[var(--radius-control)] border px-2 text-xs font-bold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                    active
                      ? 'border-[var(--color-accent-border)] bg-accent-soft text-ink shadow-[var(--shadow-accent-ring)]'
                      : 'border-hairline bg-surface-elevated text-ink-secondary hover:text-ink'
                  }`}
                >
                  {day.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onStartWorkout}
            className="relative mt-3 flex min-h-[var(--spacing-touch-lg)] w-full items-center justify-center rounded-[var(--radius-control)] bg-accent px-12 text-sm font-bold tracking-wide text-ink-on-accent shadow-[var(--shadow-accent-cta)] transition-transform duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <span className="truncate whitespace-nowrap">
              {activeDayChoice} öffnen
            </span>
            <ArrowRight
              size={18}
              strokeWidth={2.5}
              className="absolute right-4 shrink-0"
            />
          </button>
        </AppCard>
      )}
    </div>
  );
}
