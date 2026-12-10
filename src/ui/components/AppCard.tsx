import type { ReactNode } from 'react';

interface AppCardProps {
  children: ReactNode;
  className?: string;
}

/**
 * Zentrale Karten-Komponente im Clean-Dark-Design.
 * Ruhige Charcoal-Fläche (#1C1C1E) mit weichen 22px-Radien und kaum sichtbarer Kante.
 */
export function AppCard({ children, className = '' }: AppCardProps) {
  return (
    <section
      className={`w-full rounded-[var(--radius-card)] border border-hairline bg-surface p-4 ${className}`}
    >
      {children}
    </section>
  );
}
