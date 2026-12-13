import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Check,
  Clock,
  Dumbbell,
  GripVertical,
  Minus,
  Plus,
  RotateCcw,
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

type DailySectionId =
  | 'weight'
  | 'nutrition'
  | 'activity'
  | 'sleep'
  | 'biofeedback'
  | 'biometry'
  | 'training';

const DEFAULT_SECTION_ORDER: DailySectionId[] = [
  'weight',
  'nutrition',
  'activity',
  'sleep',
  'biofeedback',
  'biometry',
  'training',
];

const SECTION_LABELS: Record<DailySectionId, string> = {
  weight: 'Körpergewicht & Wiegezeit',
  nutrition: 'Ernährung',
  activity: 'Aktivität',
  sleep: 'Schlaf',
  biofeedback: 'Biofeedback',
  biometry: 'Biometrie',
  training: 'Trainingstag starten',
};

const SECTION_ORDER_STORAGE_KEY = 'eisen_daily_section_order_v1';

function readStoredSectionOrder(): DailySectionId[] {
  try {
    const raw = localStorage.getItem(SECTION_ORDER_STORAGE_KEY);
    if (!raw) return [...DEFAULT_SECTION_ORDER];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_SECTION_ORDER];
    const validSet = new Set<DailySectionId>(DEFAULT_SECTION_ORDER);
    const cleaned = parsed.filter(
      (id): id is DailySectionId =>
        typeof id === 'string' && validSet.has(id as DailySectionId)
    );
    const unique = Array.from(new Set(cleaned));
    for (const defId of DEFAULT_SECTION_ORDER) {
      if (!unique.includes(defId)) unique.push(defId);
    }
    return unique;
  } catch {
    return [...DEFAULT_SECTION_ORDER];
  }
}

