import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  FileArchive,
  FileSpreadsheet,
  History,
  Lock,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { AppCard } from '../components/AppCard';
import {
  DraggableCardBoard,
  type DraggableBoardItem,
} from '../components/DraggableCardBoard';
import { SourceIcon } from '../components/SourceIcon';
import {
  formatDurationMinutesHhMm,
  formatIsoDateDe,
} from '../format/deFormat';
import {
  inspectXiaomiZip,
  isAnyXiaomiSupportedCsvName,
  isXiaomiAggregatedFitnessCsvName,
  isXiaomiFitnessCsvName,
  mergeXiaomiDatasets,
  parseXiaomiCsvStream,
  parseXiaomiCsvText,
  parseXiaomiZipBlob,
  type XiaomiParsedDataset,
} from '../../data/import/xiaomiCsvParser';
import {
  buildXiaomiImportPreview,
  commitXiaomiImport,
  listImportBatches,
  type ImportBatchRecord,
  type XiaomiImportPreview,
} from '../../data/import/xiaomiImportRepository';
import { HealthConnectSection } from './import/HealthConnectSection';
import { GarminExportSection } from './import/GarminExportSection';

interface ImportSyncScreenProps {
  onDataChanged: () => void;
  onOpenSettings: () => void;
}

const SAMPLE_CSV_URL = `${import.meta.env.BASE_URL}assets/aistudio/BEISPIEL_hlth_center_fitness_data_3624cef3.csv`;
const SAMPLE_CSV_DISPLAY_NAME = 'BEISPIEL_hlth_center_fitness_data.csv';

const FIELD_LABELS: Record<string, string> = {
  sleep_duration_minutes: 'Schlafdauer',
  bedtime: 'Schlafenszeit',
  waketime: 'Weckzeit',
  hrv_ms: 'HRV',
  resting_hr_bpm: 'Ruhepuls',
  steps: 'Schritte',
};

/**
 * Schritt 7 (SPEC 3.8): Xiaomi-CSV-Import (HRV, Ruhepuls, Schlaf) mit AES-ZIP-Unterstützung,
 * zeilenweisem Streaming, Vorschau vor dem Speichern, Duplikatschutz und Import-Protokoll.
 */
