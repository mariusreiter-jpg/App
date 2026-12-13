import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { GripVertical } from 'lucide-react';
import { useIsTabletLandscape } from '../layout/TabletLayoutContext';

export interface DraggableBoardItem {
  id: string;
  label: string;
  render: (dragHandle: ReactNode) => ReactNode;
}

export interface LandscapeColumnsLayout {
  left: string[];
  right: string[];
}

interface DraggableCardBoardProps {
  /** Eindeutiger Basis-Schlüssel pro Tab / Ansicht für localStorage-Persistenz */
  storageKey: string;
  /** Karten in ihrer Standard-Reihenfolge */
  items: ReadonlyArray<DraggableBoardItem>;
  /** Optionale Standard-Spaltenverteilung im 2-Spalten-Layout */
  defaultLandscapeColumns?: {
    left: ReadonlyArray<string>;
    right: ReadonlyArray<string>;
  };
  /** Erzwingt 2-Spalten-Masonry auch im Hochformat (z. B. Muskelgruppen-Kacheln) */
  forceTwoColumns?: boolean;
  /** Abstand zwischen Karten und Spalten (Standard: gap-3) */
  gapClass?: string;
  /** Optionaler Callback nach Abschluss eines Drag-Vorgangs (z. B. für SQLite-Sortierung) */
  onCommitOrder?: (orderedIds: string[]) => void;
}

type ColumnKey = 'left' | 'right';

interface ActiveDragState {
  id: string;
  width: number;
  height: number;
  grabOffsetX: number;
  grabOffsetY: number;
  x: number;
  y: number;
}

function buildDefaultColumns(
  itemIds: ReadonlyArray<string>,
  preset?: { left: ReadonlyArray<string>; right: ReadonlyArray<string> }
): LandscapeColumnsLayout {
  const validSet = new Set(itemIds);
  const seen = new Set<string>();
  const left: string[] = [];
  const right: string[] = [];

  if (preset) {
    for (const id of preset.left) {
      if (validSet.has(id) && !seen.has(id)) {
        seen.add(id);
        left.push(id);
      }
    }
    for (const id of preset.right) {
      if (validSet.has(id) && !seen.has(id)) {
        seen.add(id);
        right.push(id);
      }
    }
  }

  for (const id of itemIds) {
    if (!seen.has(id)) {
      seen.add(id);
      if (left.length <= right.length) left.push(id);
      else right.push(id);
    }
  }

  return { left, right };
}

function reconcileOrder(
  stored: ReadonlyArray<string>,
  currentIds: ReadonlyArray<string>
): string[] {
  const validSet = new Set(currentIds);
  const seen = new Set<string>();
  const next: string[] = [];

  for (const id of stored) {
    if (validSet.has(id) && !seen.has(id)) {
      seen.add(id);
      next.push(id);
    }
  }
  for (const id of currentIds) {
    if (!seen.has(id)) {
      seen.add(id);
      next.push(id);
    }
  }
  return next;
}

function reconcileColumns(
  stored: LandscapeColumnsLayout,
  currentIds: ReadonlyArray<string>,
  preset?: { left: ReadonlyArray<string>; right: ReadonlyArray<string> }
): LandscapeColumnsLayout {
  const validSet = new Set(currentIds);
  const seen = new Set<string>();
  const left: string[] = [];
  const right: string[] = [];

  for (const id of stored.left) {
    if (validSet.has(id) && !seen.has(id)) {
      seen.add(id);
      left.push(id);
    }
  }
  for (const id of stored.right) {
    if (validSet.has(id) && !seen.has(id)) {
      seen.add(id);
      right.push(id);
    }
  }

  const presetLeft = new Set(preset?.left ?? []);
  const presetRight = new Set(preset?.right ?? []);

  for (const id of currentIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    if (presetLeft.has(id)) {
      left.push(id);
    } else if (presetRight.has(id)) {
      right.push(id);
    } else if (left.length <= right.length) {
      left.push(id);
    } else {
      right.push(id);
    }
  }

  return { left, right };
}

