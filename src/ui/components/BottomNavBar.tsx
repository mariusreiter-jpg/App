import {
  BookOpen,
  CalendarDays,
  Dumbbell,
  LayoutGrid,
  TrendingUp,
} from 'lucide-react';
import { PRIMARY_ROUTES, type AppRouteId } from '../navigation/routes';

interface BottomNavBarProps {
  activeRoute: AppRouteId;
  moreOpen: boolean;
  onSelectRoute: (route: AppRouteId) => void;
  onToggleMore: () => void;
}

const TAB_ICONS: Record<string, typeof CalendarDays> = {
  heute: CalendarDays,
  training: Dumbbell,
  uebungen: BookOpen,
  verlauf: TrendingUp,
};

/**
 * Schwebende Glassmorphism-Navigationsleiste im unteren Bildschirmdrittel (C24-inspiriert).
 * Alle Touch-Ziele >= 48 px, ruhiger Highlight-Pill für den aktiven Tab.
 */
export function BottomNavBar({
  activeRoute,
  moreOpen,
  onSelectRoute,
  onToggleMore,
}: BottomNavBarProps) {
  const isSecondaryActive =
    activeRoute === 'import_sync' || activeRoute === 'einstellungen';
  const moreHighlighted = isSecondaryActive || moreOpen;

  return (
    <nav
      aria-label="Hauptnavigation"
      className="pointer-events-none absolute inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20"
    >
      <div className="pointer-events-auto mx-auto grid h-[var(--spacing-bottom-nav)] max-w-[520px] grid-cols-5 items-center gap-1 rounded-[30px] border border-white/[0.08] bg-[#1c1c1e]/92 p-1.5 backdrop-blur-xl shadow-[var(--shadow-dock)]">
        {PRIMARY_ROUTES.map((route) => {
          const Icon = TAB_ICONS[route.id] ?? CalendarDays;
          const isActive = activeRoute === route.id && !moreOpen;

          return (
            <button
              key={route.id}
              type="button"
              onClick={() => onSelectRoute(route.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`group flex min-h-[var(--spacing-touch)] min-w-[var(--spacing-touch)] flex-col items-center justify-center gap-1 rounded-[24px] px-1 transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:scale-95 ${
                isActive
                  ? 'bg-white/[0.11] text-white'
                  : 'text-ink-secondary hover:text-white'
              }`}
            >
              <Icon
                size={20}
                strokeWidth={isActive ? 2.15 : 1.7}
                className="shrink-0"
              />
              <span className="whitespace-nowrap text-[10.5px] font-medium leading-none tracking-tight">
                {route.shortLabel}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onToggleMore}
          aria-expanded={moreOpen}
          aria-haspopup="dialog"
          className={`group flex min-h-[var(--spacing-touch)] min-w-[var(--spacing-touch)] flex-col items-center justify-center gap-1 rounded-[24px] px-1 transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:scale-95 ${
            moreHighlighted
              ? 'bg-white/[0.11] text-white'
              : 'text-ink-secondary hover:text-white'
          }`}
        >
          <LayoutGrid
            size={20}
            strokeWidth={moreHighlighted ? 2.15 : 1.7}
            className="shrink-0"
          />
          <span className="whitespace-nowrap text-[10.5px] font-medium leading-none tracking-tight">
            Mehr
          </span>
        </button>
      </div>
    </nav>
  );
}
