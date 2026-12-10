import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  HeartPulse,
  Info,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
} from 'lucide-react';
import { AppCard } from '../../components/AppCard';
import { SourceIcon } from '../../components/SourceIcon';
import { formatIsoDateDe } from '../../format/deFormat';
import {
  HEALTH_CONNECT_PERMISSIONS,
  type HealthConnectSyncStatusCode,
} from '../../../data/healthconnect/healthConnectTypes';
import {
  buildBrowserPreviewHcTestPayload,
  getHealthConnectStatusSnapshot,
  syncHealthConnectPayload,
  triggerOpenMiFitnessApp,
  type HealthConnectStatusSnapshot,
  type HealthConnectSyncResult,
} from '../../../data/healthconnect/healthConnectRepository';

interface HealthConnectSectionProps {
  onSynced: () => void;
  onOpenSettings: () => void;
}

type BrowserPreviewStateOverride =
  | 'real'
  | 'hc_missing'
  | 'permissions_missing'
  | 'ready';

function formatTimestampDe(iso: string | null): string {
  if (!iso) return 'Noch nie synchronisiert';
  const datePart = iso.slice(0, 10);
  const timeMatch = iso.match(/T(\d{2}:\d{2})/);
  const timePart = timeMatch ? timeMatch[1] : '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    return timePart
      ? `${formatIsoDateDe(datePart)} · ${timePart} Uhr`
      : formatIsoDateDe(datePart);
  }
  return iso;
}

/**
 * Schritt 8 (SPEC 3.7): Health-Connect-Sync-Karte im Screen „Import & Sync“.
 * - Zeigt Status: Health Connect fehlt / Berechtigung fehlt / letzter Sync.
 * - Hinweis vor Sync: „Erst Mi Fitness öffnen und Band synchronisieren“ + optionaler App-Starter.
 * - Alle 5 Berechtigungen (3 Basis + 2 optional) + Datenschutz-Hinweis (Rationale).
 * - Vordergrund-Sync per Button (zusätzlich zum App-Start-Sync auf Android).
 */