function readStoredOrder(
  storageKey: string,
  currentIds: ReadonlyArray<string>
): string[] {
  try {
    const raw = localStorage.getItem(`${storageKey}_order_v1`);
    if (!raw) return [...currentIds];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...currentIds];
    const ids = parsed.filter((v): v is string => typeof v === 'string');
    return reconcileOrder(ids, currentIds);
  } catch {
    return [...currentIds];
  }
}

function saveStoredOrder(storageKey: string, order: string[]): void {
  try {
    localStorage.setItem(`${storageKey}_order_v1`, JSON.stringify(order));
  } catch {
    // ignore storage errors
  }
}

function readStoredColumns(
  storageKey: string,
  currentIds: ReadonlyArray<string>,
  preset?: { left: ReadonlyArray<string>; right: ReadonlyArray<string> }
): LandscapeColumnsLayout {
  try {
    const raw = localStorage.getItem(`${storageKey}_cols_v1`);
    if (!raw) return buildDefaultColumns(currentIds, preset);
    const parsed = JSON.parse(raw) as Partial<LandscapeColumnsLayout> | null;
    if (!parsed || !Array.isArray(parsed.left) || !Array.isArray(parsed.right)) {
      return buildDefaultColumns(currentIds, preset);
    }
    const left = parsed.left.filter((v): v is string => typeof v === 'string');
    const right = parsed.right.filter((v): v is string => typeof v === 'string');
    return reconcileColumns({ left, right }, currentIds, preset);
  } catch {
    return buildDefaultColumns(currentIds, preset);
  }
}

function saveStoredColumns(
  storageKey: string,
  cols: LandscapeColumnsLayout
): void {
  try {
    localStorage.setItem(`${storageKey}_cols_v1`, JSON.stringify(cols));
  } catch {
    // ignore storage errors
  }
}

function interleaveColumns(cols: LandscapeColumnsLayout): string[] {
  const result: string[] = [];
  const maxLen = Math.max(cols.left.length, cols.right.length);
  for (let i = 0; i < maxLen; i += 1) {
    if (i < cols.left.length) result.push(cols.left[i]);
    if (i < cols.right.length) result.push(cols.right[i]);
  }
  return result;
}

/**
 * Einheitliches Vollformat-Drag-&-Drop-Board mit 2-Spalten-Masonry im Tablet-Querformat:
 * - Karten behalten beim Ziehen 100 % ihrer echten Größe (kein Einklappen/Verkleinern)
 * - Mittelpunkt-Tracking via offsetTop (immun gegen laufende CSS-Transforms)
 * - Sanfte FLIP-Gleit-Animation beim Andocken (220ms cubic-bezier(0.22, 1, 0.36, 1))
 * - Zwei unabhängige vertikale Spalten im Querformat sorgen für exakt gleiche Abstände
 *   auch bei unterschiedlich hohen Karten
 */
