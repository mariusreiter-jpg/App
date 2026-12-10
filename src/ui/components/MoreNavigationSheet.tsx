import { ChevronRight, RefreshCw, SlidersHorizontal, X } from 'lucide-react';
import { SECONDARY_ROUTES, type AppRouteId } from '../navigation/routes';

interface MoreNavigationSheetProps {
  open: boolean;
  activeRoute: AppRouteId;
  onSelectRoute: (route: AppRouteId) => void;
  onClose: () => void;
}

const SECONDARY_ICONS: Record<string, typeof RefreshCw> = {
  import_sync: RefreshCw,
  einstellungen: SlidersHorizontal,
};

/**
 * Einhändiges Bottom-Sheet im Clean-Dark-Stil für Import & Sync und Einstellungen.
 */
export function MoreNavigationSheet({
  open,
  activeRoute,
  onSelectRoute,
  onClose,
}: MoreNavigationSheetProps) {
  if (!open) {
    return null;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Weitere Bereiche"
      className="absolute inset-0 z-30 flex flex-col justify-end bg-black/75 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full rounded-t-[var(--radius-sheet)] border-t border-white/[0.08] bg-[#161618] px-4 pt-3 pb-7"
        onClick={(event) => event.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20"
        />

        <div className="mb-3 flex items-center justify-between px-1">
          <h2 className="font-display text-base font-semibold text-white">
            Weitere Bereiche
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Menü schließen"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-elevated text-ink-secondary transition-colors duration-150 hover:text-white focus-visible:outline-2 focus-visible:outline-accent"
          >
            <X size={18} />
          </button>
        </div>

        <div className="overflow-hidden rounded-[var(--radius-card)] bg-surface divide-y divide-[var(--color-divider)]">
          {SECONDARY_ROUTES.map((route) => {
            const Icon = SECONDARY_ICONS[route.id] ?? SlidersHorizontal;
            const isActive = activeRoute === route.id;

            return (
              <button
                key={route.id}
                type="button"
                onClick={() => {
                  onSelectRoute(route.id);
                  onClose();
                }}
                className="flex min-h-[64px] w-full items-center gap-3.5 px-4 py-3 text-left transition-colors duration-150 hover:bg-surface-elevated/60 active:bg-surface-pressed focus-visible:outline-2 focus-visible:outline-accent"
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                    isActive
                      ? 'bg-accent text-white'
                      : 'bg-surface-elevated text-white'
                  }`}
                >
                  <Icon size={19} strokeWidth={1.85} />
                </span>

                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold leading-tight text-white">
                    {route.label}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-ink-secondary">
                    {route.id === 'import_sync'
                      ? 'Health Connect & Xiaomi-Export'
                      : 'Backup, Export, Cardio & Felder'}
                  </span>
                </span>

                <ChevronRight
                  size={18}
                  className={isActive ? 'text-accent' : 'text-ink-muted'}
                />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
