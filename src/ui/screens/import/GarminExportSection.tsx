import { useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { AppCard } from '../../components/AppCard';
import { SourceIcon } from '../../components/SourceIcon';
import {
  formatDurationMinutesHhMm,
  formatIsoDateDe,
  formatWeightDe,
} from '../../format/deFormat';
import {
  mergeGarminDatasets,
  parseGarminCsvText,
  parseGarminJsonText,
  parseGarminZipBlob,
  type GarminParsedDataset,
} from '../../../data/import/garminExportParser';
import {
  buildGarminImportPreview,
  commitGarminImport,
  type GarminImportPreview,
} from '../../../data/import/garminImportRepository';

interface GarminExportSectionProps {
  onImported: () => void;
  dragHandle?: ReactNode;
}

const GARMIN_FIELD_LABELS: Record<string, string> = {
  steps: 'Schritte',
  sleep_duration_minutes: 'Schlafdauer',
  bedtime: 'Schlafenszeit',
  waketime: 'Weckzeit',
  resting_hr_bpm: 'Ruhepuls',
  hrv_ms: 'HRV',
  bodyweight_kg: 'Gewicht',
  weigh_in_time: 'Wiegezeit',
};

export function GarminExportSection({
  onImported,
  dragHandle,
}: GarminExportSectionProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [preview, setPreview] = useState<GarminImportPreview | null>(null);
  const [parsing, setParsing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [showAllRows, setShowAllRows] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);

    setParsing(true);
    setError(null);
    setStatusMessage(null);
    setShowAllRows(false);

    try {
      const datasets: GarminParsedDataset[] = [];

      for (const file of files) {
        const lower = file.name.toLowerCase();
        if (lower.endsWith('.zip')) {
          const ds = await parseGarminZipBlob(file, file.name);
          datasets.push(ds);
        } else if (lower.endsWith('.json')) {
          const text = await file.text();
          const ds = parseGarminJsonText(text, file.name);
          if (ds.days.length > 0) datasets.push(ds);
        } else if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
          const text = await file.text();
          const ds = parseGarminCsvText(text, file.name);
          if (ds.days.length > 0) datasets.push(ds);
        }
      }

      if (datasets.length === 0) {
        setPreview(null);
        setError(
          'Keine gültigen Garmin-Tagesdaten gefunden. Bitte eine Garmin-.zip (Datenexport), UDSFile_*.json / *_sleepData.json oder eine CSV aus connect.garmin.com wählen.'
        );
        return;
      }

      const combined =
        datasets.length === 1
          ? datasets[0]
          : mergeGarminDatasets(
              datasets,
              files.length === 2
                ? `${files[0].name} + ${files[1].name}`
                : `Garmin-Export (${files.length} Dateien)`
            );

      const builtPreview = await buildGarminImportPreview(combined);
      setPreview(builtPreview);
    } catch (err) {
      setPreview(null);
      setError(
        err instanceof Error
          ? err.message
          : 'Garmin-Datei konnte nicht gelesen werden.'
      );
    } finally {
      setParsing(false);
    }
  };

  const handleCommit = async () => {
    if (!preview) return;
    setCommitting(true);
    setError(null);
    try {
      const result = await commitGarminImport(preview.dataset);
      const refreshed = await buildGarminImportPreview(preview.dataset);
      setPreview(refreshed);
      onImported();
      setStatusMessage(
        `Garmin-Import #${result.batchId} gespeichert: ${result.daysNew} neu, ${result.daysUpdated} aktualisiert, ${result.daysSkipped} übersprungen` +
          (result.replacedHcFieldCount > 0
            ? ` (${result.replacedHcFieldCount} Health-Connect-Felder korrigiert).`
            : '.')
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Garmin-Import konnte nicht gespeichert werden.'
      );
    } finally {
      setCommitting(false);
    }
  };

  return (
    <AppCard className="p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-1.5">
          {dragHandle}
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-ink">
              Garmin-Export (Schritte, Schlaf, Ruhepuls, HRV &amp; Gewicht)
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Liest 100 % offline die offiziellen{' '}
              <strong className="text-ink">.csv</strong>-Exporte aus{' '}
              <span className="font-mono text-ink">connect.garmin.com</span> (auch
              mehrere Dateien gleichzeitig) oder das komplette{' '}
              <strong className="text-ink">Garmin-Export-.zip</strong> (
              <span className="font-mono">UDSFile_*.json</span> /{' '}
              <span className="font-mono">sleepData.json</span>). Ungenaue
              Health-Connect-Werte werden dabei sauber korrigiert; manuelle
              Einträge bleiben geschützt.
            </p>
          </div>
        </div>
        <div className="shrink-0">
          <SourceIcon source="garmin_export" showLabel />
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".zip,.json,.csv,application/zip,application/json,text/csv"
        className="hidden"
        onChange={(e) => {
          void handleFilesSelected(e.target.files);
          e.target.value = '';
        }}
      />

      <div className="mt-3 flex flex-col gap-2">
        <button
          type="button"
          disabled={parsing}
          onClick={() => fileInputRef.current?.click()}
          className="flex min-h-[var(--spacing-touch-lg)] w-full items-center justify-center gap-2 rounded-[var(--radius-control)] border border-[#38BDF8]/40 bg-[#38BDF8]/12 px-4 text-sm font-bold text-[#38BDF8] transition-colors hover:bg-[#38BDF8] hover:text-black disabled:opacity-60"
        >
          <Upload size={17} aria-hidden="true" />
          <span>
            {parsing
              ? 'Lese Garmin-Daten …'
              : 'Garmin-.zip, .json oder .csv auswählen'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setShowGuide((prev) => !prev)}
          aria-expanded={showGuide}
          className="flex min-h-[38px] w-full items-center justify-between rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-3 text-xs font-semibold text-ink-secondary hover:text-ink"
        >
          <span>Wo bekomme ich die Garmin-Datei? (20 Sek.)</span>
          <ChevronDown
            size={15}
            className={`transition-transform duration-150 ${
              showGuide ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {showGuide && (
          <div className="space-y-2 rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2.5 text-[11px] leading-relaxed text-ink-secondary">
            <div>
              <p className="font-semibold text-ink">
                1. Schnell-Export (20 Sek., einzelne CSVs)
              </p>
              <p className="mt-0.5">
                Im Browser auf{' '}
                <span className="font-mono text-ink">connect.garmin.com</span>{' '}
                einloggen →{' '}
                <strong className="text-ink">
                  Gesundheitsstatistiken → Schritte
                </strong>{' '}
                (optional auch <em>Schlaf</em> &amp; <em>Ruheherzfrequenz</em>)
                → Zeitraum <em>4 Wochen</em> oder <em>1 Jahr</em> → rechts oben{' '}
                <strong className="text-ink">CSV exportieren</strong>. Du kannst
                alle CSVs hier gleichzeitig auswählen.
              </p>
            </div>
            <div className="border-t border-[var(--color-divider)] pt-2">
              <p className="font-semibold text-ink">
                2. Komplett-Export (alle historischen Jahre in einer ZIP)
              </p>
              <p className="mt-0.5">
                Auf{' '}
                <span className="font-mono text-ink">
                  garmin.com/de-DE/account/datamanagement/exportdata
                </span>{' '}
                den Datenexport anfordern und die heruntergeladene{' '}
                <strong className="text-ink">.zip</strong> direkt hier wählen
                (kein Entpacken nötig).
              </p>
            </div>
          </div>
        )}
      </div>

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
          className="mt-3 flex items-start gap-2 rounded-[var(--radius-sm)] border border-[#38BDF8]/40 bg-[#38BDF8]/10 p-2.5 text-xs font-medium text-ink"
        >
          <CheckCircle2
            size={15}
            className="mt-0.5 shrink-0 text-[#38BDF8]"
          />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* ===== GARMIN VORSCHAU VOR DEM SPEICHERN ===== */}
      {preview && (
        <div className="mt-3 border-t border-[var(--color-divider)] pt-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-wide text-[#38BDF8] uppercase">
                Garmin-Vorschau · noch nicht gespeichert
              </p>
              <h3 className="mt-0.5 truncate font-display text-sm font-bold text-ink">
                {preview.dataset.fileName}
              </h3>
            </div>
            <span className="shrink-0 font-mono text-[11px] text-ink-muted tabular-nums">
              {preview.dataset.dateFrom
                ? `${formatIsoDateDe(preview.dataset.dateFrom)} – ${formatIsoDateDe(
                    preview.dataset.dateTo ?? preview.dataset.dateFrom
                  )}`
                : `${preview.rows.length} Tage`}
            </span>
          </div>

          <div className="mt-2 rounded-[var(--radius-control)] border border-[#38BDF8]/35 bg-surface-elevated p-2.5">
            <p className="text-xs font-bold text-headline">
              {preview.summaryLine}
            </p>
            <p className="mt-1 font-mono text-[11px] text-ink-secondary tabular-nums">
              Ruhepuls: {preview.dataset.restingHrDaysFound} · HRV:{' '}
              {preview.dataset.hrvDaysFound} · Gewicht:{' '}
              {preview.dataset.weightDaysFound}
            </p>
            {preview.replacedHcFieldCount > 0 && (
              <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-[#38BDF8]">
                <CheckCircle2 size={13} className="shrink-0" />
                <span>
                  Korrigiert {preview.replacedHcFieldCount} vorhandene
                  Health-Connect-Felder mit exakten Garmin-Werten
                </span>
              </p>
            )}
            {(preview.protectedManualFieldCount > 0 ||
              preview.protectedXiaomiFieldCount > 0) && (
              <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-accent-secondary">
                <ShieldCheck size={13} className="shrink-0" />
                <span>
                  Geschützt: {preview.protectedManualFieldCount} manuelle Felder
                  {preview.protectedXiaomiFieldCount > 0
                    ? ` · ${preview.protectedXiaomiFieldCount} Xiaomi-CSV-Felder`
                    : ''}
                </span>
              </p>
            )}
          </div>

          <div className="mt-2.5 overflow-x-auto rounded-[var(--radius-control)] border border-hairline">
            <table className="w-full border-collapse text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-hairline bg-surface-elevated text-[11px] text-ink-muted">
                  <th className="py-2 pr-2 pl-2.5 font-semibold">Datum</th>
                  <th className="px-2 py-2 text-right font-semibold">Schr.</th>
                  <th className="px-2 py-2 font-semibold">Schlaf</th>
                  <th className="px-2 py-2 text-right font-semibold">RHR/HRV</th>
                  <th className="px-2 py-2 text-right font-semibold">Gew.</th>
                  <th className="py-2 pr-2.5 pl-2 text-right font-semibold">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-divider)] bg-oled">
                {(showAllRows
                  ? [...preview.rows].reverse()
                  : [...preview.rows].reverse().slice(0, 30)
                ).map((row) => {
                  const statusColor =
                    row.action === 'new'
                      ? 'text-accent'
                      : row.action === 'updated'
                        ? 'text-[#38BDF8]'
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
                      <td className="px-2 py-2 text-right font-mono font-semibold whitespace-nowrap text-ink">
                        {row.steps !== null
                          ? row.steps.toLocaleString('de-DE')
                          : '–'}
                      </td>
                      <td className="px-2 py-2 font-mono whitespace-nowrap text-ink">
                        {row.sleepDurationMinutes !== null ? (
                          <div>
                            <span className="font-semibold">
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
                        {row.restingHrBpm !== null || row.hrvMs !== null ? (
                          <span>
                            {row.restingHrBpm !== null
                              ? `${row.restingHrBpm}`
                              : '–'}
                            {row.hrvMs !== null
                              ? ` / ${Math.round(row.hrvMs)}`
                              : ''}
                          </span>
                        ) : (
                          <span className="text-ink-muted">–</span>
                        )}
                      </td>
                      <td className="px-2 py-2 text-right font-mono whitespace-nowrap text-ink">
                        {row.bodyweightKg !== null
                          ? `${formatWeightDe(row.bodyweightKg)}`
                          : '–'}
                      </td>
                      <td className="py-2 pr-2.5 pl-2 text-right whitespace-nowrap">
                        <span className={`font-semibold ${statusColor}`}>
                          {statusLabel}
                        </span>
                        {row.replacesHcFields.length > 0 && (
                          <span className="block text-[10px] text-[#38BDF8]">
                            Korrigiert HC:{' '}
                            {row.replacesHcFields
                              .map((f) => GARMIN_FIELD_LABELS[f] ?? f)
                              .join(', ')}
                          </span>
                        )}
                        {row.protectedManualFields.length > 0 && (
                          <span className="block text-[10px] text-source-manual">
                            Manuell geschützt:{' '}
                            {row.protectedManualFields
                              .map((f) => GARMIN_FIELD_LABELS[f] ?? f)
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
              onClick={() => setShowAllRows((prev) => !prev)}
              className="mt-2 min-h-[38px] w-full rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-3 text-xs font-semibold text-ink-secondary hover:text-ink"
            >
              {showAllRows
                ? 'Weniger anzeigen (neueste 30 Tage)'
                : `Alle ${preview.rows.length} Garmin-Tage anzeigen`}
            </button>
          )}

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
              onClick={() => void handleCommit()}
              className="flex min-h-[var(--spacing-touch-lg)] flex-1 items-center justify-center rounded-[var(--radius-control)] bg-accent px-4 text-sm font-bold text-ink-on-accent shadow-[var(--shadow-accent-cta)] transition-transform active:scale-[0.98] disabled:opacity-50"
            >
              {committing
                ? 'Speichere Garmin-Import …'
                : preview.daysNew + preview.daysUpdated > 0
                  ? `Garmin-Import übernehmen (${
                      preview.daysNew + preview.daysUpdated
                    } Tage)`
                  : 'Erneut prüfen (0 neue Änderungen)'}
            </button>
          </div>
        </div>
      )}
    </AppCard>
  );
}