export function ImportSyncScreen({
  onDataChanged,
  onOpenSettings,
}: ImportSyncScreenProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [preview, setPreview] = useState<XiaomiImportPreview | null>(null);
  const [batches, setBatches] = useState<ImportBatchRecord[]>([]);
  const [parsing, setParsing] = useState<boolean>(false);
  const [progressRows, setProgressRows] = useState<number>(0);
  const [committing, setCommitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Passwortabfrage für AES-verschlüsselte Xiaomi-ZIPs
  const [pendingZipFile, setPendingZipFile] = useState<File | null>(null);
  const [pendingZipEntryName, setPendingZipEntryName] = useState<string | null>(
    null
  );
  const [zipPassword, setZipPassword] = useState<string>('');
  const [showZipPassword, setShowZipPassword] = useState<boolean>(false);
  const [showAllPreviewRows, setShowAllPreviewRows] = useState<boolean>(false);

  const loadBatches = useCallback(async () => {
    const list = await listImportBatches(15);
    setBatches(list);
  }, []);

  const loadDatasetIntoPreview = useCallback(
    async (dataset: XiaomiParsedDataset) => {
      const built = await buildXiaomiImportPreview(dataset);
      setPreview(built);
      setShowAllPreviewRows(false);
    },
    []
  );

  const loadAttachedSampleCsv = useCallback(async () => {
    setParsing(true);
    setError(null);
    setStatusMessage(null);
    setPendingZipFile(null);
    setPendingZipEntryName(null);
    try {
      const response = await fetch(SAMPLE_CSV_URL);
      if (!response.ok) {
        throw new Error('Beispieldatei konnte nicht geladen werden.');
      }
      const csvText = await response.text();
      const parsed = parseXiaomiCsvText(csvText, SAMPLE_CSV_DISPLAY_NAME);
      await loadDatasetIntoPreview(parsed);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Fehler beim Laden der Beispieldatei.'
      );
    } finally {
      setParsing(false);
    }
  }, [loadDatasetIntoPreview]);

  useEffect(() => {
    void loadBatches();
  }, [loadBatches]);

  const handleFilesChange = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setError(null);
    setStatusMessage(null);
    setPendingZipFile(null);
    setPendingZipEntryName(null);
    setZipPassword('');
    setProgressRows(0);

    const zipFile = files.find((f) => f.name.toLowerCase().endsWith('.zip'));
    if (zipFile) {
      setParsing(true);
      try {
        const info = await inspectXiaomiZip(zipFile);
        if (info.encrypted) {
          setPendingZipFile(zipFile);
          setPendingZipEntryName(
            info.aggregatedEntryName
              ? `${info.matchedEntryName} + Tagessummen`
              : info.matchedEntryName
          );
          setPreview(null);
        } else {
          const parsed = await parseXiaomiZipBlob(zipFile);
          await loadDatasetIntoPreview(parsed);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'ZIP-Datei konnte nicht gelesen werden.'
        );
      } finally {
        setParsing(false);
      }
      return;
    }

    const csvFiles = files.filter((f) => f.name.toLowerCase().endsWith('.csv'));
    if (csvFiles.length === 0) {
      setError(
        'Bitte die Xiaomi-.zip-Datei oder die entpackten .csv-Dateien wählen.'
      );
      return;
    }

    const rawFile = csvFiles.find((f) => isXiaomiFitnessCsvName(f.name)) ?? null;
    const aggFile =
      csvFiles.find((f) => isXiaomiAggregatedFitnessCsvName(f.name)) ?? null;

    if (!rawFile && !aggFile) {
      const anySupported = csvFiles.some((f) =>
        isAnyXiaomiSupportedCsvName(f.name)
      );
      if (!anySupported) {
        setError(
          'Bitte die „…_hlth_center_fitness_data.csv“ und/oder „…_hlth_center_aggregated_fitness_data.csv“ (oder direkt die .zip-Datei) wählen.'
        );
        return;
      }
    }

    setParsing(true);
    try {
      const parseSingleCsv = async (f: File): Promise<XiaomiParsedDataset> =>
        typeof f.stream === 'function'
          ? await parseXiaomiCsvStream(f.stream(), f.name, (rows) =>
              setProgressRows(rows)
            )
          : parseXiaomiCsvText(await f.text(), f.name);

      const rawDataset = rawFile ? await parseSingleCsv(rawFile) : null;
      const aggDataset = aggFile ? await parseSingleCsv(aggFile) : null;

      const merged = mergeXiaomiDatasets(
        rawDataset,
        aggDataset,
        rawFile && aggFile
          ? `${rawFile.name} + Tagessummen`
          : (rawFile ?? aggFile)!.name
      );
      await loadDatasetIntoPreview(merged);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'CSV-Datei konnte nicht verarbeitet werden.'
      );
    } finally {
      setParsing(false);
    }
  };

  const handleDecryptZip = async () => {
    if (!pendingZipFile) return;
    setParsing(true);
    setError(null);
    try {
      const parsed = await parseXiaomiZipBlob(pendingZipFile, zipPassword);
      setPendingZipFile(null);
      setPendingZipEntryName(null);
      setZipPassword('');
      await loadDatasetIntoPreview(parsed);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'ZIP konnte mit diesem Passwort nicht entschlüsselt werden.'
      );
    } finally {
      setParsing(false);
    }
  };

  const handleCommitImport = async () => {
    if (!preview) return;
    setCommitting(true);
    setError(null);
    try {
      const result = await commitXiaomiImport(preview.dataset);
      await loadBatches();
      const refreshedPreview = await buildXiaomiImportPreview(preview.dataset);
      setPreview(refreshedPreview);
      onDataChanged();
      setStatusMessage(
        `Import #${result.batchId} gespeichert: ${result.daysNew} neu, ${result.daysUpdated} aktualisiert, ${result.daysSkipped} übersprungen (${result.hrvSamplesInserted} HRV-Werte).`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Import konnte nicht gespeichert werden.'
      );
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="flex min-h-full flex-col gap-3.5 bg-transparent px-[var(--spacing-screen-x)] pt-4 pb-6">
      <header className="flex items-end justify-between gap-2">
        <div>
          <p className="text-xs font-medium text-ink-muted">
            Health Connect, Garmin &amp; Xiaomi-Export
          </p>
          <h1 className="mt-0.5 font-display text-[28px] font-semibold leading-tight tracking-tight text-white">
            Import &amp; Sync
          </h1>
        </div>
        <SourceIcon source="health_connect" showLabel />
      </header>

      <DraggableCardBoard
        storageKey="train_thrive_import_sync"
        gapClass="gap-3.5"
        defaultLandscapeColumns={{
          left: ['health_connect', 'import_history'],
          right: ['garmin_export', 'xiaomi_export'],
        }}
        items={
          [
            {
              id: 'health_connect',
              label: 'Health Connect',
              render: (dragHandle) => (
                <HealthConnectSection
                  dragHandle={dragHandle}
                  onSynced={() => {
                    void loadBatches();
                    onDataChanged();
                  }}
                  onOpenSettings={onOpenSettings}
                />
              ),
            },
            {
              id: 'garmin_export',
              label: 'Garmin-Export',
              render: (dragHandle) => (
                <GarminExportSection
                  dragHandle={dragHandle}
                  onImported={() => {
                    void loadBatches();
                    onDataChanged();
                  }}
                />
              ),
            },
            {
              id: 'xiaomi_export',
              label: 'Xiaomi-Export',
              render: (dragHandle) => (
                <div className="flex flex-col gap-3">
                  {/* ===== DATEIAUSWAHL: XIAOMI .ZIP (AES) ODER ENTPACKTE .CSV ===== */}
                  <AppCard className="p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-1.5">
                        {dragHandle}
                        <div className="min-w-0">
                          <h2 className="font-display text-base font-bold text-ink">
                            Xiaomi-Export (HRV, Ruhepuls, Schlaf &amp; Schritte)
                          </h2>
                          <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                            Am besten direkt die <strong className="text-ink">.zip</strong>{' '}
                            aus dem Mi-Fitness-Export wählen (liest automatisch Detail-Daten
                            für HRV/Schlaf &amp; offizielle Tagessummen für 100 % exakte
                            Schritte) – oder beide entpackten CSVs gemeinsam auswählen.
                            Manuelle Werte bleiben geschützt.
                          </p>
                        </div>
                      </div>
                    </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".csv,.zip,text/csv,application/zip"
          className="hidden"
          onChange={(e) => {
            void handleFilesChange(e.target.files);
            e.target.value = '';
          }}
        />

        <div className="mt-3 grid grid-cols-1 gap-2">
          <button
            type="button"
            disabled={parsing}
            onClick={() => fileInputRef.current?.click()}
            className="flex min-h-[var(--spacing-touch-lg)] w-full items-center justify-center gap-2 rounded-[var(--radius-control)] border border-[var(--color-accent-border)] bg-accent-soft px-4 text-sm font-bold text-accent transition-colors hover:bg-accent hover:text-ink-on-accent disabled:opacity-60"
          >
            <Upload size={17} aria-hidden="true" />
            <span>
              {parsing
                ? progressRows > 0
                  ? `Streame Zeilen (${progressRows.toLocaleString('de-DE')}) …`
                  : 'Lese Datei …'
                : 'Xiaomi-.zip oder .csv auswählen'}
            </span>
          </button>

          <button
            type="button"
            disabled={parsing}
            onClick={() => void loadAttachedSampleCsv()}
            className="flex min-h-[var(--spacing-touch)] w-full items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-3 text-xs font-semibold text-ink-secondary hover:border-[var(--color-accent-border)] hover:text-ink disabled:opacity-60"
          >
            <FileSpreadsheet size={14} className="text-source-xiaomi" />
            <span>Demo-Beispieldatei testen</span>
          </button>
        </div>

        {/* Passwortabfrage für AES-geschützte Xiaomi-ZIPs */}
        {pendingZipFile && (
          <div className="mt-3 rounded-[var(--radius-control)] border border-source-xiaomi bg-surface-elevated p-3">
            <div className="flex items-center gap-2 text-xs font-bold text-source-xiaomi">
              <Lock size={14} aria-hidden="true" />
              <span>Passwortgeschütztes Xiaomi-ZIP (AES)</span>
            </div>
            <p className="mt-1 font-mono text-[11px] text-ink-secondary">
              Gefunden: {pendingZipEntryName}
            </p>
            <div className="mt-2 flex items-center gap-1.5">
              <input
                type={showZipPassword ? 'text' : 'password'}
                value={zipPassword}
                onChange={(e) => setZipPassword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleDecryptZip();
                }}
                placeholder="AES-Passwort aus Xiaomi-Download"
                aria-label="ZIP-Passwort"
                className="min-h-[var(--spacing-touch)] min-w-0 flex-1 rounded-[var(--radius-sm)] border border-hairline bg-surface px-3 text-sm text-ink placeholder:text-ink-muted focus:border-[var(--color-accent-border)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowZipPassword((s) => !s)}
                aria-label={
                  showZipPassword ? 'Passwort verbergen' : 'Passwort anzeigen'
                }
                className="flex min-h-[var(--spacing-touch)] min-w-[var(--spacing-touch)] items-center justify-center rounded-[var(--radius-sm)] border border-hairline bg-surface text-ink-secondary hover:text-ink"
              >
                {showZipPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <button
              type="button"
              disabled={!zipPassword || parsing}
              onClick={() => void handleDecryptZip()}
              className="mt-2 flex min-h-[var(--spacing-touch)] w-full items-center justify-center gap-1.5 rounded-[var(--radius-control)] bg-accent text-xs font-bold text-ink-on-accent disabled:opacity-50"
            >
              <FileArchive size={15} />
              <span>Entschlüsseln &amp; Vorschau laden</span>
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-[var(--radius-sm)] border border-score-1 bg-surface-elevated p-2.5 text-xs font-medium text-score-1"
          >
            <AlertTriangle size={15} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {statusMessage && (
          <div
            role="status"
            className="mt-3 flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--color-accent-border)] bg-accent-soft p-2.5 text-xs font-medium text-ink"
          >
            <CheckCircle2
              size={15}
              className="mt-0.5 shrink-0 text-accent"
            />
            <span>{statusMessage}</span>
          </div>
        )}
      </AppCard>

      {/* ===== IMPORT-VORSCHAU VOR DEM SPEICHERN (SPEC 3.8 #3) ===== */}
      {preview && (
        <AppCard className="p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-wide text-source-xiaomi uppercase">
                Vorschau · noch nicht gespeichert
              </p>
              <h2 className="mt-0.5 truncate font-display text-base font-bold text-ink">
                {preview.dataset.fileName}
              </h2>
            </div>
            <span className="shrink-0 font-mono text-[11px] text-ink-muted tabular-nums">
              {preview.dataset.rowsTotal} Zeilen
            </span>
          </div>

          {/* Zusammenfassung exakt nach SPEC 3.8 */}
          <div className="mt-2.5 rounded-[var(--radius-control)] border border-[var(--color-accent-border)] bg-surface-elevated p-2.5">
            <p className="text-xs font-bold text-headline">
              {preview.summaryLine}
            </p>
            <p className="mt-1 font-mono text-[11px] text-ink-secondary tabular-nums">
              Schritte: {preview.dataset.stepsDaysFound} Tage · Ruhepuls:{' '}
              {preview.dataset.restingHrDaysFound} Tage · Nickerchen:{' '}
              {preview.dataset.napsSkipped}
            </p>
            {preview.dataset.usedAggregatedSteps ? (
              <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-accent">
                <CheckCircle2 size={13} className="shrink-0" />
                <span>
                  Exakte Mi-Fitness-Tagessummen für Schritte geladen (Band +
                  Handy zusammengeführt)
                </span>
              </p>
            ) : (
              preview.dataset.stepsDaysFound > 0 && (
                <p className="mt-1 text-[11px] text-ink-muted">
                  Tipp: Für 100 % exakte Schritte am besten die .zip oder
                  zusätzlich die …aggregated_fitness_data.csv mit auswählen.
                </p>
              )
            )}
            {(preview.protectedManualFieldCount > 0 ||
              preview.protectedHcFieldCount > 0) && (
              <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-accent-secondary">
                <ShieldCheck size={13} className="shrink-0" />
                <span>
                  Geschützt: {preview.protectedManualFieldCount} manuelle Felder
                  {preview.protectedHcFieldCount > 0
                    ? ` · ${preview.protectedHcFieldCount} Health-Connect-Felder`
                    : ''}
                </span>
              </p>
            )}
          </div>

          {/* Tagesweise Vorschau-Tabelle (neueste Tage zuerst) */}
          <div className="mt-2.5 overflow-x-auto rounded-[var(--radius-control)] border border-hairline">
            <table className="w-full border-collapse text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-hairline bg-surface-elevated text-[11px] text-ink-muted">
                  <th className="py-2 pr-2 pl-2.5 font-semibold">Datum</th>
                  <th className="px-2 py-2 font-semibold">Schlaf</th>
                  <th className="px-2 py-2 text-right font-semibold">Schr.</th>
                  <th className="px-2 py-2 text-right font-semibold">HRV</th>
                  <th className="px-2 py-2 text-right font-semibold">RHR</th>
                  <th className="py-2 pr-2.5 pl-2 text-right font-semibold">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-divider)] bg-oled">
                {(showAllPreviewRows
                  ? [...preview.rows].reverse()
                  : [...preview.rows].reverse().slice(0, 30)
                ).map((row) => {
                  const statusColor =
                    row.action === 'new'
                      ? 'text-accent'
                      : row.action === 'updated'
                        ? 'text-accent-secondary'
                        : 'text-ink-muted';
                  const statusLabel =
                    row.action === 'new'
                      ? 'Neu'
                      : row.action === 'updated'
                        ? 'Aktual.'
                        : 'Überspr.';

                  return (
                    <tr key={row.logDate}>
                      <td className="py-2 pr-2 pl-2.5 font-mono font-semibold whitespace-nowrap text-ink">
                        {formatIsoDateDe(row.logDate)}
                      </td>
                      <td className="px-2 py-2 font-mono whitespace-nowrap text-ink">
                        {row.sleepDurationMinutes !== null ? (
                          <div>
                            <span className="font-bold">
                              {formatDurationMinutesHhMm(
                                row.sleepDurationMinutes
                              )}
                            </span>
                            {row.bedtime && row.waketime && (
                              <span className="block text-[10px] text-ink-muted">
                                {row.bedtime}–{row.waketime}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-ink-muted">–</span>
                        )}
                      </td>
                      <td className="px-2 py-2 text-right font-mono whitespace-nowrap text-ink">
                        {row.steps !== null
                          ? row.steps.toLocaleString('de-DE')
                          : '–'}
                      </td>
                      <td className="px-2 py-2 text-right font-mono whitespace-nowrap">
                        {row.hrvMs !== null ? (
                          <div>
                            <span className="font-bold text-source-xiaomi">
                              {Math.round(row.hrvMs)} ms
                            </span>
                            {row.hrvDetail && (
                              <span className="block text-[10px] text-ink-muted">
                                {row.hrvDetail}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-ink-muted">–</span>
                        )}
                      </td>
                      <td className="px-2 py-2 text-right font-mono whitespace-nowrap text-ink">
                        {row.restingHrBpm !== null
                          ? `${row.restingHrBpm}`
                          : '–'}
                      </td>
                      <td className="py-2 pr-2.5 pl-2 text-right whitespace-nowrap">
                        <span className={`font-semibold ${statusColor}`}>
                          {statusLabel}
                        </span>
                        {row.protectedManualFields.length > 0 && (
                          <span className="block text-[10px] text-source-manual">
                            Manuell geschützt:{' '}
                            {row.protectedManualFields
                              .map((f) => FIELD_LABELS[f] ?? f)
                              .join(', ')}
                          </span>
                        )}
                        {row.protectedHcFields.length > 0 && (
                          <span className="block text-[10px] text-source-hc">
                            HC Vorrang:{' '}
                            {row.protectedHcFields
                              .map((f) => FIELD_LABELS[f] ?? f)
                              .join(', ')}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {preview.rows.length > 30 && (
            <button
              type="button"
              onClick={() => setShowAllPreviewRows((prev) => !prev)}
              className="mt-2 min-h-[38px] w-full rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-3 text-xs font-semibold text-ink-secondary hover:text-ink"
            >
              {showAllPreviewRows
                ? 'Weniger anzeigen (neueste 30 Tage)'
                : `Alle ${preview.rows.length} Tage in der Vorschau anzeigen`}
            </button>
          )}

          {preview.dataset.issues.length > 0 && (
            <div className="mt-2.5 rounded-[var(--radius-sm)] border border-hairline bg-surface-elevated p-2.5 text-[11px] text-ink-secondary">
              <p className="font-semibold text-source-xiaomi">
                Hinweise ({preview.dataset.issues.length})
              </p>
              <ul className="mt-1 space-y-0.5">
                {preview.dataset.issues.slice(0, 6).map((iss, idx) => (
                  <li key={`${iss.lineNumber}-${idx}`}>
                    Zeile {iss.lineNumber}
                    {iss.logDate ? ` (${formatIsoDateDe(iss.logDate)})` : ''}:{' '}
                    {iss.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Übernehmen-CTA im unteren Bereich */}
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="min-h-[var(--spacing-touch-lg)] rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-3.5 text-xs font-semibold text-ink-secondary hover:text-ink"
            >
              Schließen
            </button>
            <button
              type="button"
              disabled={committing || preview.rows.length === 0}
              onClick={() => void handleCommitImport()}
              className="flex min-h-[var(--spacing-touch-lg)] flex-1 items-center justify-center rounded-[var(--radius-control)] bg-accent px-4 text-sm font-bold text-ink-on-accent shadow-[var(--shadow-accent-cta)] transition-transform active:scale-[0.98] disabled:opacity-50"
            >
              {committing
                ? 'Speichere Import …'
                : preview.daysNew + preview.daysUpdated > 0
                  ? `Import übernehmen (${
                      preview.daysNew + preview.daysUpdated
                    } Tage)`
                  : 'Erneut prüfen (0 neue Änderungen)'}
            </button>
          </div>
        </AppCard>
      )}
                </div>
              ),
            },
            {
              id: 'import_history',
              label: 'Import-Protokoll',
              render: (dragHandle) => (
      <AppCard className="p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            {dragHandle}
            <History
              size={15}
              className="shrink-0 text-accent-secondary"
              aria-hidden="true"
            />
            <h2 className="truncate font-display text-base font-bold text-ink">
              Import-Protokoll
            </h2>
          </div>
          <span className="shrink-0 font-mono text-[11px] text-ink-muted tabular-nums">
            {batches.length} Läufe
          </span>
        </div>

        {batches.length === 0 ? (
          <p className="mt-2 text-xs text-ink-muted">
            Noch kein Import gespeichert. Nach Bestätigung der Vorschau erscheint
            jeder Lauf hier im Protokoll.
          </p>
        ) : (
          <ul className="mt-2.5 divide-y divide-[var(--color-divider)] rounded-[var(--radius-control)] border border-hairline bg-surface-elevated">
            {batches.map((batch) => (
              <li key={batch.id} className="p-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-semibold text-ink">
                    {batch.fileName ?? 'Import'}
                  </span>
                  <SourceIcon source={batch.source} showLabel />
                </div>
                {batch.summaryNote && (
                  <p className="mt-0.5 text-[11px] text-ink-secondary">
                    {batch.summaryNote}
                  </p>
                )}
                <p className="mt-1 font-mono text-[10px] text-ink-muted tabular-nums">
                  #{batch.id} · Zeitraum:{' '}
                  {batch.dateFrom ? formatIsoDateDe(batch.dateFrom) : '–'} –{' '}
                  {batch.dateTo ? formatIsoDateDe(batch.dateTo) : '–'} ·{' '}
                  {batch.rowsTotal} Zeilen ({batch.rowsUsed} genutzt,{' '}
                  {batch.rowsRejected} verworfen)
                </p>
              </li>
            ))}
          </ul>
        )}
      </AppCard>
              ),
            },
          ] satisfies DraggableBoardItem[]
        }
      />
    </div>
  );
}
