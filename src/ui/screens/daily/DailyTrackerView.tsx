import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useIsTabletLandscape } from '../../layout/TabletLayoutContext';
import {
  ArrowRight,
  ChevronDown,
  Clock,
  Dumbbell,
  GripVertical,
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
const SECTION_COLLAPSED_STORAGE_KEY = 'train_thrive_daily_collapsed_v1';
const LANDSCAPE_COLUMNS_STORAGE_KEY = 'train_thrive_daily_landscape_cols_v1';

type ColumnKey = 'left' | 'right';

interface LandscapeColumns {
  left: DailySectionId[];
  right: DailySectionId[];
}

const DEFAULT_LANDSCAPE_COLUMNS: LandscapeColumns = {
  left: ['weight', 'activity', 'biofeedback', 'training'],
  right: ['nutrition', 'sleep', 'biometry'],
};

interface ActiveDragState {
  id: DailySectionId;
  width: number;
  height: number;
  grabOffsetX: number;
  grabOffsetY: number;
  x: number;
  y: number;
}

function readStoredLandscapeColumns(): LandscapeColumns {
  try {
    const raw = localStorage.getItem(LANDSCAPE_COLUMNS_STORAGE_KEY);
    if (!raw) {
      return {
        left: [...DEFAULT_LANDSCAPE_COLUMNS.left],
        right: [...DEFAULT_LANDSCAPE_COLUMNS.right],
      };
    }
    const parsed = JSON.parse(raw) as Partial<LandscapeColumns> | null;
    if (!parsed || !Array.isArray(parsed.left) || !Array.isArray(parsed.right)) {
      return {
        left: [...DEFAULT_LANDSCAPE_COLUMNS.left],
        right: [...DEFAULT_LANDSCAPE_COLUMNS.right],
      };
    }
    const validSet = new Set<DailySectionId>(DEFAULT_SECTION_ORDER);
    const seen = new Set<DailySectionId>();
    const left: DailySectionId[] = [];
    const right: DailySectionId[] = [];

    for (const item of parsed.left) {
      if (typeof item === 'string' && validSet.has(item as DailySectionId)) {
        const id = item as DailySectionId;
        if (!seen.has(id)) {
          seen.add(id);
          left.push(id);
        }
      }
    }
    for (const item of parsed.right) {
      if (typeof item === 'string' && validSet.has(item as DailySectionId)) {
        const id = item as DailySectionId;
        if (!seen.has(id)) {
          seen.add(id);
          right.push(id);
        }
      }
    }
    for (const defId of DEFAULT_SECTION_ORDER) {
      if (!seen.has(defId)) {
        if (left.length <= right.length) left.push(defId);
        else right.push(defId);
      }
    }
    return { left, right };
  } catch {
    return {
      left: [...DEFAULT_LANDSCAPE_COLUMNS.left],
      right: [...DEFAULT_LANDSCAPE_COLUMNS.right],
    };
  }
}

function saveLandscapeColumns(cols: LandscapeColumns): void {
  try {
    localStorage.setItem(LANDSCAPE_COLUMNS_STORAGE_KEY, JSON.stringify(cols));
  } catch {
    // ignore storage errors
  }
}

function readStoredCollapsedSections(): Set<DailySectionId> {
  try {
    const raw = localStorage.getItem(SECTION_COLLAPSED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    const validSet = new Set<DailySectionId>(DEFAULT_SECTION_ORDER);
    return new Set(
      parsed.filter(
        (id): id is DailySectionId =>
          typeof id === 'string' && validSet.has(id as DailySectionId)
      )
    );
  } catch {
    return new Set();
  }
}

function saveCollapsedSections(collapsed: Set<DailySectionId>): void {
  try {
    localStorage.setItem(
      SECTION_COLLAPSED_STORAGE_KEY,
      JSON.stringify(Array.from(collapsed))
    );
  } catch {
    // ignore storage errors
  }
}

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
  const isTabletLandscape = useIsTabletLandscape();

  const [sectionOrder, setSectionOrder] = useState<DailySectionId[]>(() =>
    readStoredSectionOrder()
  );
  const [landscapeColumns, setLandscapeColumns] = useState<LandscapeColumns>(
    () => readStoredLandscapeColumns()
  );
  const [collapsedSections, setCollapsedSections] = useState<
    Set<DailySectionId>
  >(() => readStoredCollapsedSections());

  const toggleSectionCollapsed = useCallback((secId: DailySectionId) => {
    setCollapsedSections((prev) => {
      const next = new Set(prev);
      if (next.has(secId)) next.delete(secId);
      else next.add(secId);
      saveCollapsedSections(next);
      return next;
    });
  }, []);

  // Vollformat-Drag-&-Drop: Karten behalten ihre echte Größe und verschieben sich beim Überqueren des Mittelpunkts
  const [activeDrag, setActiveDrag] = useState<ActiveDragState | null>(null);
  const activeDragRef = useRef<ActiveDragState | null>(null);
  const floatingCardRef = useRef<HTMLDivElement | null>(null);
  const reorderListRef = useRef<HTMLDivElement | null>(null);
  const leftColRef = useRef<HTMLDivElement | null>(null);
  const rightColRef = useRef<HTMLDivElement | null>(null);
  const reorderRowRefs = useRef<Map<DailySectionId, HTMLDivElement>>(new Map());
  const flipBeforeRectsRef = useRef<Map<DailySectionId, DOMRect> | null>(null);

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

  const captureCardPositions = useCallback((excludeId: DailySectionId) => {
    const rects = new Map<DailySectionId, DOMRect>();
    reorderRowRefs.current.forEach((el, id) => {
      if (id === excludeId) return;
      rects.set(id, el.getBoundingClientRect());
    });
    flipBeforeRectsRef.current = rects;
  }, []);

  const handleSectionDragStart = (
    id: DailySectionId,
    e: ReactPointerEvent<HTMLElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const cardEl = reorderRowRefs.current.get(id);
    if (!cardEl) return;
    const rect = cardEl.getBoundingClientRect();
    const drag: ActiveDragState = {
      id,
      width: rect.width,
      height: rect.height,
      grabOffsetX: e.clientX - rect.left,
      grabOffsetY: e.clientY - rect.top,
      x: rect.left,
      y: rect.top,
    };
    activeDragRef.current = drag;
    setActiveDrag(drag);
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(14);
      } catch {
        // ignore
      }
    }
  };

  const draggingId = activeDrag?.id ?? null;

  useEffect(() => {
    if (!draggingId) return;

    const handleWindowMove = (e: PointerEvent) => {
      const drag = activeDragRef.current;
      if (!drag) return;
      e.preventDefault();

      const nextX = e.clientX - drag.grabOffsetX;
      const nextY = e.clientY - drag.grabOffsetY;
      drag.x = nextX;
      drag.y = nextY;

      if (floatingCardRef.current) {
        floatingCardRef.current.style.transform = `translate3d(${nextX}px, ${nextY}px, 0) scale(1.015)`;
      }

      // Sanftes Auto-Scrollen am oberen/unteren Rand des Scroll-Containers
      const scrollContainer = reorderListRef.current?.closest(
        '.clean-scroll'
      ) as HTMLElement | null;
      if (scrollContainer) {
        const sRect = scrollContainer.getBoundingClientRect();
        const edgeZone = 60;
        if (e.clientY < sRect.top + edgeZone) {
          const factor = Math.max(
            0.2,
            (sRect.top + edgeZone - e.clientY) / edgeZone
          );
          scrollContainer.scrollTop -= Math.round(14 * factor);
        } else if (e.clientY > sRect.bottom - edgeZone) {
          const factor = Math.max(
            0.2,
            (e.clientY - (sRect.bottom - edgeZone)) / edgeZone
          );
          scrollContainer.scrollTop += Math.round(14 * factor);
        }
      }

      const pointerY = e.clientY;
      const draggedId = drag.id;

      if (isTabletLandscape) {
        const containerEl = reorderListRef.current;
        if (!containerEl) return;
        const containerRect = containerEl.getBoundingClientRect();
        const containerMidX = containerRect.left + containerRect.width / 2;
        const dragCenterX = nextX + drag.width / 2;
        const targetCol: ColumnKey =
          dragCenterX < containerMidX ? 'left' : 'right';
        const colEl =
          targetCol === 'left' ? leftColRef.current : rightColRef.current;
        if (!colEl) return;
        const colTop = colEl.getBoundingClientRect().top;

        setLandscapeColumns((prev) => {
          const sourceCol: ColumnKey = prev.left.includes(draggedId)
            ? 'left'
            : 'right';
          const sourceIdx = prev[sourceCol].indexOf(draggedId);
          if (sourceIdx < 0) return prev;

          const targetOthers = prev[targetCol].filter((id) => id !== draggedId);
          let insertIdx = 0;
          for (const otherId of targetOthers) {
            const el = reorderRowRefs.current.get(otherId);
            if (!el) continue;
            // offsetTop ignoriert laufende CSS-Transforms -> 100 % stabiles Mittelpunkt-Tracking
            const midY = colTop + el.offsetTop + el.offsetHeight / 2;
            if (pointerY >= midY) {
              insertIdx += 1;
            }
          }

          if (sourceCol === targetCol && sourceIdx === insertIdx) {
            return prev;
          }

          captureCardPositions(draggedId);

          const nextLeft = prev.left.filter((id) => id !== draggedId);
          const nextRight = prev.right.filter((id) => id !== draggedId);
          const targetList = targetCol === 'left' ? nextLeft : nextRight;
          targetList.splice(insertIdx, 0, draggedId);

          const nextCols: LandscapeColumns = {
            left: nextLeft,
            right: nextRight,
          };
          saveLandscapeColumns(nextCols);
          if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            try {
              navigator.vibrate(8);
            } catch {
              // ignore
            }
          }
          return nextCols;
        });
      } else {
        const listEl = reorderListRef.current;
        if (!listEl) return;
        const listTop = listEl.getBoundingClientRect().top;

        setSectionOrder((prev) => {
          const fromIdx = prev.indexOf(draggedId);
          if (fromIdx < 0) return prev;

          const others = prev.filter((id) => id !== draggedId);
          let insertIdx = 0;
          for (const otherId of others) {
            const el = reorderRowRefs.current.get(otherId);
            if (!el) continue;
            const midY = listTop + el.offsetTop + el.offsetHeight / 2;
            if (pointerY >= midY) {
              insertIdx += 1;
            }
          }

          if (insertIdx === fromIdx) return prev;

          captureCardPositions(draggedId);

          const nextOrder = [...others];
          nextOrder.splice(insertIdx, 0, draggedId);
          saveSectionOrder(nextOrder);
          if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            try {
              navigator.vibrate(8);
            } catch {
              // ignore
            }
          }
          return nextOrder;
        });
      }
    };

    const handleWindowEnd = () => {
      activeDragRef.current = null;
      setActiveDrag(null);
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
  }, [draggingId, isTabletLandscape, captureCardPositions]);

  // FLIP-Animation: verdrängte Karten gleiten sanft in ihre neue Andock-Position
  useLayoutEffect(() => {
    const beforeRects = flipBeforeRectsRef.current;
    if (!beforeRects || beforeRects.size === 0) return;
    flipBeforeRectsRef.current = null;

    beforeRects.forEach((beforeRect, id) => {
      const el = reorderRowRefs.current.get(id);
      if (!el) return;
      const afterRect = el.getBoundingClientRect();
      const dx = beforeRect.left - afterRect.left;
      const dy = beforeRect.top - afterRect.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;

      el.style.transition = 'none';
      el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      void el.offsetHeight;
      el.style.transition = 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)';
      el.style.transform = 'translate3d(0, 0, 0)';
    });
  }, [sectionOrder, landscapeColumns]);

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

  const renderDragGrip = (secId: DailySectionId) => (
    <button
      type="button"
      onPointerDown={(e) => handleSectionDragStart(secId, e)}
      aria-label={`${SECTION_LABELS[secId]} verschieben`}
      className="flex h-7 w-6 shrink-0 cursor-grab touch-none items-center justify-center rounded-[6px] text-ink-muted/75 transition-colors hover:bg-white/[0.06] hover:text-white active:cursor-grabbing active:bg-accent/25 active:text-accent"
    >
      <GripVertical size={15} />
    </button>
  );

  const getCollapsedSummary = (secId: DailySectionId): string | null => {
    switch (secId) {
      case 'weight':
        return log.bodyweightKg !== null
          ? `${formatWeightDe(log.bodyweightKg)} kg`
          : null;
      case 'nutrition':
        return log.caloriesKcal !== null
          ? `${log.caloriesKcal.toLocaleString('de-DE')} kcal`
          : null;
      case 'activity':
        if (log.steps !== null) {
          return `${log.steps.toLocaleString('de-DE')} Schr.`;
        }
        return log.cardioMinutes !== null ? `${log.cardioMinutes} min` : null;
      case 'sleep':
        return log.sleepDurationMinutes !== null
          ? formatDurationMinutesHhMm(log.sleepDurationMinutes)
          : null;
      case 'biofeedback': {
        const scores = [
          log.energyScore,
          log.moodScore,
          log.recoveryScore,
        ].filter((v): v is number => v !== null);
        if (scores.length > 0) {
          const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
          return `Ø ${formatDecimalDe(avg, 1)}/5`;
        }
        if (log.stressScore !== null) {
          return `Stress ${log.stressScore}/5`;
        }
        return log.soreness ? `Kater: ${log.soreness}` : null;
      }
      case 'biometry': {
        const parts: string[] = [];
        if (log.restingHrBpm !== null) parts.push(`${log.restingHrBpm} bpm`);
        if (log.hrvMs !== null) parts.push(`${Math.round(log.hrvMs)} ms`);
        if (parts.length < 2 && log.bpSystolic !== null && log.bpDiastolic !== null) {
          parts.push(`${log.bpSystolic}/${log.bpDiastolic}`);
        }
        return parts.length > 0 ? parts.slice(0, 2).join(' · ') : null;
      }
      case 'training':
        return activeDayChoice;
      default:
        return null;
    }
  };

  const renderSectionHeader = (
    secId: DailySectionId,
    title: string,
    options?: {
      subtitle?: string;
      rightSlot?: ReactNode;
      compactTitle?: boolean;
    }
  ) => {
    const isCollapsed = collapsedSections.has(secId);
    const summary = isCollapsed ? getCollapsedSummary(secId) : null;
    return (
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-1">
          {renderDragGrip(secId)}
          <button
            type="button"
            onClick={() => toggleSectionCollapsed(secId)}
            aria-expanded={!isCollapsed}
            className="min-w-0 flex-1 py-0.5 text-left"
          >
            <h2
              className={`truncate ${
                options?.compactTitle
                  ? 'text-xs font-semibold text-ink-secondary'
                  : 'text-sm font-semibold text-ink'
              }`}
            >
              {title}
            </h2>
            {!isCollapsed && options?.subtitle && (
              <p className="truncate text-[11px] text-ink-muted">
                {options.subtitle}
              </p>
            )}
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isCollapsed ? (
            summary && (
              <span className="max-w-[125px] truncate font-mono text-[11px] font-semibold text-ink-secondary tabular-nums">
                {summary}
              </span>
            )
          ) : (
            options?.rightSlot
          )}
          <button
            type="button"
            onClick={() => toggleSectionCollapsed(secId)}
            aria-label={
              isCollapsed ? `${title} ausklappen` : `${title} einklappen`
            }
            aria-expanded={!isCollapsed}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            <ChevronDown
              size={15}
              className={`transition-transform duration-150 ${
                isCollapsed ? '-rotate-90' : ''
              }`}
            />
          </button>
        </div>
      </div>
    );
  };

  const sectionsMap: Record<DailySectionId, ReactNode> = {
    weight: (
      <AppCard
        className={
          collapsedSections.has('weight') ? 'px-2.5 py-2 sm:px-3' : 'p-2.5 sm:p-3'
        }
      >
        {renderSectionHeader('weight', 'Körpergewicht (kg)', {
          compactTitle: true,
          rightSlot: (
            <FieldSourceControl
              source={log.fieldSources.bodyweight_kg}
              autoCapable
              hasCachedAutoValue={Boolean(log.autoCache.bodyweight_kg)}
              onResetToAuto={() => void onResetToAuto('bodyweight_kg')}
            />
          ),
        })}

        {!collapsedSections.has('weight') && (
          <>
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
          </>
        )}
      </AppCard>
    ),

    nutrition: (
      <AppCard
        className={
          collapsedSections.has('nutrition')
            ? 'px-2.5 py-2 sm:px-3'
            : 'p-2.5 sm:p-3'
        }
      >
        {renderSectionHeader('nutrition', 'Ernährung', {
          subtitle: 'Tatsächlich gegessen · Health Connect oder manuell',
          rightSlot: <FieldSourceControl source={log.fieldSources.hunger_score} />,
        })}

        {!collapsedSections.has('nutrition') && (
          <>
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
          </>
        )}
      </AppCard>
    ),

    activity: (
      <AppCard
        className={
          collapsedSections.has('activity')
            ? 'px-2.5 py-2 sm:px-3'
            : 'p-2.5 sm:p-3'
        }
      >
        {renderSectionHeader('activity', 'Aktivität')}

        {!collapsedSections.has('activity') && (
          <>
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
          </>
        )}
      </AppCard>
    ),

    sleep: (
      <AppCard
        className={
          collapsedSections.has('sleep') ? 'px-2.5 py-2 sm:px-3' : 'p-2.5 sm:p-3'
        }
      >
        {renderSectionHeader('sleep', 'Schlaf')}

        {!collapsedSections.has('sleep') && (
          <>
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
          </>
        )}
      </AppCard>
    ),

    biofeedback: (
      <AppCard
        className={
          collapsedSections.has('biofeedback')
            ? 'px-2.5 py-2 sm:px-3'
            : 'p-2.5 sm:p-3'
        }
      >
        {renderSectionHeader('biofeedback', 'Biofeedback', {
          rightSlot: <SourceIcon source="manual" showLabel />,
        })}

        {!collapsedSections.has('biofeedback') && (
          <>
            <div className="mt-1 divide-y divide-[var(--color-divider)]">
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
          </>
        )}
      </AppCard>
    ),

    biometry: (
      <AppCard
        className={
          collapsedSections.has('biometry')
            ? 'px-2.5 py-2 sm:px-3'
            : 'p-2.5 sm:p-3'
        }
      >
        {renderSectionHeader('biometry', 'Biometrie')}

        {!collapsedSections.has('biometry') && (
          <>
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
          </>
        )}
      </AppCard>
    ),

    training:
      rotationDays.length > 0 ? (
        <AppCard
          className={
            collapsedSections.has('training')
              ? 'px-2.5 py-2 sm:px-3'
              : 'p-2.5 sm:p-3'
          }
        >
          {renderSectionHeader('training', 'Trainingstag starten', {
            rightSlot: (
              <span className="shrink-0 text-[11px] text-ink-muted">
                Freie Auswahl
              </span>
            ),
          })}

          {!collapsedSections.has('training') && (
            <>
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
            </>
          )}
        </AppCard>
      ) : null,
  };

  const isSectionVisible = (secId: DailySectionId) =>
    secId !== 'training' || rotationDays.length > 0;

  const visibleOrder = sectionOrder.filter(isSectionVisible);
  const visibleLeft = landscapeColumns.left.filter(isSectionVisible);
  const visibleRight = landscapeColumns.right.filter(isSectionVisible);

  const renderSectionSlot = (secId: DailySectionId) => {
    const isDragged = activeDrag?.id === secId;
    return (
      <div
        key={secId}
        ref={(el) => {
          if (el) reorderRowRefs.current.set(secId, el);
          else reorderRowRefs.current.delete(secId);
        }}
        className="relative"
      >
        {isDragged && activeDrag ? (
          <div
            style={{ height: `${activeDrag.height}px` }}
            aria-hidden="true"
            className="flex w-full items-center justify-center rounded-[var(--radius-card)] border border-dashed border-accent/55 bg-accent/[0.06] transition-all duration-150"
          >
            <span className="text-xs font-semibold text-accent/80">
              {SECTION_LABELS[secId]}
            </span>
          </div>
        ) : (
          sectionsMap[secId]
        )}
      </div>
    );
  };

  const floatingOverlay =
    activeDrag && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={floatingCardRef}
            style={{
              width: `${activeDrag.width}px`,
              transform: `translate3d(${activeDragRef.current?.x ?? activeDrag.x}px, ${activeDragRef.current?.y ?? activeDrag.y}px, 0) scale(1.015)`,
            }}
            className="pointer-events-none fixed top-0 left-0 z-50 origin-top-left rounded-[var(--radius-card)] shadow-[0_24px_64px_rgba(0,0,0,0.88)] ring-2 ring-accent/75 will-change-transform"
          >
            {sectionsMap[activeDrag.id]}
          </div>,
          document.body
        )
      : null;

  return (
    <>
      {isTabletLandscape ? (
        <div
          ref={reorderListRef}
          className={`relative grid grid-cols-2 items-start gap-3 ${
            activeDrag ? 'touch-none select-none' : ''
          }`}
        >
          <div
            ref={leftColRef}
            className="relative flex min-h-[120px] min-w-0 flex-col gap-3"
          >
            {visibleLeft.map(renderSectionSlot)}
          </div>
          <div
            ref={rightColRef}
            className="relative flex min-h-[120px] min-w-0 flex-col gap-3"
          >
            {visibleRight.map(renderSectionSlot)}
          </div>
        </div>
      ) : (
        <div
          ref={reorderListRef}
          className={`relative flex flex-col gap-2.5 ${
            activeDrag ? 'touch-none select-none' : ''
          }`}
        >
          {visibleOrder.map(renderSectionSlot)}
        </div>
      )}
      {floatingOverlay}
    </>
  );
}
