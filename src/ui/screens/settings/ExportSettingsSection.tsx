import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  GripVertical,
  RotateCcw,
  Share2,
} from 'lucide-react';
import { AppCard } from '../../components/AppCard';
import {
  getColumnDefinition,
  getDefaultExportColumnPreferences,
  type ExportColumnPreference,
  type ExportDateFormat,
} from '../../../data/export/exportColumns';
import {
  buildDailyTrackerExportArtifacts,
  buildTrainingExportArtifacts,
  createSampleExportDataset,
  generateLiveExports,
  getExportSettings,
  getExportStats,
  saveExportColumns,
  saveExportDateFormat,
  type ExportSettings,
  type ExportStatsSummary,
} from '../../../data/export/exportRepository';
import { getLocalTodayIso } from '../../../data/workout/workoutRepository';
import { shareViaAndroidNativeBridge } from '../../../data/native/androidNativeBridge';

interface ExportSettingsSectionProps {
  onDataChanged?: () => void;
  dragHandle?: ReactNode;
}

type PreviewTab = 'daily' | 'weeks' | 'training';

async function shareOrDownloadFile(params: {
  filename: string;
  mimeType: string;
  content: Uint8Array | string;
}): Promise<'shared' | 'downloaded'> {
  // 1. Natives Android-Teilen-Menü über FileProvider (APK auf dem Handy)
  if (
    shareViaAndroidNativeBridge({
      fileName: params.filename,
      mimeType: params.mimeType,
      content: params.content,
      folder: 'exports',
    })
  ) {
    return 'shared';
  }

  const blobPart: BlobPart =
    typeof params.content === 'string'
      ? params.content
      : new Uint8Array(params.content);
  const blob = new Blob([blobPart], { type: params.mimeType });

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof File !== 'undefined'
  ) {
    try {
      const file = new File([blob], params.filename, { type: params.mimeType });
      if (
        typeof navigator.canShare !== 'function' ||
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: params.filename,
          files: [file],
        });
        return 'shared';
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'shared';
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = params.filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}

/**
 * Schritt 6 (SPEC 3.10): Export (.xlsx mit Reitern „Täglich“ + „Wochen“, deutsches CSV,
 * Training-Satz-Export), Drag-&-Drop-Spaltenkonfiguration (25 Spalten) und Beispieldatei-Vorschau.
 */
