import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Disc3,
  ExternalLink,
  Flag,
  GitBranch,
  GripVertical,
  History,
  Link2,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Timer,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { AppCard } from '../../components/AppCard';
import {
  MuscleGroupIllustration,
  type MuscleVolumeItem,
} from '../../components/MuscleAnatomyVisual';
import {
  OptionalFieldDisplay,
  OptionalFieldInput,
} from '../../components/OptionalFieldInput';
import { PlateCalculatorModal } from '../../components/PlateCalculatorModal';
import { ScrollWheelPicker } from '../../components/ScrollWheelPicker';
import { SetRow, type LoggedSetItem } from '../../components/SetRow';
import { StepperControl } from '../../components/StepperControl';
import {
  formatDecimalDe,
  formatIsoDateDe,
  formatRestClock,
  formatWeightDe,
} from '../../format/deFormat';
import {
  SETUP_OPTIONAL_FIELDS,
  getSetupFieldValue,
  labelLoadType,
  labelPlateEntryMode,
  resolveEffectiveEffortType,
  resolveFieldVisibility,
  type CatalogSettings,
  type ExerciseRecord,
  type ExerciseSetupRecord,
  type MachineRecord,
  type MuscleGroup,
  type SetupOptionalFieldKey,
  type SetupVersionGroup,
} from '../../../data/catalog/types';
import {
  listSetupGroupsForExercise,
  updateSetupAsNewVersion,
} from '../../../data/catalog/catalogRepository';
import {
  SET_TYPE_OPTIONS,
  formatRepTargetSummary,
  getTargetForSetIndex,
  isWorkingSetType,
  labelSetType,
  shouldRecommendWeightIncrease,
  type PreviousSessionSummary,
  type SetSchemeEntry,
  type SetSide,
  type SetType,
  type WorkoutRecord,
  type WorkoutSetRecord,
} from '../../../data/workout/types';
import {
  deleteWorkoutSet,
  ensureActiveSetupForExercise,
  finishWorkoutSession,
  getLastTwoSessionsForExercise,
  renameWorkoutSession,
  saveWorkoutSet,
  updateTemplateExercises,
  updateTemplateItemVideoUrl,
} from '../../../data/workout/workoutRepository';
import { ExercisePickerSheet } from './ExercisePickerSheet';
import { FinishWorkoutSheet } from './FinishWorkoutSheet';

export interface ActiveWorkoutExerciseSlot {
  slotKey: string;
  templateId?: number | null;
  templateItemId: number | null;
  templateName: string;
  exerciseId: number;
  exerciseDisplayName: string;
  muscleGroupName: string;
  defaultSetupId: number | null;
  targetSets: number;
  repMin: number | null;
  repMax: number | null;
  setScheme: SetSchemeEntry[];
  restMinSeconds: number | null;
  restMaxSeconds: number | null;
  cues: string | null;
  videoUrl: string | null;
}

interface ActiveWorkoutViewProps {
  workout: WorkoutRecord;
  initialSlots: ActiveWorkoutExerciseSlot[];
  settings: CatalogSettings;
  muscleGroups: MuscleGroup[];
  allExercises: ExerciseRecord[];
  machines: MachineRecord[];
  onWorkoutChanged: () => void;
  onWorkoutFinished: () => void;
  onDiscardWorkout: () => Promise<void>;
}

const WHEEL_WEIGHT_OPTIONS: number[] = Array.from(
  { length: 101 },
  (_, idx) => idx * 2.5
);
const WHEEL_REP_OPTIONS: number[] = Array.from(
  { length: 30 },
  (_, idx) => idx + 1
);
const WHEEL_RIR_OPTIONS: number[] = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5];
const WHEEL_RPE_OPTIONS: number[] = [5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];

