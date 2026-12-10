import { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { AppCard } from './AppCard';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

/**
 * In-App-Installationsaufforderung für die Offline-PWA.
 * Blendet sich im installierten Standalone-Modus (und in der Android-APK) automatisch aus.
 */
export function PWAInstallButton({
  variant = 'compact',
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  // Kompakte Variante für den Hero-Kopfbereich: nur sichtbar, wenn direkt installierbar oder iOS
  if (variant === 'compact') {
    if (!isInstallable && !isIOS) return null;

    return (
      <>
        <button
          type="button"
          onClick={() => {
            if (isInstallable) {
              void install();
            } else {
              setShowGuide(true);
            }
          }}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-accent px-3.5 text-xs font-semibold text-white shadow-[var(--shadow-accent-cta)] transition-transform active:scale-95"
        >
          <Download size={14} aria-hidden="true" />
          <span>App installieren</span>
        </button>

        {showGuide && <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />}
      </>
    );
  }

  // Karten-Variante in den Einstellungen (zeigt direkten Install-Button oder kurze Chrome/Safari-Anleitung)
  return (
    <>
      <AppCard>
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
            <Smartphone size={19} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-base font-semibold text-white">
              Als App installieren (Offline-PWA)
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Startet im Vollbild ohne Browserleiste direkt vom Startbildschirm
              und funktioniert komplett offline – auch auf verwalteten
              Firmensmartphones ohne APK-Installation.
            </p>
          </div>
        </div>

        <div className="mt-3">
          {isInstallable ? (
            <button
              type="button"
              onClick={() => void install()}
              className="flex min-h-[var(--spacing-touch)] w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-accent px-4 text-sm font-semibold text-white shadow-[var(--shadow-accent-cta)] transition-transform active:scale-[0.98]"
            >
              <Download size={16} aria-hidden="true" />
              <span>Jetzt auf Startbildschirm installieren</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowGuide(true)}
              className="flex min-h-[var(--spacing-touch)] w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-surface-elevated px-4 text-xs font-semibold text-white transition-colors hover:bg-surface-pressed"
            >
              <Download size={15} aria-hidden="true" />
              <span>
                {isIOS
                  ? 'Auf iPhone / iPad installieren'
                  : 'So installierst du die App in Chrome'}
              </span>
            </button>
          )}
        </div>
      </AppCard>

      {showGuide && <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />}
    </>
  );
}

function InstallGuideModal({
  isIOS,
  onClose,
}: {
  isIOS: boolean;
  onClose: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="App installieren"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-4 backdrop-blur-xs sm:items-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-[24px] border border-white/[0.08] bg-[#1c1c1e] p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-lg font-semibold text-white">
            {isIOS ? 'Auf iPhone / iPad installieren' : 'In Chrome installieren'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-elevated text-ink-secondary hover:text-white"
          >
            <X size={16} />
          </button>
        </div>

        {isIOS ? (
          <ol className="mt-3 space-y-2 text-xs leading-relaxed text-ink-secondary">
            <li>
              1. Tippe unten in Safari auf das <strong className="text-white">Teilen</strong>-Symbol.
            </li>
            <li>
              2. Wähle <strong className="text-white">Zum Home-Bildschirm</strong>.
            </li>
            <li>
              3. Bestätige oben rechts mit <strong className="text-white">Hinzufügen</strong>.
            </li>
          </ol>
        ) : (
          <ol className="mt-3 space-y-2 text-xs leading-relaxed text-ink-secondary">
            <li>
              1. Öffne die App-URL direkt in <strong className="text-white">Chrome</strong> auf deinem Handy.
            </li>
            <li>
              2. Tippe oben rechts auf das Menü (<strong className="text-white">⋮</strong>).
            </li>
            <li>
              3. Tippe auf <strong className="text-white">App installieren</strong> oder{' '}
              <strong className="text-white">Zum Startbildschirm hinzufügen</strong>.
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-4 min-h-[46px] w-full rounded-[14px] bg-white text-xs font-semibold text-black"
        >
          Verstanden
        </button>
      </div>
    </div>
  );
}