export function HealthConnectSection({
  onSynced,
  onOpenSettings,
}: HealthConnectSectionProps) {
  const [snapshot, setSnapshot] = useState<HealthConnectStatusSnapshot | null>(
    null
  );
  const [previewOverride, setPreviewOverride] =
    useState<BrowserPreviewStateOverride>('real');
  const [syncing, setSyncing] = useState(false);
  const [lastResult, setLastResult] = useState<HealthConnectSyncResult | null>(
    null
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [showPrivacyRationale, setShowPrivacyRationale] = useState(false);

  const loadSnapshot = useCallback(async () => {
    const snap = await getHealthConnectStatusSnapshot();
    setSnapshot(snap);
  }, []);

  useEffect(() => {
    void loadSnapshot();
    const handleNativePermChange = () => {
      void loadSnapshot();
    };
    window.addEventListener(
      'android-hc-permissions-changed',
      handleNativePermChange
    );
    return () => {
      window.removeEventListener(
        'android-hc-permissions-changed',
        handleNativePermChange
      );
    };
  }, [loadSnapshot]);

  const effectiveStatusCode: HealthConnectSyncStatusCode = (() => {
    if (!snapshot) return 'hc_missing';
    if (snapshot.isBrowserPreview && previewOverride !== 'real') {
      return previewOverride;
    }
    return snapshot.statusCode;
  })();

  const handleOpenMiFitness = () => {
    const opened = triggerOpenMiFitnessApp();
    if (!opened) {
      setNotice(
        'Auf dem Android-Handy öffnet dieser Button direkt Mi Fitness (com.xiaomi.wearable). Im Browser-Emulator ist die App nicht installiert.'
      );
    }
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    setNotice(null);
    try {
      const bridge = (
        window as unknown as {
          AndroidHealthConnect?: {
            requestPermissions?: () => void;
            syncNowJson?: () => string;
          };
        }
      ).AndroidHealthConnect;

      if (bridge?.syncNowJson && effectiveStatusCode === 'ready') {
        const raw = bridge.syncNowJson();
        if (raw) {
          const res = await syncHealthConnectPayload(
            JSON.parse(raw),
            'Health Connect (Manuell)'
          );
          setLastResult(res);
          await loadSnapshot();
          onSynced();
          setNotice(
            `Health Connect Sync #${res.batchId}: ${res.daysTouched} Tage, ${res.fieldsApplied} Felder aktualisiert, ${res.exerciseSessionsStored} Band-Trainings.`
          );
          return;
        }
      }

      if (snapshot?.isBrowserPreview) {
        const payload = buildBrowserPreviewHcTestPayload();
        const res = await syncHealthConnectPayload(
          payload,
          'Health Connect (Browser-Testlauf)'
        );
        setLastResult(res);
        setPreviewOverride('ready');
        await loadSnapshot();
        onSynced();
        setNotice(
          `Browser-Testlauf #${res.batchId} gespeichert: ${res.daysTouched} Tage, ${res.fieldsApplied} Felder aktualisiert, ${res.exerciseSessionsStored} Band-Trainings (manuelle Werte geschützt).`
        );
        return;
      }

      if (effectiveStatusCode === 'permissions_missing') {
        bridge?.requestPermissions?.();
        setNotice('Health-Connect-Berechtigungsdialog angefordert.');
      }
    } catch (err) {
      setNotice(
        err instanceof Error
          ? err.message
          : 'Health-Connect-Sync konnte nicht ausgeführt werden.'
      );
    } finally {
      setSyncing(false);
    }
  };

  const statusMeta = (() => {
    switch (effectiveStatusCode) {
      case 'hc_missing':
        return {
          title: snapshot?.isBrowserPreview
            ? 'Health Connect fehlt (Browser-Vorschau ohne Play-Dienste)'
            : 'Health Connect fehlt',
          detail: snapshot?.isBrowserPreview
            ? 'Im Browser-Emulator stehen keine Google-Play-Dienste zur Verfügung. Auf deinem echten Android-Handy verbindet sich die App direkt über androidx.health.connect:connect-client.'
            : 'Health Connect ist auf diesem Gerät nicht installiert oder nicht verfügbar. Bitte Health Connect aus dem Play Store installieren (ab Android 14 integriert).',
          borderClass: 'border-score-2',
          textClass: 'text-score-2',
          icon: <AlertTriangle size={16} className="shrink-0 text-score-2" />,
        };
      case 'hc_update_required':
        return {
          title: 'Health-Connect-Update erforderlich',
          detail:
            'Bitte Health Connect aktualisieren, damit Schritte, Schlaf und Trainings gelesen werden können.',
          borderClass: 'border-score-2',
          textClass: 'text-score-2',
          icon: <AlertTriangle size={16} className="shrink-0 text-score-2" />,
        };
      case 'permissions_missing':
        return {
          title: 'Berechtigung fehlt',
          detail:
            'Bitte Leserechte für Schritte, Schlaf und Trainings in Health Connect freigeben (Ruhepuls & HRV optional).',
          borderClass: 'border-source-xiaomi',
          textClass: 'text-source-xiaomi',
          icon: (
            <ShieldAlert size={16} className="shrink-0 text-source-xiaomi" />
          ),
        };
      case 'ready':
        return {
          title: 'Verbunden · Letzter Sync',
          detail: `${formatTimestampDe(snapshot?.lastSyncedAtIso ?? null)}${
            snapshot?.lastSyncSummaryNote
              ? ` · ${snapshot.lastSyncSummaryNote}`
              : ''
          }`,
          borderClass: 'border-[var(--color-accent-border)]',
          textClass: 'text-accent',
          icon: <CheckCircle2 size={16} className="shrink-0 text-accent" />,
        };
    }
  })();

  const grantedSet = new Set<string>(
    snapshot?.isBrowserPreview && effectiveStatusCode === 'ready'
      ? HEALTH_CONNECT_PERMISSIONS.map((p) => p.key)
      : (snapshot?.grantedPermissions ?? [])
  );

  return (
    <AppCard className="p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <HeartPulse
            size={17}
            className="shrink-0 text-accent-secondary"
            aria-hidden="true"
          />
          <div>
            <h2 className="font-display text-base font-bold text-ink">
              Health Connect (Xiaomi Smart Band 11)
            </h2>
            <p className="text-[11px] text-ink-muted">
              Vordergrund-Sync beim App-Start &amp; per Button · SPEC 3.7
            </p>
          </div>
        </div>
        <SourceIcon source="health_connect" showLabel />
      </div>

      {/* ===== PFLICHT-HINWEIS VOR DEM SYNC (SPEC 3.7) ===== */}
      <div className="mt-3 rounded-[var(--radius-control)] border border-accent-secondary/50 bg-surface-elevated p-2.5">
        <div className="flex items-start gap-2">
          <Smartphone
            size={15}
            className="mt-0.5 shrink-0 text-accent-secondary"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-ink">
              Erst Mi Fitness öffnen und Band synchronisieren, dann hier
              synchronisieren.
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-ink-secondary">
              Mi Fitness schreibt Schritte, Schlaf und Trainings erst zuverlässig
              nach Health Connect, nachdem die Mi-Fitness-App geöffnet war.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleOpenMiFitness}
          className="mt-2 flex min-h-[var(--spacing-touch)] w-full items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-hairline bg-surface px-3 text-xs font-semibold text-accent-secondary transition-colors hover:border-accent-secondary hover:text-ink"
        >
          <ExternalLink size={14} aria-hidden="true" />
          <span>Mi Fitness öffnen</span>
        </button>
      </div>

      {/* ===== STATUS-ANZEIGE: FEHLT / BERECHTIGUNG FEHLT / LETZTER SYNC ===== */}
      <div
        className={`mt-2.5 rounded-[var(--radius-control)] border bg-surface-elevated p-2.5 ${statusMeta.borderClass}`}
      >
        <div className="flex items-start gap-2">
          {statusMeta.icon}
          <div className="min-w-0 flex-1">
            <p className={`text-xs font-bold ${statusMeta.textClass}`}>
              {statusMeta.title}
            </p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-ink-secondary tabular-nums">
              {statusMeta.detail}
            </p>
          </div>
        </div>

        {snapshot?.lastSyncedAtIso && effectiveStatusCode !== 'ready' && (
          <p className="mt-1.5 border-t border-[var(--color-divider)] pt-1.5 font-mono text-[11px] text-ink-muted tabular-nums">
            Letzter gespeicherter Sync: {formatTimestampDe(snapshot.lastSyncedAtIso)}
          </p>
        )}
      </div>

      {/* ===== BERECHTIGUNGEN (3 BASIS + 2 OPTIONAL) ===== */}
      <div className="mt-2.5 rounded-[var(--radius-control)] border border-hairline bg-surface-elevated p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-ink">
            Health-Connect-Leserechte (nur lesen, lokal)
          </span>
          <button
            type="button"
            onClick={() => setShowPrivacyRationale((v) => !v)}
            className="inline-flex min-h-[32px] items-center gap-1 text-[11px] font-semibold text-accent-secondary hover:underline"
          >
            <ShieldCheck size={12} aria-hidden="true" />
            <span>Datenschutz-Hinweis</span>
          </button>
        </div>

        <ul className="mt-2 divide-y divide-[var(--color-divider)] text-xs">
          {HEALTH_CONNECT_PERMISSIONS.map((perm) => {
            const granted = grantedSet.has(perm.key);
            return (
              <li
                key={perm.key}
                className="flex items-center justify-between gap-2 py-1.5"
              >
                <div className="min-w-0">
                  <span className="font-medium text-ink">{perm.label}</span>
                  {perm.optional && (
                    <span className="ml-1.5 text-[10px] text-ink-muted">
                      (optional)
                    </span>
                  )}
                  <span className="block truncate font-mono text-[10px] text-ink-muted">
                    {perm.key} · {perm.description}
                  </span>
                </div>
                <span
                  className={`shrink-0 font-mono text-[11px] font-semibold ${
                    granted ? 'text-accent' : 'text-ink-muted'
                  }`}
                >
                  {granted ? 'Erlaubt' : 'Offen'}
                </span>
              </li>
            );
          })}
        </ul>

        {showPrivacyRationale && (
          <div className="mt-2 rounded-[var(--radius-sm)] border border-[var(--color-accent-border)] bg-oled p-2.5 text-[11px] leading-relaxed text-ink-secondary">
            <p className="font-semibold text-accent">
              Datenschutz-Activity (Health Connect Rationale)
            </p>
            <p className="mt-1">
              Diese App besitzt bewusst <strong className="text-ink">keine</strong>{' '}
              Internet-Berechtigung. Alle aus Health Connect gelesenen Daten
              (Schritte, Schlaf, Cardio-Trainings, optional Ruhepuls &amp; HRV)
              bleiben ausschließlich in der lokalen SQLite-Datenbank auf deinem
              Handy und verlassen das Gerät nur, wenn du selbst einen Export
              oder ein Backup teilst. Manuell eingetragene Werte werden niemals
              überschrieben.
            </p>
          </div>
        )}
      </div>

      {/* Hinweis 30-Tage-Rückwirkung */}
      <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-muted">
        <Info size={13} className="mt-0.5 shrink-0 text-ink-muted" />
        <span>
          Health Connect liefert vor der ersten Berechtigung nur ca. 30 Tage
          rückwirkend. Manuelle Einträge werden beim Sync niemals überschrieben.
        </span>
      </p>

      {/* ===== HAUPT-AKTIONEN: JETZT SYNCHRONISIEREN + CARDIO-FILTER ===== */}
      <div className="mt-3 grid grid-cols-1 gap-2">
        <button
          type="button"
          disabled={syncing}
          onClick={() => void handleSyncNow()}
          className="flex min-h-[var(--spacing-touch-lg)] w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-accent px-4 text-sm font-bold text-ink-on-accent shadow-[var(--shadow-accent-cta)] transition-transform active:scale-[0.98] disabled:opacity-60"
        >
          <RefreshCw
            size={16}
            className={syncing ? 'animate-spin' : ''}
            aria-hidden="true"
          />
          <span>
            {syncing
              ? 'Synchronisiere Health Connect …'
              : effectiveStatusCode === 'permissions_missing'
                ? 'Berechtigungen anfordern'
                : snapshot?.isBrowserPreview
                  ? 'Jetzt synchronisieren (Browser-Testdaten)'
                  : 'Jetzt synchronisieren'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="flex min-h-[var(--spacing-touch)] w-full items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-hairline bg-surface-elevated px-3 text-xs font-semibold text-ink-secondary hover:border-[var(--color-accent-border)] hover:text-ink"
        >
          <SlidersHorizontal size={14} aria-hidden="true" />
          <span>Cardio-Trainingstypen in Einstellungen konfigurieren</span>
        </button>
      </div>

      {notice && (
        <div
          role="status"
          className="mt-2.5 rounded-[var(--radius-sm)] border border-[var(--color-accent-border)] bg-accent-soft p-2.5 text-xs font-medium text-ink"
        >
          {notice}
        </div>
      )}

      {lastResult && (
        <p className="mt-2 font-mono text-[11px] text-ink-secondary tabular-nums">
          Letzter Lauf #{lastResult.batchId}: {lastResult.daysTouched} Tage ·{' '}
          {lastResult.exerciseSessionsStored} Einzel-Trainings ·{' '}
          {lastResult.sleepNapsIgnored} Nickerchen ignoriert ·{' '}
          {lastResult.protectedManualFields} manuelle Felder geschützt.
        </p>
      )}

      {/* Nur in der Browser-Vorschau: Status-Ansichten prüfbar machen */}
      {snapshot?.isBrowserPreview && (
        <div className="mt-3 border-t border-[var(--color-divider)] pt-2.5">
          <p className="text-[10px] font-semibold tracking-wide text-ink-muted uppercase">
            Vorschau-Zustand (nur Browser-Emulator)
          </p>
          <div className="mt-1.5 grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'hc_missing', label: 'HC fehlt' },
                { id: 'permissions_missing', label: 'Rechte fehlen' },
                { id: 'ready', label: 'Letzter Sync' },
              ] as const
            ).map((opt) => {
              const active = effectiveStatusCode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPreviewOverride(opt.id)}
                  className={`min-h-[38px] rounded-[var(--radius-sm)] border px-2 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'border-accent-secondary bg-surface-pressed text-accent-secondary'
                      : 'border-hairline bg-oled text-ink-muted hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </AppCard>
  );
}