function saveSectionOrder(order: DailySectionId[]): void {
  try {
    localStorage.setItem(SECTION_ORDER_STORAGE_KEY, JSON.stringify(order));
  } catch {
    // ignore storage errors
  }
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
 * Tagesansicht kompakt & Smartphone-optimiert mit frei sortierbaren Bereichen:
 * - Keine abgeschnittenen Labels oder überstehenden Status-Badges auf kleinen Displays
 * - Alle Bereiche (Gewicht, Ernährung, Aktivität, Schlaf, Biofeedback, Biometrie, Training)
 *   per Drag & Drop oder ↑/↓ frei anordnen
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
  const [sectionOrder, setSectionOrder] = useState<DailySectionId[]>(() =>
    readStoredSectionOrder()
  );
  const [reorderMode, setReorderMode] = useState(false);

  // Live-Finger-Tracking für Drag & Drop im Sortiermodus (offsetTop + window-Listener)
  const [draggingSection, setDraggingSection] = useState<DailySectionId | null>(
    null
  );
  const [dragOffsetY, setDragOffsetY] = useState<number>(0);
  const draggingSectionRef = useRef<DailySectionId | null>(null);
  const grabOffsetYRef = useRef<number>(0);
  const pointerYRef = useRef<number>(0);
  const reorderListRef = useRef<HTMLDivElement | null>(null);
  const reorderRowRefs = useRef<Map<DailySectionId, HTMLDivElement>>(new Map());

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

  const updateOrder = (next: DailySectionId[]) => {
    setSectionOrder(next);
    saveSectionOrder(next);
  };

  const moveSection = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= sectionOrder.length) return;
    const copy = [...sectionOrder];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    updateOrder(copy);
  };

  const syncSectionDragOffset = useCallback(
    (id: DailySectionId, pointerY: number) => {
      const listEl = reorderListRef.current;
      const rowEl = reorderRowRefs.current.get(id);
      if (!listEl || !rowEl) return;
      const listTop = listEl.getBoundingClientRect().top;
      const naturalTop = listTop + rowEl.offsetTop;
      const rawOffset = pointerY - grabOffsetYRef.current - naturalTop;
      const minOffset = -rowEl.offsetTop - 20;
      const maxOffset =
        listEl.offsetHeight - rowEl.offsetTop - rowEl.offsetHeight + 20;
      const clamped = Math.max(minOffset, Math.min(maxOffset, rawOffset));
      setDragOffsetY(clamped);
    },
    []
  );

  const handleSectionDragStart = (
    id: DailySectionId,
    e: ReactPointerEvent<HTMLElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const listEl = reorderListRef.current;
    const rowEl = reorderRowRefs.current.get(id);
    if (listEl && rowEl) {
      const naturalTop = listEl.getBoundingClientRect().top + rowEl.offsetTop;
      grabOffsetYRef.current = e.clientY - naturalTop;
    } else {
      grabOffsetYRef.current = 24;
    }
    pointerYRef.current = e.clientY;
    draggingSectionRef.current = id;
    setDraggingSection(id);
    setDragOffsetY(0);
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(14);
      } catch {
        // ignore
      }
    }
  };

  useEffect(() => {
    if (!draggingSection) return;

    const handleWindowMove = (e: PointerEvent) => {
      const draggedId = draggingSectionRef.current;
      if (!draggedId) return;
      e.preventDefault();

      const pointerY = e.clientY;
      pointerYRef.current = pointerY;
      syncSectionDragOffset(draggedId, pointerY);

      const listEl = reorderListRef.current;
      if (!listEl) return;
      const listTop = listEl.getBoundingClientRect().top;

      setSectionOrder((prev) => {
        const fromIdx = prev.findIndex((s) => s === draggedId);
        if (fromIdx < 0) return prev;

        let targetIdx = fromIdx;
        for (let i = 0; i < prev.length; i += 1) {
          if (i === fromIdx) continue;
          const el = reorderRowRefs.current.get(prev[i]);
          if (!el) continue;
          const midY = listTop + el.offsetTop + el.offsetHeight / 2;
          if (i < fromIdx && pointerY < midY) {
            targetIdx = i;
            break;
          }
          if (i > fromIdx && pointerY > midY) {
            targetIdx = i;
          }
        }

        if (targetIdx === fromIdx) return prev;

        const copy = [...prev];
        const [moved] = copy.splice(fromIdx, 1);
        copy.splice(targetIdx, 0, moved);
        saveSectionOrder(copy);
        return copy;
      });
    };

    const handleWindowEnd = () => {
      draggingSectionRef.current = null;
      setDraggingSection(null);
      setDragOffsetY(0);
    };

    window.addEventListener('pointermove', handleWindowMove, { passive: false });
    window.addEventListener('pointerup', handleWindowEnd);
    window.addEventListener('pointercancel', handleWindowEnd);
    window.addEventListener('blur', handleWindowEnd);
    return () => {
      window.removeEventListener('pointermove', handleWindowMove);
      window.removeEventListener('pointerup', handleWindowEnd);
      window.removeEventListener('pointercancel', handleWindowEnd);
      window.removeEventListener('blur', handleWindowEnd);
    };
  }, [draggingSection, syncSectionDragOffset]);

  // Nach jedem Listen-Tausch vor dem Paint nahtlos am Finger halten (kein Sprung!)
  useLayoutEffect(() => {
    if (!draggingSection) return;
    syncSectionDragOffset(draggingSection, pointerYRef.current);
  }, [sectionOrder, draggingSection, syncSectionDragOffset]);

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

  const sectionsMap: Record<DailySectionId, ReactNode> = {
    weight: (
      <AppCard key="weight" className="p-2.5 sm:p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-ink-secondary">
            Körpergewicht (kg)
          </span>
          <FieldSourceControl source={log.fieldSources.bodyweight_kg} />
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--color-accent-border)] bg-surface-elevated px-2.5 py-1 shadow-[var(--shadow-accent-ring)]">
          <div className="flex min-w-0 flex-1 items-baseline gap-1">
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
                  : '104,4'
              }
              className="min-h-[38px] w-full min-w-0 flex-1 bg-transparent font-mono text-xl font-bold text-ink tabular-nums placeholder:text-ink-muted focus:outline-none sm:text-2xl"
            />
            <span className="shrink-0 font-mono text-xs font-medium text-ink-secondary">
              kg
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => void stepWeight(-0.1)}
              aria-label="Körpergewicht um 0,1 kg verringern"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-[var(--radius-sm)] border border-hairline bg-surface text-ink transition-colors hover:bg-surface-pressed focus-visible:outline-2 focus-visible:outline-accent"
            >
              <Minus size={16} />
            </button>
            <button
              type="button"
              onClick={() => void stepWeight(0.1)}
              aria-label="Körpergewicht um 0,1 kg erhöhen"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-accent-border)] bg-accent-soft text-accent transition-colors hover:bg-accent hover:text-ink-on-accent focus-visible:outline-2 focus-visible:outline-accent"
            >
              <Plus size={16} />
            </button>
          </div>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2 border-t border-[var(--color-divider)] pt-2">
          <div className="flex min-w-0 items-center gap-1.5 text-[11px] text-ink-secondary">
            <Clock size={13} className="shrink-0 text-ink-muted" aria-hidden="true" />
            <span className="truncate">Wiegezeit (auto)</span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {log.fieldSources.weigh_in_time && (
              <SourceIcon source={log.fieldSources.weigh_in_time} />
            )}
            <input
              type="time"
              value={weighTimeInput}
              onChange={(e) => void commitWeighInTime(e.target.value)}
              aria-label="Zeit des Wiegens"
              className="min-h-[36px] rounded-[var(--radius-sm)] border border-hairline bg-surface-elevated px-2 font-mono text-xs font-semibold text-ink tabular-nums focus:border-[var(--color-accent-border)] focus:outline-none sm:text-sm"
            />
          </div>
        </div>
      </AppCard>
    ),

    nutrition: (
      <AppCard key="nutrition" className="p-2.5 sm:p-3">
        <div className="mb-1 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-ink">Ernährung</h2>
            <p className="truncate text-[11px] text-ink-muted">
              Tatsächlich gegessen · Health Connect oder manuell
            </p>
          </div>
          <FieldSourceControl source={log.fieldSources.hunger_score} />
        </div>

        {/* Gegessene Kalorien & Makronährstoffe */}
        <div className="mt-2 grid grid-cols-2 gap-1.5 sm:gap-2">
          {/* Gegessene Kalorien */}
          <div className="min-w-0 overflow-hidden rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2">
            <div className="flex items-center justify-between gap-1">
              <label
                htmlFor="daily-calories"
                className="min-w-0 flex-1 truncate text-[11px] font-medium text-ink-secondary"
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
              placeholder="2350"
              className="mt-1.5 min-h-[38px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface px-2 font-mono text-sm font-bold text-ink tabular-nums placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>

          {/* Eiweiß */}
          <div className="min-w-0 overflow-hidden rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2">
            <div className="flex items-center justify-between gap-1">
              <label
                htmlFor="daily-protein"
                className="flex min-w-0 flex-1 items-center gap-1 text-[11px] font-medium text-ink-secondary"
              >
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#2F80ED]" />
                <span className="truncate">Eiweiß (g)</span>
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
              placeholder="200"
              className="mt-1.5 min-h-[38px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface px-2 font-mono text-sm font-bold text-ink tabular-nums placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>

          {/* Kohlenhydrate */}
          <div className="min-w-0 overflow-hidden rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2">
            <div className="flex items-center justify-between gap-1">
              <label
                htmlFor="daily-carbs"
                className="flex min-w-0 flex-1 items-center gap-1 text-[11px] font-medium text-ink-secondary"
              >
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#34D399]" />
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
              placeholder="250"
              className="mt-1.5 min-h-[38px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface px-2 font-mono text-sm font-bold text-ink tabular-nums placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>

          {/* Fett */}
          <div className="min-w-0 overflow-hidden rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2">
            <div className="flex items-center justify-between gap-1">
              <label
                htmlFor="daily-fat"
                className="flex min-w-0 flex-1 items-center gap-1 text-[11px] font-medium text-ink-secondary"
              >
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#F59E0B]" />
                <span className="truncate">Fett (g)</span>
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
              placeholder="60"
              className="mt-1.5 min-h-[38px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface px-2 font-mono text-sm font-bold text-ink tabular-nums placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-2 border-t border-[var(--color-divider)] pt-1.5">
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

        <div className="mt-1.5 space-y-1.5 border-t border-[var(--color-divider)] pt-2">
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label
                htmlFor="daily-cravings"
                className="text-[11px] font-medium text-ink-secondary"
              >
                Heißhunger
              </label>
              {log.fieldSources.cravings_text && (
                <SourceIcon source={log.fieldSources.cravings_text} />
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
              className="min-h-[38px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface-elevated px-2.5 text-xs text-ink placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none sm:text-sm"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label
                htmlFor="daily-offplan"
                className="text-[11px] font-medium text-ink-secondary"
              >
                Außerhalb von Plan Mahlzeiten
              </label>
              {log.fieldSources.off_plan_meals_text && (
                <SourceIcon source={log.fieldSources.off_plan_meals_text} />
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
              className="min-h-[38px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface-elevated px-2.5 text-xs text-ink placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none sm:text-sm"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label
                htmlFor="daily-digestion"
                className="text-[11px] font-medium text-ink-secondary"
              >
                Verdauungsprobleme?
              </label>
              {log.fieldSources.digestion_issues_text && (
                <SourceIcon source={log.fieldSources.digestion_issues_text} />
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
              className="min-h-[38px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface-elevated px-2.5 text-xs text-ink placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none sm:text-sm"
            />
          </div>
        </div>
      </AppCard>
    ),

    activity: (
      <AppCard key="activity" className="p-2.5 sm:p-3">
        <h2 className="text-sm font-semibold text-ink">Aktivität</h2>

        <div className="mt-2 grid grid-cols-2 gap-1.5 sm:gap-2">
          {/* Schritte */}
          <div className="min-w-0 overflow-hidden rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2">
            <div className="flex items-center justify-between gap-1">
              <label
                htmlFor="daily-steps"
                className="min-w-0 flex-1 truncate text-[11px] font-medium text-ink-secondary"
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
              placeholder="12500"
              className="mt-1.5 min-h-[38px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface px-2 font-mono text-sm font-bold text-ink tabular-nums placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>

          {/* Cardio */}
          <div className="min-w-0 overflow-hidden rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2">
            <div className="flex items-center justify-between gap-1">
              <label
                htmlFor="daily-cardio"
                className="min-w-0 flex-1 truncate text-[11px] font-medium text-ink-secondary"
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
              placeholder="25"
              className="mt-1.5 min-h-[38px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface px-2 font-mono text-sm font-bold text-ink tabular-nums placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>
        </div>

        {/* Einzelne Health-Connect-Trainings des Tages */}
        {log.hcExerciseSessions.length > 0 && (
          <div className="mt-2 border-t border-[var(--color-divider)] pt-2">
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

        {/* Verknüpfte Krafttrainings */}
        <div className="mt-2 border-t border-[var(--color-divider)] pt-2">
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
            <div className="mt-1.5 rounded-[var(--radius-control)] border border-[var(--color-accent-border)] bg-accent-soft p-2">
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
    ),

    sleep: (
      <AppCard key="sleep" className="p-2.5 sm:p-3">
        <h2 className="text-sm font-semibold text-ink">Schlaf</h2>

        {/* Schlafdauer */}
        <div className="mt-2 rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-ink-secondary">
              Schlafdauer (Std : Min)
            </span>
            <FieldSourceControl
              source={log.fieldSources.sleep_duration_minutes}
              autoCapable
              hasCachedAutoValue={Boolean(log.autoCache.sleep_duration_minutes)}
              onResetToAuto={() => void onResetToAuto('sleep_duration_minutes')}
            />
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-2">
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
                className="min-h-[38px] w-12 rounded-[var(--radius-sm)] border border-hairline bg-surface px-1.5 text-center font-mono text-sm font-bold text-ink tabular-nums placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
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
                className="min-h-[38px] w-12 rounded-[var(--radius-sm)] border border-hairline bg-surface px-1.5 text-center font-mono text-sm font-bold text-ink tabular-nums placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
              />
              <span className="ml-0.5 text-xs text-ink-muted">Std</span>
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
                  className="ml-auto inline-flex min-h-[34px] items-center gap-1 rounded-[var(--radius-sm)] border border-hairline bg-surface px-2 text-[11px] font-semibold text-accent-secondary hover:border-accent-secondary hover:text-ink"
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
        <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:gap-2">
          <div className="min-w-0 overflow-hidden rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2">
            <div className="flex items-center justify-between gap-1">
              <label
                htmlFor="daily-bedtime"
                className="min-w-0 flex-1 truncate text-[11px] font-medium text-ink-secondary"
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
              className="mt-1.5 min-h-[38px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface px-2 font-mono text-sm font-bold text-ink tabular-nums focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>

          <div className="min-w-0 overflow-hidden rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2">
            <div className="flex items-center justify-between gap-1">
              <label
                htmlFor="daily-waketime"
                className="min-w-0 flex-1 truncate text-[11px] font-medium text-ink-secondary"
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
              className="mt-1.5 min-h-[38px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface px-2 font-mono text-sm font-bold text-ink tabular-nums focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>
        </div>

        {/* Schlafqualität */}
        <div className="mt-2 border-t border-[var(--color-divider)] pt-1">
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
    ),

    biofeedback: (
      <AppCard key="biofeedback" className="p-2.5 sm:p-3">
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
          <div className="min-w-0">
            <span className="block text-xs font-semibold text-ink sm:text-sm">
              Muskelkater
            </span>
            <span className="block text-[10px] text-ink-muted">
              Erneut tippen leert Auswahl
            </span>
          </div>
          <div className="grid shrink-0 grid-cols-2 gap-1.5">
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
                  className={`min-h-[38px] min-w-[60px] rounded-[var(--radius-sm)] border px-2.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-accent sm:text-sm ${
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
    ),

    biometry: (
      <AppCard key="biometry" className="p-2.5 sm:p-3">
        <h2 className="text-sm font-semibold text-ink">Biometrie</h2>

        <div className="mt-2 grid grid-cols-2 gap-1.5 sm:gap-2">
          {/* Ruhepuls */}
          <div className="min-w-0 overflow-hidden rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2">
            <div className="flex items-center justify-between gap-1">
              <label
                htmlFor="daily-rhr"
                className="min-w-0 flex-1 truncate text-[11px] font-medium text-ink-secondary"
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
              placeholder="54"
              className="mt-1.5 min-h-[38px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface px-2 font-mono text-sm font-bold text-ink tabular-nums placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>

          {/* HRV */}
          <div className="min-w-0 overflow-hidden rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2">
            <div className="flex items-center justify-between gap-1">
              <label
                htmlFor="daily-hrv"
                className="min-w-0 flex-1 truncate text-[11px] font-medium text-ink-secondary"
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
              placeholder="48"
              className="mt-1.5 min-h-[38px] w-full rounded-[var(--radius-sm)] border border-hairline bg-surface px-2 font-mono text-sm font-bold text-ink tabular-nums placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
            />
          </div>
        </div>

        {/* Blutdruck & Blutzucker */}
        <div className="mt-1.5 grid grid-cols-1 gap-1.5 sm:gap-2">
          <div className="min-w-0 overflow-hidden rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[11px] font-medium text-ink-secondary">
                Blutdruck (sys / dia mmHg)
              </span>
              <FieldSourceControl
                source={
                  log.fieldSources.bp_systolic ?? log.fieldSources.bp_diastolic
                }
              />
            </div>
            <div className="mt-1.5 flex items-center gap-1.5">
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
                className="min-h-[38px] w-16 rounded-[var(--radius-sm)] border border-hairline bg-surface px-2 text-center font-mono text-sm font-bold text-ink tabular-nums placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
              />
              <span className="font-mono text-sm font-bold text-ink-muted">/</span>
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
                className="min-h-[38px] w-16 rounded-[var(--radius-sm)] border border-hairline bg-surface px-2 text-center font-mono text-sm font-bold text-ink tabular-nums placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
              />
              <span className="ml-auto font-mono text-[11px] text-ink-muted tabular-nums">
                {log.bpSystolic !== null && log.bpDiastolic !== null
                  ? `${log.bpSystolic}/${log.bpDiastolic} mmHg`
                  : 'mmHg'}
              </span>
            </div>
          </div>

          <div className="min-w-0 overflow-hidden rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="daily-glucose"
                className="truncate text-[11px] font-medium text-ink-secondary"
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
                placeholder={glucoseUnit === 'mmol/L' ? '4,9' : '88'}
                className="min-h-[38px] w-24 rounded-[var(--radius-sm)] border border-hairline bg-surface px-2 font-mono text-sm font-bold text-ink tabular-nums placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
              />
              <span className="font-mono text-xs font-medium text-ink-secondary">
                {glucoseUnit}
              </span>
            </div>
          </div>
        </div>
      </AppCard>
    ),

    training:
      rotationDays.length > 0 ? (
        <AppCard key="training" className="p-2.5 sm:p-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink">
              Trainingstag starten
            </h2>
            <span className="text-[11px] text-ink-muted">Freie Auswahl</span>
          </div>

          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {rotationDays.map((day) => {
              const active = day.label === activeDayChoice;
              return (
                <button
                  key={day.id}
                  type="button"
                  onClick={() => onSelectRotationDayLabel(day.label)}
                  className={`min-h-[40px] truncate rounded-[var(--radius-sm)] border px-2 text-xs font-bold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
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
            className="relative mt-2.5 flex min-h-[46px] w-full items-center justify-center rounded-[var(--radius-control)] bg-accent px-10 text-sm font-bold tracking-wide text-ink-on-accent shadow-[var(--shadow-accent-cta)] transition-transform duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <span className="truncate whitespace-nowrap">
              {activeDayChoice} öffnen
            </span>
            <ArrowRight
              size={17}
              strokeWidth={2.5}
              className="absolute right-3.5 shrink-0"
            />
          </button>
        </AppCard>
      ) : null,
  };

  return (
    <div className="flex flex-col gap-2.5">
      {/* Kompakter Reihenfolge-Umschalter */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span className="text-[11px] font-medium text-ink-muted">
          {reorderMode
            ? 'Bereiche ziehen oder mit Pfeilen ordnen'
            : 'Tagesbereiche'}
        </span>
        <div className="flex items-center gap-1.5">
          {reorderMode && (
            <button
              type="button"
              onClick={() => updateOrder([...DEFAULT_SECTION_ORDER])}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-[8px] border border-hairline bg-surface px-2 text-[11px] font-semibold text-ink-secondary hover:text-white"
            >
              <RotateCcw size={11} aria-hidden="true" />
              <span>Standard</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setReorderMode((v) => !v)}
            className={`inline-flex min-h-[30px] items-center gap-1 rounded-[8px] border px-2.5 text-[11px] font-semibold transition-colors ${
              reorderMode
                ? 'border-[var(--color-accent-border)] bg-accent text-white'
                : 'border-hairline bg-surface text-ink-secondary hover:text-white'
            }`}
          >
            {reorderMode ? (
              <>
                <Check size={12} aria-hidden="true" />
                <span>Fertig</span>
              </>
            ) : (
              <>
                <ArrowUpDown size={12} aria-hidden="true" />
                <span>Reihenfolge</span>
              </>
            )}
          </button>
        </div>
      </div>

      {reorderMode ? (
        <div
          ref={reorderListRef}
          className={`relative flex flex-col gap-2 ${
            draggingSection ? 'touch-none' : ''
          }`}
        >
          {sectionOrder.map((secId, idx) => {
            if (secId === 'training' && rotationDays.length === 0) return null;
            const isDragging = draggingSection === secId;
            return (
              <div
                key={secId}
                ref={(el) => {
                  if (el) reorderRowRefs.current.set(secId, el);
                  else reorderRowRefs.current.delete(secId);
                }}
                style={
                  isDragging
                    ? {
                        transform: `translate3d(0, ${dragOffsetY}px, 0) scale(1.02)`,
                        zIndex: 30,
                      }
                    : undefined
                }
                className={`relative flex items-center justify-between gap-2 rounded-[14px] border px-2.5 py-2 select-none ${
                  isDragging
                    ? 'border-accent bg-surface-elevated shadow-[0_14px_34px_rgba(0,0,0,0.85)] ring-2 ring-accent/70'
                    : 'border-hairline bg-surface transition-transform duration-150'
                }`}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <button
                    type="button"
                    onPointerDown={(e) => handleSectionDragStart(secId, e)}
                    aria-label={`${SECTION_LABELS[secId]} ziehen`}
                    className="flex h-9 w-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-[8px] bg-white/[0.06] text-ink-secondary active:cursor-grabbing active:bg-accent/25 active:text-accent"
                  >
                    <GripVertical size={16} />
                  </button>
                  <span className="w-5 shrink-0 font-mono text-xs font-bold text-accent tabular-nums">
                    {idx + 1}.
                  </span>
                  <span className="truncate text-sm font-semibold text-white">
                    {SECTION_LABELS[secId]}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveSection(idx, -1)}
                    aria-label={`${SECTION_LABELS[secId]} nach oben`}
                    className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-hairline bg-surface-elevated text-ink disabled:opacity-25"
                  >
                    <ArrowUp size={15} />
                  </button>
                  <button
                    type="button"
                    disabled={idx === sectionOrder.length - 1}
                    onClick={() => moveSection(idx, 1)}
                    aria-label={`${SECTION_LABELS[secId]} nach unten`}
                    className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-hairline bg-surface-elevated text-ink disabled:opacity-25"
                  >
                    <ArrowDown size={15} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        sectionOrder.map((secId) => sectionsMap[secId])
      )}
    </div>
  );
}