export function DraggableCardBoard({
  storageKey,
  items,
  defaultLandscapeColumns,
  forceTwoColumns = false,
  gapClass = 'gap-3',
  onCommitOrder,
}: DraggableCardBoardProps) {
  const isTabletLandscape = useIsTabletLandscape();
  const isTwoColumn = isTabletLandscape || forceTwoColumns;

  const itemIds = useMemo(() => items.map((item) => item.id), [items]);
  const itemIdsRef = useRef<string[]>(itemIds);
  itemIdsRef.current = itemIds;

  const defaultColsRef = useRef(defaultLandscapeColumns);
  defaultColsRef.current = defaultLandscapeColumns;

  const onCommitOrderRef = useRef(onCommitOrder);
  onCommitOrderRef.current = onCommitOrder;

  const [order, setOrder] = useState<string[]>(() =>
    readStoredOrder(storageKey, itemIds)
  );
  const [landscapeColumns, setLandscapeColumns] =
    useState<LandscapeColumnsLayout>(() =>
      readStoredColumns(storageKey, itemIds, defaultLandscapeColumns)
    );

  // Wenn sich der storageKey ändert (z. B. anderer aktiver Split), gespeichertes Layout laden
  const prevStorageKeyRef = useRef(storageKey);
  useEffect(() => {
    if (prevStorageKeyRef.current === storageKey) return;
    prevStorageKeyRef.current = storageKey;
    setOrder(readStoredOrder(storageKey, itemIdsRef.current));
    setLandscapeColumns(
      readStoredColumns(storageKey, itemIdsRef.current, defaultColsRef.current)
    );
  }, [storageKey]);

  const [activeDrag, setActiveDrag] = useState<ActiveDragState | null>(null);
  const activeDragRef = useRef<ActiveDragState | null>(null);
  const didReorderDuringDragRef = useRef(false);
  const latestCommittedOrderRef = useRef<string[] | null>(null);

  const floatingCardRef = useRef<HTMLDivElement | null>(null);
  const boardContainerRef = useRef<HTMLDivElement | null>(null);
  const leftColRef = useRef<HTMLDivElement | null>(null);
  const rightColRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const flipBeforeRectsRef = useRef<Map<string, DOMRect> | null>(null);

  const itemsById = useMemo(() => {
    const map = new Map<string, DraggableBoardItem>();
    for (const item of items) {
      map.set(item.id, item);
    }
    return map;
  }, [items]);

  const visibleOrder = useMemo(
    () => reconcileOrder(order, itemIds),
    [order, itemIds]
  );

  const visibleCols = useMemo(
    () => reconcileColumns(landscapeColumns, itemIds, defaultLandscapeColumns),
    [landscapeColumns, itemIds, defaultLandscapeColumns]
  );

  const captureCardPositions = useCallback((excludeId: string) => {
    const rects = new Map<string, DOMRect>();
    rowRefs.current.forEach((el, id) => {
      if (id === excludeId) return;
      rects.set(id, el.getBoundingClientRect());
    });
    flipBeforeRectsRef.current = rects;
  }, []);

  const handleDragStart = useCallback(
    (id: string, e: ReactPointerEvent<HTMLElement>) => {
      e.preventDefault();
      e.stopPropagation();
      const cardEl = rowRefs.current.get(id);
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
      didReorderDuringDragRef.current = false;
      latestCommittedOrderRef.current = null;
      activeDragRef.current = drag;
      setActiveDrag(drag);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(14);
        } catch {
          // ignore
        }
      }
    },
    []
  );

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
      const scrollContainer = boardContainerRef.current?.closest(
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
      const currentIds = itemIdsRef.current;

      if (isTwoColumn) {
        const containerEl = boardContainerRef.current;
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
          const synced = reconcileColumns(
            prev,
            currentIds,
            defaultColsRef.current
          );
          const sourceCol: ColumnKey = synced.left.includes(draggedId)
            ? 'left'
            : 'right';
          const sourceIdx = synced[sourceCol].indexOf(draggedId);
          if (sourceIdx < 0) return prev;

          const targetOthers = synced[targetCol].filter(
            (id) => id !== draggedId
          );
          let insertIdx = 0;
          for (const otherId of targetOthers) {
            const el = rowRefs.current.get(otherId);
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

          const nextLeft = synced.left.filter((id) => id !== draggedId);
          const nextRight = synced.right.filter((id) => id !== draggedId);
          const targetList = targetCol === 'left' ? nextLeft : nextRight;
          targetList.splice(insertIdx, 0, draggedId);

          const nextCols: LandscapeColumnsLayout = {
            left: nextLeft,
            right: nextRight,
          };
          saveStoredColumns(storageKey, nextCols);
          didReorderDuringDragRef.current = true;
          latestCommittedOrderRef.current = interleaveColumns(nextCols);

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
        const listEl = boardContainerRef.current;
        if (!listEl) return;
        const listTop = listEl.getBoundingClientRect().top;

        setOrder((prev) => {
          const synced = reconcileOrder(prev, currentIds);
          const fromIdx = synced.indexOf(draggedId);
          if (fromIdx < 0) return prev;

          const others = synced.filter((id) => id !== draggedId);
          let insertIdx = 0;
          for (const otherId of others) {
            const el = rowRefs.current.get(otherId);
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
          saveStoredOrder(storageKey, nextOrder);
          didReorderDuringDragRef.current = true;
          latestCommittedOrderRef.current = nextOrder;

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
      if (
        didReorderDuringDragRef.current &&
        latestCommittedOrderRef.current &&
        onCommitOrderRef.current
      ) {
        onCommitOrderRef.current(latestCommittedOrderRef.current);
      }
      didReorderDuringDragRef.current = false;
      latestCommittedOrderRef.current = null;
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
  }, [draggingId, isTwoColumn, storageKey, captureCardPositions]);

  // FLIP-Animation: verdrängte Karten gleiten sanft in ihre neue Andock-Position
  useLayoutEffect(() => {
    const beforeRects = flipBeforeRectsRef.current;
    if (!beforeRects || beforeRects.size === 0) return;
    flipBeforeRectsRef.current = null;

    beforeRects.forEach((beforeRect, id) => {
      const el = rowRefs.current.get(id);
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
  }, [order, landscapeColumns]);

  const buildDragHandle = useCallback(
    (item: DraggableBoardItem) => (
      <button
        type="button"
        onPointerDown={(e) => handleDragStart(item.id, e)}
        aria-label={`${item.label} verschieben`}
        className="flex h-7 w-6 shrink-0 cursor-grab touch-none items-center justify-center rounded-[6px] text-ink-muted/75 transition-colors hover:bg-white/[0.06] hover:text-white active:cursor-grabbing active:bg-accent/25 active:text-accent"
      >
        <GripVertical size={15} aria-hidden="true" />
      </button>
    ),
    [handleDragStart]
  );

  const renderSlot = (id: string) => {
    const item = itemsById.get(id);
    if (!item) return null;
    const isDragged = activeDrag?.id === id;

    return (
      <div
        key={id}
        ref={(el) => {
          if (el) rowRefs.current.set(id, el);
          else rowRefs.current.delete(id);
        }}
        className="relative"
      >
        {isDragged && activeDrag ? (
          <div
            style={{ height: `${activeDrag.height}px` }}
            aria-hidden="true"
            className="flex w-full items-center justify-center rounded-[var(--radius-card)] border border-dashed border-accent/55 bg-accent/[0.06] transition-all duration-150"
          >
            <span className="px-3 text-center text-xs font-semibold text-accent/80">
              {item.label}
            </span>
          </div>
        ) : (
          item.render(buildDragHandle(item))
        )}
      </div>
    );
  };

  const draggedItem = activeDrag ? itemsById.get(activeDrag.id) : null;

  const floatingOverlay =
    activeDrag && draggedItem && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={floatingCardRef}
            style={{
              width: `${activeDrag.width}px`,
              transform: `translate3d(${activeDragRef.current?.x ?? activeDrag.x}px, ${activeDragRef.current?.y ?? activeDrag.y}px, 0) scale(1.015)`,
            }}
            className="pointer-events-none fixed top-0 left-0 z-50 origin-top-left rounded-[var(--radius-card)] shadow-[0_24px_64px_rgba(0,0,0,0.88)] ring-2 ring-accent/75 will-change-transform"
          >
            {draggedItem.render(buildDragHandle(draggedItem))}
          </div>,
          document.body
        )
      : null;

  if (items.length === 0) return null;

  return (
    <>
      {isTwoColumn ? (
        <div
          ref={boardContainerRef}
          className={`relative grid grid-cols-2 items-start ${gapClass} ${
            activeDrag ? 'touch-none select-none' : ''
          }`}
        >
          <div
            ref={leftColRef}
            className={`relative flex min-h-[100px] min-w-0 flex-col ${gapClass}`}
          >
            {visibleCols.left.map(renderSlot)}
          </div>
          <div
            ref={rightColRef}
            className={`relative flex min-h-[100px] min-w-0 flex-col ${gapClass}`}
          >
            {visibleCols.right.map(renderSlot)}
          </div>
        </div>
      ) : (
        <div
          ref={boardContainerRef}
          className={`relative flex flex-col ${gapClass} ${
            activeDrag ? 'touch-none select-none' : ''
          }`}
        >
          {visibleOrder.map(renderSlot)}
        </div>
      )}
      {floatingOverlay}
    </>
  );
}