export function ExportSettingsSection({
  onDataChanged,
  dragHandle,
}: ExportSettingsSectionProps) {
  const [settings, setSettings] = useState<ExportSettings | null>(null);
  const [stats, setStats] = useState<ExportStatsSummary | null>(null);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewTab, setPreviewTab] = useState<PreviewTab>('weeks');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropTargetIndex, setDropTargetIndex] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const [cfg, st] = await Promise.all([getExportSettings(), getExportStats()]);
    setSettings(cfg);
    setStats(st);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const persistColumns = async (next: ExportColumnPreference[]) => {
    const updated = await saveExportColumns(next);
    setSettings(updated);
    setStats((prev) =>
      prev
        ? {
            ...prev,
            visibleColumnsCount: updated.columns.filter((c) => c.visible).length,
          }
        : prev
    );
    onDataChanged?.();
  };

  const handleToggleColumn = async (index: number) => {
    if (!settings) return;
    const next = settings.columns.map((col, idx) =>
      idx === index ? { ...col, visible: !col.visible } : col
    );
    // Mindestens 1 Spalte sichtbar halten
    if (!next.some((c) => c.visible)) return;
    await persistColumns(next);
  };

  const handleMoveColumn = async (fromIndex: number, toIndex: number) => {
    if (!settings) return;
    if (
      fromIndex === toIndex ||
      toIndex < 0 ||
      toIndex >= settings.columns.length
    ) {
      return;
    }
    const next = [...settings.columns];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    await persistColumns(next);
  };

  const handleResetColumns = async () => {
    await persistColumns(getDefaultExportColumnPreferences());
    setFeedback('25 Standard-Spalten nach SPEC 3.10 wiederhergestellt.');
  };

  const handleChangeDateFormat = async (nextFmt: ExportDateFormat) => {
    if (!settings || settings.dateFormat === nextFmt) return;
    const updated = await saveExportDateFormat(nextFmt);
    setSettings(updated);
    onDataChanged?.();
  };

  const handleExportFile = async (
    kind: 'daily_xlsx' | 'daily_csv' | 'training_xlsx' | 'training_csv',
    useSampleFallback = false
  ) => {
    setBusyAction(kind);
    setFeedback(null);
    try {
      const today = getLocalTodayIso();
      const built = await generateLiveExports(useSampleFallback);
      const suffix = built.isSampleData ? '_Beispiel' : '';
      let filename = '';
      let mimeType = '';
      let content: Uint8Array | string = '';

      if (kind === 'daily_xlsx') {
        filename = `Taeglicher_Tracker_${today}${suffix}.xlsx`;
        mimeType =
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        content = built.dailyXlsx;
      } else if (kind === 'daily_csv') {
        filename = `Taeglicher_Tracker_${today}${suffix}.csv`;
        mimeType = 'text/csv;charset=utf-8';
        content = built.dailyCsv;
      } else if (kind === 'training_xlsx') {
        filename = `Training_Saetze_${today}${suffix}.xlsx`;
        mimeType =
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        content = built.trainingXlsx;
      } else {
        filename = `Training_Saetze_${today}${suffix}.csv`;
        mimeType = 'text/csv;charset=utf-8';
        content = built.trainingCsv;
      }

      const outcome = await shareOrDownloadFile({
        filename,
        mimeType,
        content,
      });
      const sourceNote = built.isSampleData
        ? ' (Beispieldatei – noch keine eigenen Tage erfasst)'
        : '';
      setFeedback(
        outcome === 'shared'
          ? `Teilen-Dialog geöffnet: ${filename}${sourceNote}`
          : `Datei erstellt: ${filename}${sourceNote}`
      );
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Export konnte nicht erstellt werden.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  // Live-Vorschau der Beispieldatei mit der aktuell konfigurierten Spalten-Reihenfolge
  const samplePreview = settings
    ? (() => {
        const sample = createSampleExportDataset();
        const daily = buildDailyTrackerExportArtifacts({
          logs: sample.logs,
          settings,
        });
        const training = buildTrainingExportArtifacts(
          sample.trainingSets,
          settings.dateFormat
        );
        return { daily, training };
      })()
    : null;

  const hasOwnData =
    (stats?.dailyLogsCount ?? 0) > 0 || (stats?.trainingSetsCount ?? 0) > 0;

  return (
    <div className="flex flex-col gap-3">
      {/* ===== EXPORT & TEILEN (.xlsx + .csv, Täglicher Tracker & Training) ===== */}
      <AppCard>
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-1.5">
            {dragHandle}
            <FileSpreadsheet
              className="mt-0.5 h-4 w-4 shrink-0 text-accent"
              strokeWidth={1.9}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-ink">
                Export &amp; Teilen (Excel &amp; CSV)
              </h2>
              <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                {stats
                  ? `${stats.dailyLogsCount} Tage · ${stats.weeksCount} Wochen · ${stats.trainingSetsCount} Sätze`
                  : 'Lädt …'}
              </p>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-accent-secondary">
            <Share2 size={12} aria-hidden="true" />
            <span>Offline</span>
          </span>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
          <strong className="text-ink">Täglicher Tracker (.xlsx)</strong> enthält
          die beiden Reiter <strong className="text-ink">„Täglich“</strong> und{' '}
          <strong className="text-ink">„Wochen“</strong> (Mo–So / KW +{' '}
          <span className="font-mono text-ink">DURCHSCHNITT</span>). CSV nutzt
          Semikolon (<span className="font-mono">;</span>) und Dezimalkomma.
        </p>

        {/* Täglicher Tracker Export-Buttons */}
        <div className="mt-3 space-y-2">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleExportFile('daily_xlsx', !hasOwnData)}
            className="flex min-h-[var(--spacing-touch-lg)] w-full items-center justify-between gap-2 rounded-[var(--radius-control)] bg-accent px-4 text-left text-sm font-bold text-ink-on-accent shadow-[var(--shadow-accent-cta)] transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            <span className="min-w-0 truncate">
              {hasOwnData
                ? 'Täglicher Tracker (.xlsx) teilen'
                : 'Beispieldatei Täglicher Tracker (.xlsx)'}
            </span>
            <Download size={18} strokeWidth={2.3} className="shrink-0" />
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleExportFile('daily_csv', !hasOwnData)}
              className="flex min-h-[var(--spacing-touch)] items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-2.5 text-xs font-semibold text-ink hover:border-[var(--color-accent-border)] disabled:opacity-60"
            >
              <FileText size={14} className="shrink-0 text-accent-secondary" />
              <span className="truncate">Tracker (.csv)</span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleExportFile('training_xlsx', !hasOwnData)}
              className="flex min-h-[var(--spacing-touch)] items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-2.5 text-xs font-semibold text-ink hover:border-[var(--color-accent-border)] disabled:opacity-60"
            >
              <FileSpreadsheet size={14} className="shrink-0 text-accent" />
              <span className="truncate">Training (.xlsx)</span>
            </button>
          </div>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleExportFile('training_csv', !hasOwnData)}
            className="flex min-h-[var(--spacing-touch)] w-full items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-3 text-xs font-semibold text-ink-secondary hover:border-[var(--color-accent-border)] hover:text-ink disabled:opacity-60"
          >
            <FileText size={14} className="shrink-0 text-accent-secondary" />
            <span>Training – eine Zeile pro Satz (.csv)</span>
          </button>
        </div>

        {/* Datumsformat-Umschalter */}
        {settings && (
          <div className="mt-3 border-t border-[var(--color-divider)] pt-3">
            <p className="text-xs font-semibold text-ink">
              Datumsformat im Export
            </p>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'sheet', label: 'Fr. 15/5/26', sub: 'Sheet-Format' },
                  { id: 'de', label: '15.05.2026', sub: 'TT.MM.JJJJ' },
                ] as const
              ).map((opt) => {
                const active = settings.dateFormat === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => void handleChangeDateFormat(opt.id)}
                    className={`min-h-[var(--spacing-touch)] rounded-[var(--radius-control)] border px-3 py-1.5 text-left transition-colors ${
                      active
                        ? 'border-[var(--color-accent-border)] bg-accent-soft text-ink'
                        : 'border-hairline bg-surface-elevated text-ink-secondary hover:text-ink'
                    }`}
                  >
                    <span className="block font-mono text-xs font-bold tabular-nums">
                      {opt.label}
                    </span>
                    <span className="block text-[11px] text-ink-muted">
                      {opt.sub}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {feedback && (
          <p
            role="status"
            className="mt-2.5 rounded-[var(--radius-sm)] border border-[var(--color-accent-border)] bg-accent-soft px-3 py-2 text-xs font-medium text-ink"
          >
            {feedback}
          </p>
        )}
      </AppCard>

      {/* ===== LIVE BEISPIELDATEI-VORSCHAU (Reiter Wochen, Täglich & Training) ===== */}
      {samplePreview && (
        <AppCard>
          <button
            type="button"
            onClick={() => setPreviewOpen((p) => !p)}
            className="flex min-h-[var(--spacing-touch)] w-full items-center justify-between gap-2 text-left"
          >
            <div>
              <span className="block font-display text-base font-bold text-ink">
                Beispieldatei-Vorschau (SPEC 3.10)
              </span>
              <span className="block text-[11px] text-ink-muted">
                Zeigt exakt deine {stats?.visibleColumnsCount ?? 25} sichtbaren
                Spalten &amp; Reihenfolge
              </span>
            </div>
            {previewOpen ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-accent" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-ink-muted" />
            )}
          </button>

          {previewOpen && (
            <div className="mt-2.5 space-y-2.5 border-t border-[var(--color-divider)] pt-2.5">
              <div className="grid grid-cols-3 gap-1.5" role="tablist">
                {(
                  [
                    { id: 'weeks', label: 'Reiter: Wochen' },
                    { id: 'daily', label: 'Reiter: Täglich' },
                    { id: 'training', label: 'Training (Sätze)' },
                  ] as const
                ).map((t) => {
                  const active = previewTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setPreviewTab(t.id)}
                      className={`min-h-[40px] rounded-[var(--radius-sm)] border px-2 text-[11px] font-semibold transition-colors ${
                        active
                          ? 'border-[var(--color-accent-border)] bg-accent-soft text-accent'
                          : 'border-hairline bg-surface-elevated text-ink-secondary hover:text-ink'
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>

              <div className="overflow-x-auto rounded-[var(--radius-control)] border border-hairline bg-oled p-2.5">
                <pre className="font-mono text-[10px] leading-relaxed whitespace-pre text-ink-secondary tabular-nums">
                  {previewTab === 'weeks'
                    ? samplePreview.daily.weeklyCsv.replace(/^\uFEFF/, '')
                    : previewTab === 'daily'
                      ? samplePreview.daily.dailyCsv.replace(/^\uFEFF/, '')
                      : samplePreview.training.csv.replace(/^\uFEFF/, '')}
                </pre>
              </div>
            </div>
          )}
        </AppCard>
      )}

      {/* ===== DRAG & DROP: 25 EXPORT-SPALTEN UMSORTIEREN & AUSBLENDEN ===== */}
      {settings && (
        <AppCard>
          <button
            type="button"
            onClick={() => setColumnsOpen((p) => !p)}
            className="flex min-h-[var(--spacing-touch)] w-full items-center justify-between gap-2 text-left"
          >
            <div>
              <span className="block font-display text-base font-bold text-ink">
                Export-Spalten (Drag &amp; Drop)
              </span>
              <span className="block font-mono text-[11px] text-ink-muted tabular-nums">
                {stats?.visibleColumnsCount ?? 25} / {settings.columns.length}{' '}
                Spalten sichtbar · Ziehen oder ▲/▼
              </span>
            </div>
            {columnsOpen ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-accent" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-ink-muted" />
            )}
          </button>

          {columnsOpen && (
            <div className="mt-2.5 space-y-2.5 border-t border-[var(--color-divider)] pt-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-ink-muted">
                  Reihenfolge gilt für .xlsx und .csv
                </span>
                <button
                  type="button"
                  onClick={() => void handleResetColumns()}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-[var(--radius-sm)] border border-hairline bg-surface-elevated px-2.5 text-[11px] font-semibold text-accent-secondary hover:text-ink"
                >
                  <RotateCcw size={12} aria-hidden="true" />
                  <span>Standard</span>
                </button>
              </div>

              <ul className="space-y-1.5">
                {settings.columns.map((pref, idx) => {
                  const def = getColumnDefinition(pref.key, settings.glucoseUnit);
                  const isDragging = dragIndex === idx;
                  const isDropTarget =
                    dropTargetIndex === idx &&
                    dragIndex !== null &&
                    dragIndex !== idx;

                  return (
                    <li
                      key={pref.key}
                      draggable
                      onDragStart={() => setDragIndex(idx)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDropTargetIndex(idx);
                      }}
                      onDragLeave={() => {
                        if (dropTargetIndex === idx) setDropTargetIndex(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (dragIndex !== null) {
                          void handleMoveColumn(dragIndex, idx);
                        }
                        setDragIndex(null);
                        setDropTargetIndex(null);
                      }}
                      onDragEnd={() => {
                        setDragIndex(null);
                        setDropTargetIndex(null);
                      }}
                      className={`flex min-h-[var(--spacing-touch)] items-center gap-2 rounded-[var(--radius-control)] border px-2 py-1.5 transition-colors ${
                        isDropTarget
                          ? 'border-[var(--color-accent-border)] bg-accent-soft'
                          : isDragging
                            ? 'border-hairline bg-surface opacity-50'
                            : pref.visible
                              ? 'border-hairline bg-surface-elevated'
                              : 'border-hairline bg-oled opacity-65'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-8 w-6 shrink-0 cursor-grab items-center justify-center text-ink-muted active:cursor-grabbing"
                      >
                        <GripVertical size={15} />
                      </span>

                      <span className="w-5 shrink-0 font-mono text-[11px] text-ink-muted tabular-nums">
                        {idx + 1}.
                      </span>

                      <div className="min-w-0 flex-1">
                        <span
                          className={`block truncate text-xs font-semibold ${
                            pref.visible
                              ? 'text-ink'
                              : 'text-ink-muted line-through'
                          }`}
                        >
                          {def.header}
                        </span>
                        <span className="block text-[10px] text-ink-muted">
                          {def.group}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => void handleMoveColumn(idx, idx - 1)}
                          aria-label={`${def.header} nach oben`}
                          className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-sm)] border border-hairline bg-surface text-ink-secondary hover:text-ink disabled:opacity-30"
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          type="button"
                          disabled={idx === settings.columns.length - 1}
                          onClick={() => void handleMoveColumn(idx, idx + 1)}
                          aria-label={`${def.header} nach unten`}
                          className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-sm)] border border-hairline bg-surface text-ink-secondary hover:text-ink disabled:opacity-30"
                        >
                          <ArrowDown size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleColumn(idx)}
                          aria-label={
                            pref.visible
                              ? `${def.header} ausblenden`
                              : `${def.header} einblenden`
                          }
                          aria-pressed={pref.visible}
                          className={`flex h-9 w-9 items-center justify-center rounded-[var(--radius-sm)] border transition-colors ${
                            pref.visible
                              ? 'border-[var(--color-accent-border)] bg-accent-soft text-accent'
                              : 'border-hairline bg-surface text-ink-muted'
                          }`}
                        >
                          {pref.visible ? <Eye size={14} /> : <EyeOff size={14} />}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </AppCard>
      )}
    </div>
  );
}
