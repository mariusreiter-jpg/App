import { useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { AppCard } from '../../components/AppCard';
import { formatDecimalDe, formatIsoDateDe } from '../../format/deFormat';
import type { DatabaseDiagnostics } from '../../../data/db/sqliteDatabase';
import {
  exportDatabaseBackup,
  getLastBackupTimestampIso,
  restoreValidatedBackup,
  validateBackupFileBytes,
  type BackupValidationFailure,
  type BackupValidationSuccess,
} from '../../../data/backup/backupRepository';

interface BackupSettingsSectionProps {
  diagnostics: DatabaseDiagnostics | null;
  onAppRestart: () => void;
  dragHandle?: ReactNode;
}

/**
 * Schritt 9 (SPEC 3.11): Lokales SQLite-Backup (Export über Teilen-Menü +
 * Validiertes Einspielen mit Warnung, Bestätigung und App-Neustart).
 */
export function BackupSettingsSection({
  diagnostics,
  onAppRestart,
  dragHandle,
}: BackupSettingsSectionProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [exporting, setExporting] = useState(false);
  const [validating, setValidating] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [restarting, setRestarting] = useState(false);

  const [pendingBackup, setPendingBackup] =
    useState<BackupValidationSuccess | null>(null);
  const [validationError, setValidationError] =
    useState<BackupValidationFailure | null>(null);
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastBackupIso, setLastBackupIso] = useState<string | null>(() =>
    getLastBackupTimestampIso()
  );

  const formattedLastBackup = (() => {
    if (!lastBackupIso) return 'Noch kein Backup erstellt';
    const isoDate = lastBackupIso.slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
      return `Letztes Backup: ${formatIsoDateDe(isoDate)}`;
    }
    return 'Backup vorhanden';
  })();

  const handleExportBackup = async () => {
    setExporting(true);
    setActionError(null);
    setStatusMessage(null);
    try {
      const result = await exportDatabaseBackup();
      setLastBackupIso(getLastBackupTimestampIso());
      const kb = formatDecimalDe(result.byteLength / 1024, 1);
      setStatusMessage(
        result.delivery === 'share'
          ? `Backup geteilt: ${result.fileName} (${kb} KB).`
          : `Backup gespeichert: ${result.fileName} (${kb} KB) – kann direkt z. B. in Google Drive abgelegt werden.`
      );
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'Backup konnte nicht exportiert werden.'
      );
    } finally {
      setExporting(false);
    }
  };

  const handleSelectBackupFile = async (file: File | null) => {
    if (!file) return;
    setValidating(true);
    setPendingBackup(null);
    setValidationError(null);
    setConfirmOverwrite(false);
    setActionError(null);
    setStatusMessage(null);

    try {
      const arrayBuf = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);
      const result = await validateBackupFileBytes(bytes, file.name);
      if (result.valid) {
        setPendingBackup(result);
      } else {
        setValidationError(result);
      }
    } catch (err) {
      setValidationError({
        valid: false,
        fileName: file.name,
        reason: 'Datei konnte nicht gelesen werden.',
        details: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setValidating(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingBackup || !confirmOverwrite) return;
    setRestoring(true);
    setActionError(null);
    try {
      await restoreValidatedBackup(pendingBackup);
      setRestarting(true);
      setPendingBackup(null);
      setConfirmOverwrite(false);
      // App-Neustart nach vollständigem Schreiben in den lokalen Speicher
      window.setTimeout(() => {
        onAppRestart();
        try {
          window.location.reload();
        } catch {
          // Fallback bereits über onAppRestart() ausgelöst
        }
      }, 650);
    } catch (err) {
      setRestoring(false);
      setActionError(
        err instanceof Error
          ? err.message
          : 'Backup konnte nicht eingespielt werden.'
      );
    }
  };

  return (
    <>
      <AppCard>
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-1.5">
            {dragHandle}
            <HardDrive
              className="mt-0.5 h-4 w-4 shrink-0 text-accent"
              strokeWidth={1.9}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-ink">
                Backup (SQLite lokal)
              </h2>
              <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                {diagnostics
                  ? `${formatDecimalDe(
                      diagnostics.databaseBytes / 1024,
                      1
                    )} KB · ${diagnostics.totalRows} Einträge · ${formattedLastBackup}`
                  : formattedLastBackup}
              </p>
            </div>
          </div>
        </div>

        <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
          Sichere deine komplette lokale Datenbank als{' '}
          <span className="font-mono text-ink">.db</span>-Datei über das
          Teilen-Menü (z. B. in Google Drive) oder spiele ein bestehendes Backup
          nach Prüfung wieder ein.
        </p>

        <input
          ref={fileInputRef}
          type="file"
          accept=".db,.sqlite,.sqlite3,application/vnd.sqlite3,application/octet-stream"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0] ?? null;
            void handleSelectBackupFile(file);
            e.target.value = '';
          }}
        />

        <div className="mt-3 grid grid-cols-1 gap-2">
          <button
            type="button"
            disabled={exporting || restoring}
            onClick={() => void handleExportBackup()}
            className="flex min-h-[var(--spacing-touch-lg)] w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-accent px-4 text-sm font-bold text-ink-on-accent shadow-[var(--shadow-accent-cta)] transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            <Download size={17} aria-hidden="true" />
            <span>
              {exporting
                ? 'Erstelle Datenbank-Backup …'
                : 'Backup exportieren (.db teilen)'}
            </span>
          </button>

          <button
            type="button"
            disabled={validating || restoring}
            onClick={() => fileInputRef.current?.click()}
            className="flex min-h-[var(--spacing-touch-lg)] w-full items-center justify-center gap-2 rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-4 text-sm font-semibold text-ink transition-colors hover:border-[var(--color-accent-border)] disabled:opacity-60"
          >
            <Upload size={16} className="text-accent-secondary" aria-hidden="true" />
            <span>
              {validating
                ? 'Prüfe Backup-Datei …'
                : 'Backup einspielen (.db wählen)'}
            </span>
          </button>
        </div>

        {/* Erfolgs-Hinweis nach Export */}
        {statusMessage && (
          <div
            role="status"
            className="mt-3 flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--color-accent-border)] bg-accent-soft p-2.5 text-xs font-medium text-ink"
          >
            <CheckCircle2
              size={15}
              className="mt-0.5 shrink-0 text-accent"
              aria-hidden="true"
            />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* Allgemeine Aktion-Fehler */}
        {actionError && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-[var(--radius-sm)] border border-score-1 bg-surface-elevated p-2.5 text-xs font-medium text-score-1"
          >
            <AlertTriangle size={15} className="mt-0.5 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {/* Abgelehnte Backup-Datei (Validierung fehlgeschlagen – Daten bleiben unberührt) */}
        {validationError && (
          <div
            role="alert"
            className="mt-3 rounded-[var(--radius-control)] border border-score-1 bg-surface-elevated p-3"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle
                size={16}
                className="mt-0.5 shrink-0 text-score-1"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-score-1">
                  Ungültiges Backup abgelehnt
                </p>
                <p className="mt-0.5 truncate font-mono text-[11px] text-ink-muted">
                  {validationError.fileName}
                </p>
                <p className="mt-1 text-xs text-ink">
                  {validationError.reason}
                </p>
                {validationError.details && (
                  <p className="mt-0.5 font-mono text-[11px] text-ink-secondary">
                    {validationError.details}
                  </p>
                )}
                <p className="mt-1.5 text-[11px] font-medium text-accent">
                  Deine aktuellen Daten wurden nicht verändert.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Validiertes Backup: Pflicht-Warnung + explizite Bestätigung vor Überschreiben */}
        {pendingBackup && (
          <div
            role="region"
            aria-label="Backup einspielen bestätigen"
            className="mt-3 rounded-[var(--radius-control)] border border-score-2 bg-oled p-3"
          >
            <div className="flex items-start gap-2">
              <ShieldCheck
                size={17}
                className="mt-0.5 shrink-0 text-accent"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-accent">
                  Gültige App-Datenbank erkannt
                </p>
                <p className="truncate font-mono text-[11px] text-ink-secondary">
                  {pendingBackup.fileName} ·{' '}
                  {formatDecimalDe(pendingBackup.byteLength / 1024, 1)} KB ·
                  Schema v{pendingBackup.schemaVersion}
                </p>
              </div>
            </div>

            {/* Inhalt der geprüften Backup-Datei */}
            <dl className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1 rounded-[var(--radius-sm)] border border-hairline bg-surface-elevated p-2.5 text-xs tabular-nums">
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Tageslogs</dt>
                <dd className="font-mono font-bold text-ink">
                  {pendingBackup.summary.dailyLogs}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Workouts</dt>
                <dd className="font-mono font-bold text-ink">
                  {pendingBackup.summary.workouts}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Sätze</dt>
                <dd className="font-mono font-bold text-ink">
                  {pendingBackup.summary.workoutSets}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Übungen</dt>
                <dd className="font-mono font-bold text-ink">
                  {pendingBackup.summary.exercises}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Setups</dt>
                <dd className="font-mono font-bold text-ink">
                  {pendingBackup.summary.exerciseSetups}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-ink-muted">Gesamt</dt>
                <dd className="font-mono font-bold text-headline">
                  {pendingBackup.summary.totalRows}
                </dd>
              </div>
            </dl>

            {/* Klare Warnung vor Datenüberschreibung */}
            <div className="mt-2.5 flex items-start gap-2 rounded-[var(--radius-sm)] border border-score-1 bg-surface p-2.5 text-xs text-score-1">
              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              <p className="leading-relaxed font-semibold">
                Warnung: Alle aktuellen Trainings-, Tages- und Biofeedback-Daten
                in dieser App werden vollständig überschrieben. Danach startet
                die App automatisch neu.
              </p>
            </div>

            {/* Explizite Bestätigungs-Checkbox */}
            <button
              type="button"
              role="checkbox"
              aria-checked={confirmOverwrite}
              onClick={() => setConfirmOverwrite((prev) => !prev)}
              className="mt-2.5 flex min-h-[var(--spacing-touch)] w-full items-center gap-2.5 rounded-[var(--radius-sm)] border border-hairline bg-surface-elevated px-3 py-2 text-left text-xs font-medium text-ink"
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] border ${
                  confirmOverwrite
                    ? 'border-score-2 bg-score-2 text-oled'
                    : 'border-hairline bg-oled text-transparent'
                }`}
              >
                <Check size={13} strokeWidth={3} aria-hidden="true" />
              </span>
              <span>
                Ja, aktuelle Daten vollständig ersetzen und App neu starten.
              </span>
            </button>

            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                disabled={restoring}
                onClick={() => {
                  setPendingBackup(null);
                  setConfirmOverwrite(false);
                }}
                className="min-h-[var(--spacing-touch)] rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-3.5 text-xs font-semibold text-ink-secondary hover:text-ink"
              >
                Abbrechen
              </button>
              <button
                type="button"
                disabled={!confirmOverwrite || restoring}
                onClick={() => void handleConfirmRestore()}
                className="flex min-h-[var(--spacing-touch)] flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-score-1 bg-score-1 px-3 text-xs font-bold text-oled transition-opacity disabled:opacity-40"
              >
                <RefreshCw
                  size={14}
                  className={restoring ? 'animate-spin' : ''}
                  aria-hidden="true"
                />
                <span>
                  {restoring
                    ? 'Spiele Backup ein …'
                    : 'Backup einspielen & neu starten'}
                </span>
              </button>
            </div>
          </div>
        )}
      </AppCard>

      {/* Neustart-Overlay nach erfolgreichem Einspielen */}
      {restarting && (
        <div
          role="status"
          aria-live="assertive"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-oled/95 px-6 text-center"
        >
          <RefreshCw
            size={28}
            className="animate-spin text-accent"
            aria-hidden="true"
          />
          <p className="font-display text-xl font-bold text-headline">
            Backup eingespielt
          </p>
          <p className="max-w-xs text-xs text-ink-secondary">
            Die Datenbank wurde vollständig übernommen. Die App startet jetzt
            neu …
          </p>
        </div>
      )}
    </>
  );
}