function sanitizeExternalUrl(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

function getSideLabelsForSetup(setup: ExerciseSetupRecord | null): {
  isUnilateral: boolean;
  leftLabel: string;
  rightLabel: string;
} {
  if (!setup || setup.executionType !== 'unilateral') {
    return { isUnilateral: false, leftLabel: 'Links', rightLabel: 'Rechts' };
  }
  if (setup.unilateralLimb === 'arm') {
    return { isUnilateral: true, leftLabel: 'Linker Arm', rightLabel: 'Rechter Arm' };
  }
  if (setup.unilateralLimb === 'leg') {
    return { isUnilateral: true, leftLabel: 'Linkes Bein', rightLabel: 'Rechtes Bein' };
  }
  return {
    isUnilateral: true,
    leftLabel: setup.customLeftLabel?.trim() || 'Links',
    rightLabel: setup.customRightLabel?.trim() || 'Rechts',
  };
}

/**
 * Aktives Workout mit einhandfreundlichen, vertikal scrollbaren Übungskarten:
 * - Keine oberen Übungs-Tabs mehr: alle Übungen liegen in Trainingsreihenfolge untereinander
 * - Übungskarten lassen sich per Gedrückthalten (Long-Press) oder Griff-Symbol umsortieren
 * - Geplante Satz-Anzahl aus dem Plan wird respektiert: nach Erreichen der Zielsätze
 *   wird „Weiter zur nächsten Übung“ (oder „+ Zusatzsatz hinzufügen“) angeboten
 * - Freie hochzählende Pausen-Stoppuhr ohne starre Pausenvorgabe
 */
export function ActiveWorkoutView({
  workout,
  initialSlots,
  settings,
  muscleGroups,
  allExercises,
  machines,
  onWorkoutChanged,
  onWorkoutFinished,
  onDiscardWorkout,
}: ActiveWorkoutViewProps) {
  const [slots, setSlots] = useState<ActiveWorkoutExerciseSlot[]>(initialSlots);
  const [activeSlotKey, setActiveSlotKey] = useState<string>(
    initialSlots[0]?.slotKey ?? ''
  );

  // Workout-Titel direkt anpassbar
  const [workoutTitle, setWorkoutTitle] = useState<string>(workout.title);
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(workout.title);

  // Geloggte Sätze pro slotKey (echte SQLite-Einträge aus workout_sets)
  const [setsBySlot, setSetsBySlot] = useState<
    Record<string, WorkoutSetRecord[]>
  >({});

  // Explizite Freigabe für einen Zusatzsatz über die geplanten Zielsätze hinaus
  const [extraSetUnlockedBySlot, setExtraSetUnlockedBySlot] = useState<
    Record<string, boolean>
  >({});

  // Drag-and-Drop per Long-Press oder Griff-Symbol zum Umsortieren der Übungskarten
  const cardsListRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Map<string, HTMLElement>>(new Map());
  const longPressTimerRef = useRef<number | null>(null);
  const pendingDragRef = useRef<{
    slotKey: string;
    startX: number;
    startY: number;
  } | null>(null);
  const [draggingSlotKey, setDraggingSlotKey] = useState<string | null>(null);
  const draggingSlotKeyRef = useRef<string | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState<number>(0);
  const grabOffsetYRef = useRef<number>(0);
  const pointerYRef = useRef<number>(0);

  // Aktives Setup + Versionen & Vorwoche (letzte 2 Einheiten) für aktuelle Übung
  const [setupGroups, setSetupGroups] = useState<SetupVersionGroup[]>([]);
  const [selectedSetupIdBySlot, setSelectedSetupIdBySlot] = useState<
    Record<string, number>
  >({});
  const [prevSessions, setPrevSessions] = useState<PreviousSessionSummary[]>([]);
  const [prevExpanded, setPrevExpanded] = useState<boolean>(false);

  // Inline Setup-Parameter-Editor (Sitzhöhe, Cam, Griff … -> echte Versionierung v+1!)
  const [setupPanelOpen, setSetupPanelOpen] = useState(false);
  const [editingSetupParams, setEditingSetupParams] = useState(false);
  const [showAllSetupFields, setShowAllSetupFields] = useState(false);
  const [draftSetupFields, setDraftSetupFields] = useState<
    Record<SetupOptionalFieldKey, string | null>
  >({
    cam_setting: null,
    seat_height: null,
    grip_type: null,
    grip_height: null,
    grip_width: null,
    cable_specs: null,
  });

  // Video-Link bearbeiten
  const [editingVideoUrl, setEditingVideoUrl] = useState(false);
  const [draftVideoUrl, setDraftVideoUrl] = useState('');

  // Satz-Eingabe-Zustand (Scroll-Rad + Extras)
  const [editingSetId, setEditingSetId] = useState<number | null>(null);
  const [setType, setSetType] = useState<SetType>('working');
  const [side, setSide] = useState<SetSide>('both');
  const [loadKg, setLoadKg] = useState<number>(60);
  const [addedWeightKg, setAddedWeightKg] = useState<number>(0);
  const [repsFull, setRepsFull] = useState<number>(10);
  const [repsPartials, setRepsPartials] = useState<number>(0);
  const [effortValue, setEffortValue] = useState<number>(1);
  const [tempo, setTempo] = useState<string>('');
  const [intensityTechnique, setIntensityTechnique] = useState<string>('');
  const [extrasExpanded, setExtrasExpanded] = useState<boolean>(false);
  const [savingSet, setSavingSet] = useState(false);

  // Freie Pausen-Stoppuhr (zählt ab 00:00 hoch – ohne starres Limit oder Alarm)
  const [restElapsedSeconds, setRestElapsedSeconds] = useState<number>(0);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);

  // Sub-Screens: Übung tauschen / hinzufügen / Scheibenrechner / Workout abschließen
  const [pickerMode, setPickerMode] = useState<'none' | 'swap' | 'add'>('none');
  const [plateCalcOpen, setPlateCalcOpen] = useState<boolean>(false);
  const [finishOpen, setFinishOpen] = useState<boolean>(false);
  const [confirmDiscard, setConfirmDiscard] = useState<boolean>(false);

  const activeSlotIdx = useMemo(() => {
    if (slots.length === 0) return -1;
    const found = slots.findIndex((s) => s.slotKey === activeSlotKey);
    return found >= 0 ? found : 0;
  }, [slots, activeSlotKey]);

  const activeSlot = activeSlotIdx >= 0 ? slots[activeSlotIdx] : null;
  const resolvedActiveKey = activeSlot?.slotKey ?? '';

  const currentSlotSets = useMemo(
    () => (resolvedActiveKey ? setsBySlot[resolvedActiveKey] ?? [] : []),
    [setsBySlot, resolvedActiveKey]
  );

  // Aktives Setup für die aktuelle Übung auflösen
  const activeSetup: ExerciseSetupRecord | null = useMemo(() => {
    if (setupGroups.length === 0) return null;
    const chosenId = selectedSetupIdBySlot[resolvedActiveKey];
    if (chosenId) {
      const found = setupGroups.find((g) => g.active.id === chosenId);
      if (found) return found.active;
    }
    return setupGroups[0].active;
  }, [setupGroups, selectedSetupIdBySlot, resolvedActiveKey]);

  const linkedMachine: MachineRecord | null = useMemo(() => {
    if (!activeSetup?.machineId) return null;
    return machines.find((m) => m.id === activeSetup.machineId) ?? null;
  }, [activeSetup, machines]);

  const effectiveEffort = useMemo(
    () =>
      resolveEffectiveEffortType(
        settings.defaultEffortType,
        activeSetup?.effortTypeOverride ?? null
      ),
    [settings.defaultEffortType, activeSetup]
  );

  const sideInfo = useMemo(
    () => getSideLabelsForSetup(activeSetup),
    [activeSetup]
  );

  const effortVisible = resolveFieldVisibility(
    'effort_input',
    settings.fieldConfig,
    linkedMachine?.fieldOverrides,
    activeSetup?.fieldOverrides
  ).visible;

  const setTypeVisible = resolveFieldVisibility(
    'set_type',
    settings.fieldConfig,
    linkedMachine?.fieldOverrides,
    activeSetup?.fieldOverrides
  ).visible;

  const tempoVisible = resolveFieldVisibility(
    'tempo',
    settings.fieldConfig,
    linkedMachine?.fieldOverrides,
    activeSetup?.fieldOverrides
  ).visible;

  const techniqueVisible = resolveFieldVisibility(
    'intensity_technique',
    settings.fieldConfig,
    linkedMachine?.fieldOverrides,
    activeSetup?.fieldOverrides
  ).visible;

  // Lädt Setups (legt bei Bedarf Standard-Setup v1 an) & letzte 2 Einheiten für die gewählte Übung
  const loadExerciseContext = useCallback(
    async (slot: ActiveWorkoutExerciseSlot) => {
      const ensuredSetupId = await ensureActiveSetupForExercise(
        slot.exerciseId,
        slot.defaultSetupId
      );
      const groups = await listSetupGroupsForExercise(slot.exerciseId);
      setSetupGroups(groups);

      const chosen =
        groups.find((g) => g.active.id === selectedSetupIdBySlot[slot.slotKey]) ??
        groups.find((g) => g.active.id === ensuredSetupId) ??
        groups[0];

      if (chosen) {
        setSelectedSetupIdBySlot((prev) => ({
          ...prev,
          [slot.slotKey]: chosen.active.id,
        }));
      }

      const history = await getLastTwoSessionsForExercise({
        exerciseId: slot.exerciseId,
        setupRootId: chosen?.rootId ?? null,
        excludeWorkoutId: workout.id,
      });
      setPrevSessions(history);

      // Sinnvolle Vorbelegung aus letzter Einheit oder Plan-Ziel
      const latestSet = history[0]?.sets.find((s) => isWorkingSetType(s.setType));
      if (latestSet) {
        setLoadKg(
          WHEEL_WEIGHT_OPTIONS.reduce((best, opt) =>
            Math.abs(opt - latestSet.loadKg) < Math.abs(best - latestSet.loadKg)
              ? opt
              : best
          )
        );
        setRepsFull(Math.min(30, Math.max(1, latestSet.repsFull)));
      } else {
        setRepsFull(slot.repMin ?? 10);
      }
    },
    [selectedSetupIdBySlot, workout.id]
  );

  useEffect(() => {
    if (!activeSlot) return;
    setEditingSetId(null);
    setEditingSetupParams(false);
    setEditingVideoUrl(false);
    setPrevExpanded(false);
    setSetupPanelOpen(false);
    setDraftVideoUrl(activeSlot.videoUrl ?? '');
    void loadExerciseContext(activeSlot);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSlot?.slotKey, activeSlot?.exerciseId]);

  // Automatische Satztyp- & Seiten-Vorwahl (z. B. Top-Set 6–8 / Backoff 8–10!)
  useEffect(() => {
    if (!activeSlot || editingSetId !== null) return;
    const loggedWorkingCount = currentSlotSets.filter((s) =>
      isWorkingSetType(s.setType)
    ).length;
    const nextTarget = getTargetForSetIndex({
      workingSetIndex: loggedWorkingCount,
      repMin: activeSlot.repMin,
      repMax: activeSlot.repMax,
      setScheme: activeSlot.setScheme,
    });
    setSetType(setTypeVisible ? nextTarget.setType : 'working');
    if (nextTarget.repMin !== null && currentSlotSets.length === 0) {
      setRepsFull(nextTarget.repMin);
    }
  }, [activeSlot, currentSlotSets, editingSetId, setTypeVisible]);

  useEffect(() => {
    if (sideInfo.isUnilateral) {
      if (side === 'both') setSide('left');
    } else {
      setSide('both');
    }
  }, [sideInfo.isUnilateral, side]);

  useEffect(() => {
    if (effectiveEffort.value === 'RPE' && effortValue < 5) {
      setEffortValue(8.5);
    } else if (effectiveEffort.value === 'RIR' && effortValue > 5) {
      setEffortValue(1);
    }
  }, [effectiveEffort.value, effortValue]);

  // Pausen-Stoppuhr-Tick (zählt frei nach oben ohne starre Vorgabe)
  useEffect(() => {
    if (!timerRunning) return;
    const timer = window.setInterval(() => {
      setRestElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [timerRunning]);

  // Sanftes Scrollen zur gewählten Übungskarte
  const activateAndScrollToSlot = useCallback((slotKey: string) => {
    setActiveSlotKey(slotKey);
    window.requestAnimationFrame(() => {
      const el = cardRefs.current.get(slotKey);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, []);

  // ===== DRAG-AND-DROP UMSORTIEREN (LONG-PRESS & GRIFF-SYMBOL) =====
  const clearPendingLongPress = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    pendingDragRef.current = null;
  }, []);

  const syncCardDragOffset = useCallback((slotKey: string, pointerY: number) => {
    const listEl = cardsListRef.current;
    const cardEl = cardRefs.current.get(slotKey);
    if (!listEl || !cardEl) return;
    const listTop = listEl.getBoundingClientRect().top;
    const naturalTop = listTop + cardEl.offsetTop;
    const rawOffset = pointerY - grabOffsetYRef.current - naturalTop;
    const minOffset = -cardEl.offsetTop - 24;
    const maxOffset =
      listEl.offsetHeight - cardEl.offsetTop - cardEl.offsetHeight + 24;
    const clamped = Math.max(minOffset, Math.min(maxOffset, rawOffset));
    setDragOffsetY(clamped);
  }, []);

  const beginDrag = useCallback((slotKey: string, startClientY: number) => {
    const listEl = cardsListRef.current;
    const cardEl = cardRefs.current.get(slotKey);
    if (listEl && cardEl) {
      const naturalTop = listEl.getBoundingClientRect().top + cardEl.offsetTop;
      // Wenn die aktive Karte beim Ziehen einklappt, Griffhöhe auf Kopfzeile begrenzen
      grabOffsetYRef.current = Math.max(
        16,
        Math.min(52, startClientY - naturalTop)
      );
    } else {
      grabOffsetYRef.current = 32;
    }
    pointerYRef.current = startClientY;
    draggingSlotKeyRef.current = slotKey;
    setDragOffsetY(0);
    setDraggingSlotKey(slotKey);
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(18);
      } catch {
        // Ignorieren
      }
    }
  }, []);

  const handleGripPointerDown = useCallback(
    (slotKey: string, e: ReactPointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      beginDrag(slotKey, e.clientY);
    },
    [beginDrag]
  );

  const handleHeaderPointerDown = useCallback(
    (slotKey: string, e: ReactPointerEvent<HTMLElement>) => {
      if ((e.target as HTMLElement).closest('button, input, a')) return;
      clearPendingLongPress();
      const startX = e.clientX;
      const startY = e.clientY;
      pendingDragRef.current = { slotKey, startX, startY };
      longPressTimerRef.current = window.setTimeout(() => {
        if (pendingDragRef.current?.slotKey === slotKey) {
          beginDrag(slotKey, startY);
          pendingDragRef.current = null;
        }
      }, 300);
    },
    [beginDrag, clearPendingLongPress]
  );

  const handlePendingMove = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (!pendingDragRef.current) return;
      const dx = Math.abs(e.clientX - pendingDragRef.current.startX);
      const dy = Math.abs(e.clientY - pendingDragRef.current.startY);
      if (dx > 8 || dy > 8) {
        clearPendingLongPress();
      }
    },
    [clearPendingLongPress]
  );

  useEffect(() => {
    if (!draggingSlotKey) return;

    const handleWindowMove = (e: PointerEvent) => {
      const draggedKey = draggingSlotKeyRef.current;
      if (!draggedKey) return;
      e.preventDefault();

      const pointerY = e.clientY;
      pointerYRef.current = pointerY;
      syncCardDragOffset(draggedKey, pointerY);

      const listEl = cardsListRef.current;
      if (!listEl) return;
      const listTop = listEl.getBoundingClientRect().top;

      setSlots((prev) => {
        const fromIdx = prev.findIndex((s) => s.slotKey === draggedKey);
        if (fromIdx < 0) return prev;

        let targetIdx = fromIdx;
        for (let i = 0; i < prev.length; i += 1) {
          if (i === fromIdx) continue;
          const el = cardRefs.current.get(prev[i].slotKey);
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
        return copy;
      });
    };

    const handleWindowEnd = () => {
      clearPendingLongPress();
      draggingSlotKeyRef.current = null;
      setDraggingSlotKey(null);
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
  }, [draggingSlotKey, syncCardDragOffset, clearPendingLongPress]);

  useLayoutEffect(() => {
    if (!draggingSlotKey) return;
    syncCardDragOffset(draggingSlotKey, pointerYRef.current);
  }, [slots, draggingSlotKey, syncCardDragOffset]);

  useEffect(() => {
    return () => clearPendingLongPress();
  }, [clearPendingLongPress]);

  // Progressions-Hinweis (SPEC 3.6): prüft aktuelle Einheit, sonst letzte Vorwoche
  const progressionHint = useMemo(() => {
    if (!activeSlot) return null;
    if (
      shouldRecommendWeightIncrease({
        loggedSets: currentSlotSets,
        targetSets: activeSlot.targetSets,
        repMax: activeSlot.repMax,
        setScheme: activeSlot.setScheme,
      })
    ) {
      return 'Alle Arbeitssätze heute am oberen Zielbereich → Nächstes Mal Gewicht erhöhen';
    }
    const latestPrev = prevSessions[0];
    if (
      latestPrev &&
      shouldRecommendWeightIncrease({
        loggedSets: latestPrev.sets,
        targetSets: activeSlot.targetSets,
        repMax: activeSlot.repMax,
        setScheme: activeSlot.setScheme,
      })
    ) {
      return `Letzte Einheit (${formatIsoDateDe(
        latestPrev.workoutDate
      )}) voll erreicht → Gewicht erhöhen`;
    }
    return null;
  }, [activeSlot, currentSlotSets, prevSessions]);

  const commitTitle = async () => {
    const cleaned = draftTitle.trim();
    if (cleaned.length > 0 && cleaned !== workoutTitle) {
      setWorkoutTitle(cleaned);
      await renameWorkoutSession(workout.id, cleaned);
      onWorkoutChanged();
    }
    setEditingTitle(false);
  };

  const handleLogOrUpdateSet = async () => {
    if (!activeSlot) return;
    setSavingSet(true);
    try {
      const setupId =
        activeSetup?.id ??
        (await ensureActiveSetupForExercise(
          activeSlot.exerciseId,
          activeSlot.defaultSetupId
        ));

      const existingSet =
        editingSetId !== null
          ? currentSlotSets.find((s) => s.id === editingSetId)
          : null;
      const nextOrder = existingSet
        ? existingSet.setOrder
        : currentSlotSets.length + 1;

      const saved = await saveWorkoutSet({
        id: existingSet?.id,
        workoutId: workout.id,
        setupId,
        templateItemId: activeSlot.templateItemId,
        setOrder: nextOrder,
        side: sideInfo.isUnilateral ? (side === 'right' ? 'right' : 'left') : 'both',
        setType: setTypeVisible ? setType : existingSet ? existingSet.setType : 'working',
        loadKg,
        addedWeightKg,
        repsFull,
        repsPartials,
        effortType: effectiveEffort.value,
        effortValue: effortVisible
          ? effortValue
          : existingSet
            ? existingSet.effortValue
            : null,
        tempo: tempo.trim() || null,
        restSeconds: restElapsedSeconds > 0 ? restElapsedSeconds : null,
        intensityTechnique: intensityTechnique.trim() || null,
      });

      setSetsBySlot((prev) => {
        const list = prev[activeSlot.slotKey] ?? [];
        const nextList = existingSet
          ? list.map((s) => (s.id === saved.id ? saved : s))
          : [...list, saved];
        return { ...prev, [activeSlot.slotKey]: nextList };
      });

      // Zusatzsatz-Freigabe nach dem Loggen wieder schließen, damit sauber gefragt wird
      if (isWorkingSetType(saved.setType)) {
        setExtraSetUnlockedBySlot((prev) => ({
          ...prev,
          [activeSlot.slotKey]: false,
        }));
      }

      setEditingSetId(null);
      setRepsPartials(0);
      // Stoppuhr automatisch ab 00:00 neu starten (rein informativ, kein Limit)
      setRestElapsedSeconds(0);
      setTimerRunning(true);
      onWorkoutChanged();
    } finally {
      setSavingSet(false);
    }
  };

  const handleSelectLoggedSet = (setItem: WorkoutSetRecord) => {
    if (editingSetId === setItem.id) {
      setEditingSetId(null);
      return;
    }
    setEditingSetId(setItem.id);
    setSetType(setItem.setType);
    setSide(setItem.side);
    setLoadKg(setItem.loadKg);
    setAddedWeightKg(setItem.addedWeightKg);
    setRepsFull(setItem.repsFull);
    setRepsPartials(setItem.repsPartials);
    if (setItem.effortValue !== null) setEffortValue(setItem.effortValue);
    setTempo(setItem.tempo ?? '');
    setIntensityTechnique(setItem.intensityTechnique ?? '');
    if (setItem.addedWeightKg > 0 || setItem.repsPartials > 0) {
      setExtrasExpanded(true);
    }
  };

  const handleDeleteLoggedSet = async (setId: number) => {
    if (!activeSlot) return;
    await deleteWorkoutSet(setId);
    setSetsBySlot((prev) => ({
      ...prev,
      [activeSlot.slotKey]: (prev[activeSlot.slotKey] ?? []).filter(
        (s) => s.id !== setId
      ),
    }));
    if (editingSetId === setId) setEditingSetId(null);
    onWorkoutChanged();
  };

  const startEditingSetup = () => {
    if (!activeSetup) return;
    setDraftSetupFields({
      cam_setting: activeSetup.camSetting,
      seat_height: activeSetup.seatHeight,
      grip_type: activeSetup.gripType,
      grip_height: activeSetup.gripHeight,
      grip_width: activeSetup.gripWidth,
      cable_specs: activeSetup.cableSpecs,
    });
    setSetupPanelOpen(true);
    setEditingSetupParams(true);
  };

  const handleSaveSetupVersion = async () => {
    if (!activeSetup || !activeSlot) return;
    const { newSetupId } = await updateSetupAsNewVersion(activeSetup.id, {
      exerciseId: activeSetup.exerciseId,
      machineId: activeSetup.machineId,
      setupLabel: activeSetup.setupLabel,
      executionType: activeSetup.executionType,
      unilateralLimb: activeSetup.unilateralLimb,
      customLeftLabel: activeSetup.customLeftLabel,
      customRightLabel: activeSetup.customRightLabel,
      effortTypeOverride: activeSetup.effortTypeOverride,
      fieldOverrides: activeSetup.fieldOverrides,
      camSetting: draftSetupFields.cam_setting,
      seatHeight: draftSetupFields.seat_height,
      gripType: draftSetupFields.grip_type,
      gripHeight: draftSetupFields.grip_height,
      gripWidth: draftSetupFields.grip_width,
      cableSpecs: draftSetupFields.cable_specs,
    });
    const groups = await listSetupGroupsForExercise(activeSlot.exerciseId);
    setSetupGroups(groups);
    setSelectedSetupIdBySlot((prev) => ({
      ...prev,
      [activeSlot.slotKey]: newSetupId,
    }));
    setEditingSetupParams(false);
    onWorkoutChanged();
  };

  const handleSaveVideoUrl = async () => {
    if (!activeSlot) return;
    const cleaned = draftVideoUrl.trim() || null;
    if (activeSlot.templateItemId) {
      await updateTemplateItemVideoUrl(activeSlot.templateItemId, cleaned);
    }
    setSlots((prev) =>
      prev.map((s) =>
        s.slotKey === activeSlot.slotKey ? { ...s, videoUrl: cleaned } : s
      )
    );
    setEditingVideoUrl(false);
    onWorkoutChanged();
  };

  const handlePickExercise = (exercise: ExerciseRecord) => {
    if (pickerMode === 'swap' && activeSlot) {
      setSlots((prev) =>
        prev.map((s) =>
          s.slotKey === activeSlot.slotKey
            ? {
                ...s,
                exerciseId: exercise.id,
                exerciseDisplayName: exercise.resolvedDisplayName,
                muscleGroupName: exercise.muscleGroupName,
                defaultSetupId: null,
              }
            : s
        )
      );
    } else if (pickerMode === 'add') {
      const nextKey = `added-${Date.now()}-${exercise.id}`;
      const nextSlot: ActiveWorkoutExerciseSlot = {
        slotKey: nextKey,
        templateItemId: null,
        templateName: 'Zusatzübung',
        exerciseId: exercise.id,
        exerciseDisplayName: exercise.resolvedDisplayName,
        muscleGroupName: exercise.muscleGroupName,
        defaultSetupId: null,
        targetSets: 2,
        repMin: 8,
        repMax: 12,
        setScheme: [],
        restMinSeconds: null,
        restMaxSeconds: null,
        cues: null,
        videoUrl: null,
      };
      setSlots((prev) => [...prev, nextSlot]);
      activateAndScrollToSlot(nextKey);
    }
    setPickerMode('none');
  };

  // Gesamtsummen & Muskelgruppen-Volumen für Post-Workout-Heatmap
  const allLoggedSets = useMemo(
    () => Object.values(setsBySlot).flat(),
    [setsBySlot]
  );
  const totalWorkingSets = useMemo(
    () => allLoggedSets.filter((s) => isWorkingSetType(s.setType)).length,
    [allLoggedSets]
  );
  const totalVolumeKg = useMemo(
    () =>
      allLoggedSets.reduce(
        (sum, s) => sum + (s.loadKg + s.addedWeightKg) * s.repsFull,
        0
      ),
    [allLoggedSets]
  );

  const muscleVolumeItems: MuscleVolumeItem[] = useMemo(() => {
    const map = new Map<
      string,
      { muscleGroupId: number; muscleGroupName: string; hardSets: number; tonnageKg: number }
    >();
    let nextVirtualId = 1;

    for (const slot of slots) {
      const workingSets = (setsBySlot[slot.slotKey] ?? []).filter((s) =>
        isWorkingSetType(s.setType)
      );
      if (workingSets.length === 0) continue;
      const mgName = slot.muscleGroupName || 'Sonstige';
      const tonnage = workingSets.reduce(
        (acc, s) => acc + (s.loadKg + s.addedWeightKg) * s.repsFull,
        0
      );
      const existing = map.get(mgName);
      if (existing) {
        existing.hardSets += workingSets.length;
        existing.tonnageKg += tonnage;
      } else {
        const matchedMg = muscleGroups.find((m) => m.name === mgName);
        map.set(mgName, {
          muscleGroupId: matchedMg?.id ?? nextVirtualId++,
          muscleGroupName: mgName,
          hardSets: workingSets.length,
          tonnageKg: tonnage,
        });
      }
    }

    const list = Array.from(map.values()).sort(
      (a, b) => b.hardSets - a.hardSets || b.tonnageKg - a.tonnageKg
    );
    const total = list.reduce((sum, it) => sum + it.hardSets, 0);
    return list.map((it) => ({
      ...it,
      tonnageKg: Number(it.tonnageKg.toFixed(1)),
      sharePercent: total > 0 ? Math.round((it.hardSets / total) * 100) : 0,
    }));
  }, [slots, setsBySlot, muscleGroups]);

  // Nächste offene Übung ermitteln (für „Weiter zur nächsten Übung“)
  const nextPendingSlot = useMemo(() => {
    if (slots.length === 0 || activeSlotIdx < 0) return null;
    for (let i = activeSlotIdx + 1; i < slots.length; i += 1) {
      const s = slots[i];
      const done = (setsBySlot[s.slotKey] ?? []).filter((st) =>
        isWorkingSetType(st.setType)
      ).length;
      if (done < s.targetSets) return s;
    }
    if (activeSlotIdx + 1 < slots.length) {
      return slots[activeSlotIdx + 1];
    }
    for (let i = 0; i < activeSlotIdx; i += 1) {
      const s = slots[i];
      const done = (setsBySlot[s.slotKey] ?? []).filter((st) =>
        isWorkingSetType(st.setType)
      ).length;
      if (done < s.targetSets) return s;
    }
    return null;
  }, [slots, activeSlotIdx, setsBySlot]);

  // Overlays: Übung tauschen / hinzufügen
  if (pickerMode !== 'none') {
    return (
      <ExercisePickerSheet
        title={pickerMode === 'swap' ? 'Übung tauschen' : 'Übung hinzufügen'}
        subtitle={
          pickerMode === 'swap' && activeSlot
            ? `Ersetzt: ${activeSlot.exerciseDisplayName}`
            : `Wird an „${workoutTitle}“ angehängt`
        }
        muscleGroups={muscleGroups}
        exercises={allExercises}
        onPick={handlePickExercise}
        onCancel={() => setPickerMode('none')}
      />
    );
  }

  // Overlay: Workout abschließen (inkl. Gelb->Dunkelrot Muskelgruppen-Heatmap!)
  if (finishOpen) {
    const initialTemplateIds = Array.from(
      new Set(
        initialSlots
          .map((s) => s.templateId)
          .filter((id): id is number => typeof id === 'number')
      )
    );
    const singleTemplateId =
      initialTemplateIds.length === 1 ? initialTemplateIds[0] : null;
    const singleTemplateName =
      singleTemplateId !== null
        ? initialSlots.find((s) => s.templateId === singleTemplateId)
            ?.templateName ?? workoutTitle
        : null;
    const templateHasChanges =
      singleTemplateId !== null &&
      (slots.length !== initialSlots.length ||
        slots.some(
          (s, i) =>
            s.exerciseId !== initialSlots[i]?.exerciseId ||
            s.slotKey !== initialSlots[i]?.slotKey
        ));

    return (
      <FinishWorkoutSheet
        workoutTitle={workoutTitle}
        workoutDateIso={workout.workoutDate}
        dailyLogId={workout.dailyLogId}
        exerciseCount={slots.length}
        loggedSetCount={allLoggedSets.length}
        workingSetCount={totalWorkingSets}
        totalVolumeKg={totalVolumeKg}
        muscleVolumeItems={muscleVolumeItems}
        saveToTemplateName={singleTemplateName}
        templateHasChanges={templateHasChanges}
        onConfirmFinish={async ({ title, rating, notes, saveToTemplate }) => {
          if (saveToTemplate && singleTemplateId !== null) {
            await updateTemplateExercises(
              singleTemplateId,
              slots.map((slot) => {
                const loggedWorking = (setsBySlot[slot.slotKey] ?? []).filter(
                  (st) => isWorkingSetType(st.setType)
                ).length;
                return {
                  templateItemId: slot.templateItemId,
                  exerciseId: slot.exerciseId,
                  targetSets:
                    loggedWorking > 0 ? loggedWorking : slot.targetSets,
                  repMin: slot.repMin,
                  repMax: slot.repMax,
                };
              })
            );
          }
          await finishWorkoutSession({
            workoutId: workout.id,
            title,
            rating,
            notes,
          });
          onWorkoutChanged();
          onWorkoutFinished();
        }}
        onCancel={() => setFinishOpen(false)}
      />
    );
  }

  const visibleSetupFields = SETUP_OPTIONAL_FIELDS.filter(
    (meta) =>
      showAllSetupFields ||
      resolveFieldVisibility(
        meta.key,
        settings.fieldConfig,
        linkedMachine?.fieldOverrides,
        activeSetup?.fieldOverrides
      ).visible
  );
  const hiddenSetupCount =
    SETUP_OPTIONAL_FIELDS.length -
    SETUP_OPTIONAL_FIELDS.filter(
      (meta) =>
        resolveFieldVisibility(
          meta.key,
          settings.fieldConfig,
          linkedMachine?.fieldOverrides,
          activeSetup?.fieldOverrides
        ).visible
    ).length;

  const setupSummaryParts = activeSetup
    ? [
        activeSetup.setupLabel ?? 'Standard-Setup',
        activeSetup.seatHeight ? `Sitz: ${activeSetup.seatHeight}` : null,
        activeSetup.gripType ? `Griff: ${activeSetup.gripType}` : null,
        activeSetup.camSetting ? `Cam: ${activeSetup.camSetting}` : null,
        `v${activeSetup.version}`,
      ].filter(Boolean)
    : ['Standard-Setup v1'];

  const safeVideoHref = sanitizeExternalUrl(activeSlot?.videoUrl ?? null);
  const nextWorkingIndex = currentSlotSets.filter((s) =>
    isWorkingSetType(s.setType)
  ).length;
  const currentTarget = activeSlot
    ? getTargetForSetIndex({
        workingSetIndex: nextWorkingIndex,
        repMin: activeSlot.repMin,
        repMax: activeSlot.repMax,
        setScheme: activeSlot.setScheme,
      })
    : null;

  const isTargetReachedForActive =
    Boolean(activeSlot) &&
    activeSlot!.targetSets > 0 &&
    nextWorkingIndex >= activeSlot!.targetSets;
  const showCompletionGate =
    isTargetReachedForActive &&
    editingSetId === null &&
    !extraSetUnlockedBySlot[resolvedActiveKey];

  const completedExercisesCount = slots.filter((s) => {
    const working = (setsBySlot[s.slotKey] ?? []).filter((st) =>
      isWorkingSetType(st.setType)
    ).length;
    return s.targetSets > 0 && working >= s.targetSets;
  }).length;

  return (
    <div
      className="flex flex-col gap-3 bg-transparent px-[var(--spacing-screen-x)] pt-3 pb-8"
      onPointerMove={handlePendingMove}
      onPointerUp={clearPendingLongPress}
      onPointerCancel={clearPendingLongPress}
    >
      {/* Kompakter Kopf: Trainingsname + Fortschritt (keine oberen Übungs-Tabs!) */}
      <header className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          {editingTitle ? (
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <input
                type="text"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void commitTitle();
                }}
                aria-label="Name der Trainingseinheit"
                className="min-h-[44px] min-w-0 flex-1 rounded-[var(--radius-sm)] border border-[var(--color-accent-border)] bg-surface-elevated px-2.5 text-xs font-semibold text-ink focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void commitTitle()}
                aria-label="Trainingsname übernehmen"
                className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-accent text-ink-on-accent"
              >
                <Check size={16} strokeWidth={2.5} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setEditingTitle(true)}
              className="flex min-h-[40px] min-w-0 items-center gap-1.5 text-left text-xs font-semibold text-ink-secondary hover:text-ink"
            >
              <span className="truncate font-display text-base font-bold text-white">
                {workoutTitle}
              </span>
              <span className="text-ink-muted">·</span>
              <span className="shrink-0 font-mono text-[11px] text-ink-muted tabular-nums">
                {completedExercisesCount}/{slots.length} Übungen
              </span>
              <Pencil size={12} className="shrink-0 text-accent-secondary" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setFinishOpen(true)}
            className="flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--color-accent-border)] bg-accent-soft px-3 text-xs font-bold text-accent hover:bg-accent hover:text-ink-on-accent"
          >
            <Flag size={14} aria-hidden="true" />
            <span>Beenden</span>
          </button>
        </div>

        {slots.length > 1 && (
          <p className="text-[11px] text-ink-muted">
            Nach unten scrollen für die nächste Übung · Karte gedrückt halten oder
            Griff ziehen zum Verschieben
          </p>
        )}
      </header>

      {/* Kompakte Pausen-Stoppuhr (läuft automatisch nach jedem Satz hoch, kein Limit) */}
      <AppCard className="px-3.5 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                timerRunning
                  ? 'bg-accent-soft text-accent'
                  : 'bg-surface-elevated text-ink-muted'
              }`}
            >
              <Timer size={17} aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-medium text-ink-muted">
                Pausen-Stoppuhr · {timerRunning ? 'läuft nach Gefühl' : 'bereit'}
              </p>
              <p
                className={`font-mono text-xl font-bold leading-tight tabular-nums ${
                  timerRunning ? 'text-accent' : 'text-white'
                }`}
              >
                {formatRestClock(restElapsedSeconds)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                setRestElapsedSeconds(0);
              }}
              aria-label="Stoppuhr auf 00:00 zurücksetzen"
              className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-[12px] border border-hairline bg-surface-elevated text-ink-secondary hover:text-white"
            >
              <RotateCcw size={16} />
            </button>
            <button
              type="button"
              onClick={() => setTimerRunning((prev) => !prev)}
              aria-label={
                timerRunning ? 'Stoppuhr pausieren' : 'Stoppuhr starten'
              }
              className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-[12px] border border-[var(--color-accent-border)] bg-accent-soft text-accent hover:bg-accent hover:text-ink-on-accent"
            >
              {timerRunning ? <Pause size={17} /> : <Play size={17} />}
            </button>
          </div>
        </div>
      </AppCard>

      {/* Vertikale schwebende Übungs-Karten in Trainingsreihenfolge */}
      {slots.length === 0 ? (
        <AppCard className="space-y-3">
          <p className="text-sm font-semibold text-ink">
            Noch keine Übung im Workout
          </p>
          <p className="text-xs text-ink-secondary">
            Füge deine erste Übung aus dem Katalog hinzu, um Sätze zu loggen.
          </p>
          <button
            type="button"
            onClick={() => setPickerMode('add')}
            className="flex min-h-[var(--spacing-touch-lg)] w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-accent font-display text-base font-bold text-ink-on-accent"
          >
            <Plus size={18} />
            <span>Erste Übung hinzufügen</span>
          </button>
        </AppCard>
      ) : (
        <div
          ref={cardsListRef}
          className={`relative flex flex-col gap-3 ${
            draggingSlotKey ? 'touch-none' : ''
          }`}
        >
          {slots.map((slot, idx) => {
            const slotSets = setsBySlot[slot.slotKey] ?? [];
            const slotWorkingCount = slotSets.filter((s) =>
              isWorkingSetType(s.setType)
            ).length;
            const slotDone =
              slot.targetSets > 0 && slotWorkingCount >= slot.targetSets;
            const isActive = slot.slotKey === resolvedActiveKey && !draggingSlotKey;
            const isDragging = draggingSlotKey === slot.slotKey;

            return (
              <article
                key={slot.slotKey}
                ref={(el) => {
                  if (el) cardRefs.current.set(slot.slotKey, el);
                  else cardRefs.current.delete(slot.slotKey);
                }}
                style={
                  isDragging
                    ? {
                        transform: `translate3d(0, ${dragOffsetY}px, 0) scale(1.025)`,
                        zIndex: 35,
                      }
                    : undefined
                }
                className={`relative scroll-mt-3 rounded-[20px] border ${
                  isDragging
                    ? 'border-accent bg-surface-elevated shadow-[0_18px_46px_rgba(0,0,0,0.88)] ring-2 ring-accent/80'
                    : draggingSlotKey
                      ? 'border-dashed border-white/15 bg-surface/75 opacity-80 transition-transform duration-150'
                      : isActive
                        ? 'border-white/15 bg-surface shadow-[0_8px_28px_rgba(0,0,0,0.45)] transition-all duration-150'
                        : slotDone
                          ? 'border-white/[0.06] bg-surface/75 transition-all duration-150'
                          : 'border-white/[0.08] bg-surface transition-all duration-150'
                }`}
              >
                {/* Schwebender Karten-Kopf (Antippen öffnet Karte, Griff/Long-Press verschiebt live mit Finger) */}
                <div
                  onPointerDown={(e) => handleHeaderPointerDown(slot.slotKey, e)}
                  className="flex items-center gap-2.5 px-3 py-3 select-none"
                >
                  <button
                    type="button"
                    onPointerDown={(e) => handleGripPointerDown(slot.slotKey, e)}
                    aria-label={`${slot.exerciseDisplayName} verschieben`}
                    className={`flex min-h-[44px] min-w-[34px] shrink-0 cursor-grab touch-none items-center justify-center rounded-[10px] active:cursor-grabbing ${
                      isDragging
                        ? 'bg-accent text-white'
                        : 'text-ink-muted hover:bg-surface-elevated hover:text-white'
                    }`}
                  >
                    <GripVertical size={18} />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!draggingSlotKeyRef.current) {
                        setActiveSlotKey(slot.slotKey);
                      }
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <MuscleGroupIllustration
                      muscleName={slot.muscleGroupName}
                      size="xs"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                        <span className="font-mono font-semibold tabular-nums">
                          {idx + 1}.
                        </span>
                        <span className="truncate">{slot.muscleGroupName}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`shrink-0 font-mono font-semibold tabular-nums ${
                            slotDone
                              ? 'text-[#34D399]'
                              : isActive
                                ? 'text-accent'
                                : 'text-ink-secondary'
                          }`}
                        >
                          {slotWorkingCount}/{slot.targetSets} Sätze
                        </span>
                      </div>
                      <h2
                        className={`mt-0.5 truncate font-display font-bold leading-snug ${
                          isActive
                            ? 'text-lg text-white'
                            : 'text-base text-ink'
                        }`}
                      >
                        {slot.exerciseDisplayName}
                      </h2>
                      {!isActive && (
                        <p className="mt-0.5 truncate font-mono text-[11px] text-ink-muted tabular-nums">
                          {formatRepTargetSummary(
                            slot.repMin,
                            slot.repMax,
                            slot.setScheme
                          )}
                          {slotSets.length > 0 && (
                            <>
                              {' · '}
                              {slotSets
                                .map((s) => `${formatWeightDe(s.loadKg)}×${s.repsFull}`)
                                .join(', ')}
                            </>
                          )}
                        </p>
                      )}
                    </div>
                  </button>

                  {isActive ? (
                    <button
                      type="button"
                      onClick={() => setPickerMode('swap')}
                      className="flex min-h-[40px] shrink-0 items-center gap-1 rounded-[12px] border border-hairline bg-surface-elevated px-2.5 text-xs font-semibold text-ink-secondary hover:text-white"
                    >
                      <ArrowLeftRight size={13} aria-hidden="true" />
                      <span>Tauschen</span>
                    </button>
                  ) : slotDone ? (
                    <span
                      aria-label="Übung erledigt"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#34D399]/15 text-[#34D399]"
                    >
                      <Check size={16} strokeWidth={2.5} />
                    </span>
                  ) : (
                    <ChevronDown
                      size={18}
                      className="shrink-0 text-ink-muted"
                      aria-hidden="true"
                    />
                  )}
                </div>

                {/* Ausgeklappter aktiver Übungsinhalt */}
                {isActive && activeSlot && (
                  <div className="space-y-3 border-t border-[var(--color-divider)] px-3.5 pt-3 pb-3.5">
                    {/* Ziel-Wdh. & Hinweise / Video */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-accent-secondary tabular-nums">
                        Plan: {activeSlot.targetSets}{' '}
                        {setTypeVisible
                          ? activeSlot.targetSets === 1
                            ? 'Arbeitssatz'
                            : 'Arbeitssätze'
                          : activeSlot.targetSets === 1
                            ? 'Satz'
                            : 'Sätze'}{' '}
                        ·{' '}
                        {formatRepTargetSummary(
                          activeSlot.repMin,
                          activeSlot.repMax,
                          activeSlot.setScheme
                        )}
                      </span>
                      {!safeVideoHref && !editingVideoUrl && (
                        <button
                          type="button"
                          onClick={() => setEditingVideoUrl(true)}
                          className="inline-flex min-h-[32px] items-center gap-1 text-[11px] font-medium text-ink-muted hover:text-accent"
                        >
                          <Link2 size={12} aria-hidden="true" />
                          <span>Video-Link</span>
                        </button>
                      )}
                    </div>

                    {(activeSlot.cues || safeVideoHref || editingVideoUrl) && (
                      <div className="rounded-[12px] border border-hairline bg-oled px-3 py-2 text-xs">
                        {activeSlot.cues && (
                          <p className="leading-relaxed text-ink-secondary">
                            {activeSlot.cues}
                          </p>
                        )}
                        {safeVideoHref && !editingVideoUrl && (
                          <div className="mt-1 flex items-center justify-between gap-2">
                            <a
                              href={safeVideoHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[36px] items-center gap-1.5 font-semibold text-accent hover:underline"
                            >
                              <ExternalLink size={14} aria-hidden="true" />
                              <span>Ausführungs-Video öffnen</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => setEditingVideoUrl(true)}
                              className="min-h-[36px] px-2 text-[11px] text-ink-muted hover:text-ink"
                            >
                              Ändern
                            </button>
                          </div>
                        )}
                        {editingVideoUrl && (
                          <div className="mt-1.5 flex items-center gap-1.5">
                            <input
                              type="url"
                              value={draftVideoUrl}
                              onChange={(e) => setDraftVideoUrl(e.target.value)}
                              placeholder="https://youtube.com/…"
                              className="min-h-[42px] min-w-0 flex-1 rounded-[10px] border border-hairline bg-surface-elevated px-2.5 text-xs text-ink placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => void handleSaveVideoUrl()}
                              className="min-h-[42px] rounded-[10px] bg-accent px-3 text-xs font-bold text-ink-on-accent"
                            >
                              OK
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingVideoUrl(false)}
                              className="min-h-[42px] rounded-[10px] border border-hairline bg-surface px-2.5 text-xs text-ink-muted"
                            >
                              ✕
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Progressions-Hinweis */}
                    {progressionHint && (
                      <div className="flex items-start gap-2 rounded-[12px] border border-[var(--color-accent-border)] bg-accent-soft px-3 py-2">
                        <TrendingUp
                          size={16}
                          className="mt-0.5 shrink-0 text-accent"
                          aria-hidden="true"
                        />
                        <p className="text-xs font-semibold leading-snug text-ink">
                          {progressionHint}
                        </p>
                      </div>
                    )}

                    {/* Setup & Vorwoche als kompakte ausklappbare Leisten */}
                    <div className="space-y-1.5">
                      <div className="overflow-hidden rounded-[14px] border border-hairline bg-oled">
                        <button
                          type="button"
                          onClick={() => setSetupPanelOpen((prev) => !prev)}
                          aria-expanded={setupPanelOpen}
                          className="flex min-h-[44px] w-full items-center justify-between gap-2 px-3 py-1.5 text-left transition-colors hover:bg-surface-elevated"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <SlidersHorizontal
                              size={14}
                              className="shrink-0 text-accent"
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <span className="block truncate text-xs font-semibold text-ink">
                                {setupSummaryParts.join(' · ')}
                              </span>
                              {linkedMachine && (
                                <span className="block truncate text-[11px] text-ink-muted">
                                  {linkedMachine.name}
                                  {linkedMachine.loadType === 'plate_loaded'
                                    ? ` · Plate (${labelPlateEntryMode(
                                        linkedMachine.plateEntryMode
                                      )})`
                                    : linkedMachine.loadType
                                      ? ` · ${labelLoadType(linkedMachine.loadType)}`
                                      : ''}
                                </span>
                              )}
                            </div>
                          </div>
                          {setupPanelOpen ? (
                            <ChevronUp size={16} className="shrink-0 text-accent" />
                          ) : (
                            <ChevronDown size={16} className="shrink-0 text-ink-muted" />
                          )}
                        </button>

                        {setupPanelOpen && activeSetup && (
                          <div className="space-y-2.5 border-t border-[var(--color-divider)] px-3 py-2.5">
                            {setupGroups.length > 1 && !editingSetupParams && (
                              <div className="flex flex-wrap gap-1.5">
                                {setupGroups.map((g) => (
                                  <button
                                    key={g.rootId}
                                    type="button"
                                    onClick={() =>
                                      setSelectedSetupIdBySlot((prev) => ({
                                        ...prev,
                                        [activeSlot.slotKey]: g.active.id,
                                      }))
                                    }
                                    className={`min-h-[36px] rounded-[10px] border px-2.5 text-xs font-semibold ${
                                      g.active.id === activeSetup.id
                                        ? 'border-[var(--color-accent-border)] bg-accent-soft text-accent'
                                        : 'border-hairline bg-surface-elevated text-ink-secondary'
                                    }`}
                                  >
                                    {g.active.setupLabel ?? 'Standard-Setup'} (v
                                    {g.active.version})
                                  </button>
                                ))}
                              </div>
                            )}

                            {editingSetupParams ? (
                              <>
                                <p className="text-[11px] text-ink-secondary">
                                  Speichern legt{' '}
                                  <strong className="font-mono text-ink">
                                    v{activeSetup.version + 1}
                                  </strong>{' '}
                                  an · v{activeSetup.version} bleibt archiviert.
                                </p>
                                <div className="space-y-2">
                                  {visibleSetupFields.map((meta) => (
                                    <OptionalFieldInput
                                      key={meta.key}
                                      id={`active-setup-${meta.key}`}
                                      label={meta.label}
                                      placeholder={meta.placeholder}
                                      value={draftSetupFields[meta.key]}
                                      onChange={(next) =>
                                        setDraftSetupFields((prev) => ({
                                          ...prev,
                                          [meta.key]: next,
                                        }))
                                      }
                                    />
                                  ))}
                                </div>
                                {hiddenSetupCount > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setShowAllSetupFields((prev) => !prev)
                                    }
                                    className="flex min-h-[40px] w-full items-center justify-center rounded-[10px] border border-hairline bg-surface-elevated px-3 text-xs font-semibold text-ink-secondary"
                                  >
                                    {showAllSetupFields
                                      ? 'Nur aktive Felder anzeigen'
                                      : `Alle 6 Parameter anzeigen (+${hiddenSetupCount})`}
                                  </button>
                                )}
                                <div className="grid grid-cols-[1fr_2fr] gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={() => setEditingSetupParams(false)}
                                    className="min-h-[44px] rounded-[10px] border border-hairline bg-surface text-xs font-semibold text-ink-secondary"
                                  >
                                    Abbrechen
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleSaveSetupVersion()}
                                    className="min-h-[44px] rounded-[10px] bg-accent px-3 text-xs font-bold text-ink-on-accent"
                                  >
                                    Als v{activeSetup.version + 1} speichern
                                  </button>
                                </div>
                              </>
                            ) : (
                              <>
                                <div className="divide-y divide-[var(--color-divider)] rounded-[10px] border border-hairline bg-surface px-3 py-1">
                                  {visibleSetupFields.map((meta) => (
                                    <OptionalFieldDisplay
                                      key={meta.key}
                                      label={meta.label}
                                      value={getSetupFieldValue(activeSetup, meta.key)}
                                    />
                                  ))}
                                </div>
                                <button
                                  type="button"
                                  onClick={startEditingSetup}
                                  className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-[10px] border border-[var(--color-accent-border)] bg-accent-soft px-3 text-xs font-bold text-accent hover:bg-accent hover:text-ink-on-accent"
                                >
                                  <GitBranch size={14} aria-hidden="true" />
                                  <span>
                                    Sitzhöhe &amp; Parameter ändern (v
                                    {activeSetup.version + 1})
                                  </span>
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="overflow-hidden rounded-[14px] border border-hairline bg-oled">
                        <button
                          type="button"
                          onClick={() => setPrevExpanded((prev) => !prev)}
                          aria-expanded={prevExpanded}
                          className="flex min-h-[42px] w-full items-center justify-between gap-2 px-3 text-left transition-colors hover:bg-surface-elevated"
                        >
                          <span className="truncate text-xs font-semibold text-ink-secondary">
                            Vorwoche (letzte 2 Einheiten) ·{' '}
                            {prevSessions.length > 0
                              ? formatIsoDateDe(prevSessions[0].workoutDate)
                              : 'Keine Historie'}
                          </span>
                          {prevExpanded ? (
                            <ChevronUp size={16} className="shrink-0 text-accent" />
                          ) : (
                            <ChevronDown size={16} className="shrink-0 text-ink-muted" />
                          )}
                        </button>

                        {prevExpanded && (
                          <div className="space-y-2 border-t border-[var(--color-divider)] px-3 py-2.5">
                            {prevSessions.length === 0 ? (
                              <p className="text-xs text-ink-muted">
                                Nach deiner ersten abgeschlossenen Einheit mit dieser
                                Übung erscheinen hier die letzten 2 Einheiten.
                              </p>
                            ) : (
                              prevSessions.map((session) => (
                                <div
                                  key={session.workoutId}
                                  className="space-y-0.5 rounded-[10px] bg-surface px-2.5 py-2 text-xs"
                                >
                                  <div className="flex items-baseline justify-between gap-2">
                                    <span className="font-mono font-semibold text-accent-secondary tabular-nums">
                                      {formatIsoDateDe(session.workoutDate)}
                                    </span>
                                    <span className="truncate text-[11px] text-ink-muted">
                                      {session.workoutTitle} · v{session.setupVersion}
                                    </span>
                                  </div>
                                  <p className="font-mono text-[11px] leading-relaxed text-ink-secondary tabular-nums">
                                    {session.sets
                                      .map((s) => {
                                        const w =
                                          s.addedWeightKg > 0
                                            ? `${formatWeightDe(s.loadKg)}+${formatDecimalDe(
                                                s.addedWeightKg,
                                                1
                                              )}`
                                            : formatWeightDe(s.loadKg);
                                        const r =
                                          s.repsPartials > 0
                                            ? `${s.repsFull}+${s.repsPartials}p`
                                            : String(s.repsFull);
                                        const eff =
                                          effortVisible && s.effortValue !== null
                                            ? ` (${s.effortType} ${formatDecimalDe(
                                                s.effortValue,
                                                1
                                              )})`
                                            : '';
                                        return `${w} kg × ${r}${eff}`;
                                      })
                                      .join('  ·  ')}
                                  </p>
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Geloggte Sätze dieser Übung */}
                    {currentSlotSets.length > 0 && (
                      <div className="flex flex-col gap-1.5">
                        {currentSlotSets.map((s, sIdx) => {
                          const target = getTargetForSetIndex({
                            workingSetIndex: sIdx,
                            repMin: activeSlot.repMin,
                            repMax: activeSlot.repMax,
                            setScheme: activeSlot.setScheme,
                          });
                          const sideLabel =
                            s.side === 'left'
                              ? sideInfo.leftLabel
                              : s.side === 'right'
                                ? sideInfo.rightLabel
                                : undefined;
                          const mapped: LoggedSetItem = {
                            id: s.id,
                            setOrder: s.setOrder,
                            setTypeLabel: labelSetType(s.setType),
                            targetReps: target.label,
                            loadKg: s.loadKg,
                            addedWeightKg: s.addedWeightKg,
                            reps: s.repsFull,
                            partials: s.repsPartials,
                            rir: s.effortValue,
                            effortType: s.effortType,
                            sideLabel,
                            completed: true,
                          };
                          return (
                            <div key={s.id} className="flex items-center gap-1.5">
                              <div className="min-w-0 flex-1">
                                <SetRow
                                  setItem={mapped}
                                  isActive={editingSetId === s.id}
                                  density="balanced"
                                  showEffort={effortVisible}
                                  showSetType={setTypeVisible}
                                  onSelect={() => handleSelectLoggedSet(s)}
                                  onToggleComplete={() => handleSelectLoggedSet(s)}
                                />
                              </div>
                              {editingSetId === s.id && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteLoggedSet(s.id)}
                                  aria-label={`Satz ${s.setOrder} löschen`}
                                  className="flex min-h-[var(--spacing-touch)] min-w-[var(--spacing-touch)] shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-[var(--color-score-1)] bg-surface text-[var(--color-score-1)]"
                                >
                                  <Trash2 size={16} />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* ENTWEDER: Plan-Ziel erreicht -> Weiter zur nächsten Übung oder Zusatzsatz */}
                    {showCompletionGate ? (
                      <div className="space-y-2.5 rounded-[16px] border border-[#34D399]/30 bg-[#34D399]/[0.07] p-3.5">
                        <div className="flex items-center gap-2">
                          <CheckCircle2
                            size={18}
                            className="shrink-0 text-[#34D399]"
                            aria-hidden="true"
                          />
                          <div>
                            <p className="text-sm font-bold text-white">
                              Geplante Sätze abgeschlossen ({nextWorkingIndex}/
                              {activeSlot.targetSets})
                            </p>
                            <p className="text-[11px] text-ink-secondary">
                              Satz antippen zum Bearbeiten oder direkt weiter zur
                              nächsten Übung.
                            </p>
                          </div>
                        </div>

                        {nextPendingSlot ? (
                          <button
                            type="button"
                            onClick={() =>
                              activateAndScrollToSlot(nextPendingSlot.slotKey)
                            }
                            className="flex min-h-[var(--spacing-touch-lg)] w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-accent px-4 text-sm font-bold text-ink-on-accent shadow-[var(--shadow-accent-cta)] transition-transform active:scale-[0.98]"
                          >
                            <span className="truncate">
                              Weiter: {nextPendingSlot.exerciseDisplayName}
                            </span>
                            <ArrowRight size={17} className="shrink-0" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setFinishOpen(true)}
                            className="flex min-h-[var(--spacing-touch-lg)] w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-accent px-4 text-sm font-bold text-ink-on-accent shadow-[var(--shadow-accent-cta)] transition-transform active:scale-[0.98]"
                          >
                            <Flag size={16} aria-hidden="true" />
                            <span>Workout abschließen</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            setExtraSetUnlockedBySlot((prev) => ({
                              ...prev,
                              [activeSlot.slotKey]: true,
                            }))
                          }
                          className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-[12px] border border-hairline bg-surface px-3 text-xs font-semibold text-ink-secondary hover:text-white"
                        >
                          <Plus size={14} aria-hidden="true" />
                          <span>Zusatzsatz hinzufügen</span>
                        </button>
                      </div>
                    ) : (
                      /* ODER: Satz-Eingabe per Scroll-Rad */
                      <div className="space-y-3 rounded-[16px] border border-white/[0.06] bg-oled p-3">
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="text-sm font-semibold text-ink">
                            {editingSetId !== null
                              ? 'Ausgewählten Satz bearbeiten'
                              : isTargetReachedForActive
                                ? setTypeVisible
                                  ? `Zusatzsatz · ${labelSetType(setType)}`
                                  : `Satz ${nextWorkingIndex + 1} (Zusatz)`
                                : !setTypeVisible
                                  ? `Satz ${nextWorkingIndex + 1} von ${activeSlot.targetSets}`
                                  : isWorkingSetType(setType)
                                    ? `Satz ${nextWorkingIndex + 1} von ${activeSlot.targetSets} · ${labelSetType(
                                        setType
                                      )}`
                                    : `${labelSetType(setType)}`}
                          </h3>
                          <span className="font-mono text-xs text-ink-muted tabular-nums">
                            Ziel {currentTarget?.label ?? 'frei'} Wdh.
                          </span>
                        </div>

                        {/* Satztyp-Wahl (nur sichtbar, wenn Satztypen in Einstellungen aktiv) */}
                        {setTypeVisible && (
                          <div className="grid grid-cols-5 gap-1">
                            {SET_TYPE_OPTIONS.map((opt) => (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => setSetType(opt.value)}
                                className={`min-h-[38px] rounded-[10px] border px-1 text-[11px] font-semibold transition-colors ${
                                  setType === opt.value
                                    ? 'border-[var(--color-accent-border)] bg-accent-soft text-accent'
                                    : 'border-hairline bg-surface-elevated text-ink-muted hover:text-ink'
                                }`}
                              >
                                {opt.shortLabel}
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Seite bei unilateralem Setup */}
                        {sideInfo.isUnilateral && (
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => setSide('left')}
                              className={`min-h-[42px] rounded-[10px] border px-2 text-xs font-bold ${
                                side === 'left'
                                  ? 'border-[var(--color-accent-border)] bg-accent text-ink-on-accent'
                                  : 'border-hairline bg-surface-elevated text-ink-secondary'
                              }`}
                            >
                              {sideInfo.leftLabel}
                            </button>
                            <button
                              type="button"
                              onClick={() => setSide('right')}
                              className={`min-h-[42px] rounded-[10px] border px-2 text-xs font-bold ${
                                side === 'right'
                                  ? 'border-[var(--color-accent-border)] bg-accent text-ink-on-accent'
                                  : 'border-hairline bg-surface-elevated text-ink-secondary'
                              }`}
                            >
                              {sideInfo.rightLabel}
                            </button>
                          </div>
                        )}

                        {/* Direktvergleich: Letztes Mal + Scheibenrechner */}
                        <div className="flex items-center justify-between gap-2 rounded-[10px] bg-surface px-2.5 py-2">
                          <div className="flex min-w-0 items-center gap-1.5 text-[11px]">
                            <History
                              size={13}
                              className="shrink-0 text-accent-secondary"
                              aria-hidden="true"
                            />
                            {(() => {
                              const prevWorking = prevSessions[0]?.sets.filter((s) =>
                                isWorkingSetType(s.setType)
                              );
                              const refSet =
                                prevWorking?.[nextWorkingIndex] ??
                                prevWorking?.[0] ??
                                null;
                              if (!refSet) {
                                return (
                                  <span className="truncate text-ink-muted">
                                    Letztes Mal: noch kein Satz
                                  </span>
                                );
                              }
                              return (
                                <span className="truncate font-mono font-semibold text-ink-secondary tabular-nums">
                                  Letztes Mal: {formatWeightDe(refSet.loadKg)} kg ×{' '}
                                  {refSet.repsFull}
                                  {effortVisible && refSet.effortValue !== null
                                    ? ` (${refSet.effortType} ${formatDecimalDe(
                                        refSet.effortValue,
                                        1
                                      )})`
                                    : ''}
                                </span>
                              );
                            })()}
                          </div>

                          <button
                            type="button"
                            onClick={() => setPlateCalcOpen(true)}
                            className="flex min-h-[34px] shrink-0 items-center gap-1 rounded-[8px] border border-[var(--color-accent-border)] bg-accent-soft px-2 text-[11px] font-bold text-accent hover:bg-accent hover:text-white"
                          >
                            <Disc3 size={13} aria-hidden="true" />
                            <span>Scheiben</span>
                          </button>
                        </div>

                        {/* 2- oder 3-Spalten Scroll-Rad (RIR/RPE nur wenn aktiviert) */}
                        <div
                          className={`grid gap-2 ${
                            effortVisible ? 'grid-cols-3' : 'grid-cols-2'
                          }`}
                        >
                          <ScrollWheelPicker
                            label="Gewicht"
                            unit="kg"
                            options={WHEEL_WEIGHT_OPTIONS}
                            value={loadKg}
                            decimals={1}
                            onChange={setLoadKg}
                          />
                          <ScrollWheelPicker
                            label="Wdh."
                            options={WHEEL_REP_OPTIONS}
                            value={repsFull}
                            decimals={0}
                            onChange={setRepsFull}
                          />
                          {effortVisible && (
                            <ScrollWheelPicker
                              label={effectiveEffort.value}
                              options={
                                effectiveEffort.value === 'RPE'
                                  ? WHEEL_RPE_OPTIONS
                                  : WHEEL_RIR_OPTIONS
                              }
                              value={effortValue}
                              decimals={1}
                              onChange={setEffortValue}
                            />
                          )}
                        </div>

                        {/* Schnelltasten: −2,5 / +2,5 kg & −1 / +1 Wdh. */}
                        <div className="grid grid-cols-4 gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setLoadKg((prev) =>
                                Math.max(0, Number((prev - 2.5).toFixed(1)))
                              )
                            }
                            className="min-h-[40px] rounded-[10px] border border-hairline bg-surface-elevated font-mono text-xs font-bold text-ink-secondary hover:text-ink"
                          >
                            −2,5 kg
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setLoadKg((prev) =>
                                Math.min(250, Number((prev + 2.5).toFixed(1)))
                              )
                            }
                            className="min-h-[40px] rounded-[10px] border border-[var(--color-accent-border)] bg-accent-soft font-mono text-xs font-bold text-accent hover:bg-accent hover:text-ink-on-accent"
                          >
                            +2,5 kg
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setRepsFull((prev) => Math.max(1, prev - 1))
                            }
                            className="min-h-[40px] rounded-[10px] border border-hairline bg-surface-elevated font-mono text-xs font-bold text-ink-secondary hover:text-ink"
                          >
                            −1 Wdh.
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setRepsFull((prev) => Math.min(30, prev + 1))
                            }
                            className="min-h-[40px] rounded-[10px] border border-[var(--color-accent-border)] bg-accent-soft font-mono text-xs font-bold text-accent hover:bg-accent hover:text-ink-on-accent"
                          >
                            +1 Wdh.
                          </button>
                        </div>

                        {/* Extras */}
                        <button
                          type="button"
                          onClick={() => setExtrasExpanded((prev) => !prev)}
                          className="flex min-h-[42px] w-full items-center justify-between gap-2 rounded-[10px] border border-hairline bg-surface px-3 text-xs text-ink-secondary hover:text-ink"
                        >
                          <span className="font-mono tabular-nums">
                            Zusatzgewicht: {formatDecimalDe(addedWeightKg, 2)} kg ·
                            Partials: {repsPartials}
                          </span>
                          {extrasExpanded ? (
                            <ChevronUp size={15} className="text-accent" />
                          ) : (
                            <ChevronDown size={15} className="text-ink-muted" />
                          )}
                        </button>

                        {extrasExpanded && (
                          <div className="space-y-2.5 rounded-[12px] border border-hairline bg-surface p-2.5">
                            <StepperControl
                              label="Zusatzgewicht (z. B. Mikro-Scheiben / Gürtel)"
                              unit="kg"
                              value={addedWeightKg}
                              step={1.25}
                              min={0}
                              max={100}
                              decimals={2}
                              spacious={false}
                              onChange={setAddedWeightKg}
                            />
                            <StepperControl
                              label="Partials (Teilwiederholungen)"
                              value={repsPartials}
                              step={1}
                              min={0}
                              max={20}
                              decimals={0}
                              spacious={false}
                              onChange={setRepsPartials}
                            />
                            {tempoVisible && (
                              <input
                                type="text"
                                value={tempo}
                                onChange={(e) => setTempo(e.target.value)}
                                placeholder="Tempo (z. B. 3-1-1-0)"
                                className="min-h-[42px] w-full rounded-[10px] border border-hairline bg-surface-elevated px-3 text-xs text-ink placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
                              />
                            )}
                            {techniqueVisible && (
                              <input
                                type="text"
                                value={intensityTechnique}
                                onChange={(e) =>
                                  setIntensityTechnique(e.target.value)
                                }
                                placeholder="Intensitätstechnik (z. B. Rest-Pause, Dropset)"
                                className="min-h-[42px] w-full rounded-[10px] border border-hairline bg-surface-elevated px-3 text-xs text-ink placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
                              />
                            )}
                          </div>
                        )}

                        {/* Haupt-CTA: Satz loggen */}
                        <button
                          type="button"
                          disabled={savingSet}
                          onClick={() => void handleLogOrUpdateSet()}
                          className="relative flex min-h-[var(--spacing-touch-lg)] w-full items-center justify-center rounded-[var(--radius-control)] bg-accent px-11 text-sm font-bold tracking-wide text-ink-on-accent shadow-[var(--shadow-accent-cta)] transition-transform duration-150 active:scale-[0.98] disabled:opacity-60"
                        >
                          <span className="truncate whitespace-nowrap">
                            {editingSetId !== null
                              ? 'Änderung am Satz speichern'
                              : isTargetReachedForActive
                                ? 'Zusatzsatz loggen'
                                : !setTypeVisible || isWorkingSetType(setType)
                                  ? `Satz ${nextWorkingIndex + 1} von ${activeSlot.targetSets} loggen`
                                  : `${labelSetType(setType)} loggen`}
                          </span>
                          <Check
                            size={18}
                            strokeWidth={2.75}
                            className="absolute right-4 shrink-0"
                          />
                        </button>

                        {isTargetReachedForActive && editingSetId === null && (
                          <button
                            type="button"
                            onClick={() =>
                              setExtraSetUnlockedBySlot((prev) => ({
                                ...prev,
                                [activeSlot.slotKey]: false,
                              }))
                            }
                            className="min-h-[36px] w-full text-xs font-medium text-ink-muted hover:text-white"
                          >
                            Abbrechen
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Einhändige Aktionen im unteren Bereich */}
      <div className="flex flex-col gap-2 pt-2">
        <button
          type="button"
          onClick={() => setPickerMode('add')}
          className="flex min-h-[var(--spacing-touch)] w-full items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-dashed border-white/15 bg-surface px-4 text-xs font-semibold text-accent hover:border-[var(--color-accent-border)]"
        >
          <Plus size={15} aria-hidden="true" />
          <span>Übung zum Workout hinzufügen</span>
        </button>

        <button
          type="button"
          onClick={() => setFinishOpen(true)}
          className="flex min-h-[var(--spacing-touch-lg)] w-full items-center justify-center gap-2 rounded-[var(--radius-control)] border border-[var(--color-accent-border)] bg-surface px-4 font-display text-sm font-bold text-headline hover:bg-accent-soft"
        >
          <Flag size={16} aria-hidden="true" />
          <span>
            Workout abschließen ({totalWorkingSets}{' '}
            {setTypeVisible ? 'Arbeitssätze' : 'Sätze'})
          </span>
        </button>

        {confirmDiscard ? (
          <div className="rounded-[var(--radius-control)] border border-[var(--color-score-1)] bg-surface p-3">
            <p className="text-xs text-ink">
              Laufendes Workout wirklich verwerfen? Alle darin geloggten Sätze
              werden gelöscht.
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmDiscard(false)}
                className="min-h-[var(--spacing-touch)] rounded-[var(--radius-sm)] border border-hairline bg-oled text-xs font-semibold text-ink-secondary"
              >
                Weiter trainieren
              </button>
              <button
                type="button"
                onClick={() => void onDiscardWorkout()}
                className="min-h-[var(--spacing-touch)] rounded-[var(--radius-sm)] bg-[var(--color-score-1)] text-xs font-bold text-oled"
              >
                Ja, verwerfen
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmDiscard(true)}
            className="min-h-[44px] text-xs font-medium text-ink-muted hover:text-[var(--color-score-1)]"
          >
            Workout abbrechen &amp; verwerfen
          </button>
        )}
      </div>

      <PlateCalculatorModal
        open={plateCalcOpen}
        initialWeightKg={loadKg}
        onClose={() => setPlateCalcOpen(false)}
        onApplyWeight={(kg) => {
          const snapped = WHEEL_WEIGHT_OPTIONS.reduce((best, opt) =>
            Math.abs(opt - kg) < Math.abs(best - kg) ? opt : best
          );
          setLoadKg(snapped);
        }}
      />
    </div>
  );
}
