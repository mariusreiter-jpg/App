import { AppCard } from '../components/AppCard';
import { getRouteById, type AppRouteId } from '../navigation/routes';

interface PlaceholderScreenProps {
  routeId: AppRouteId;
}

/**
 * Leerer Platzhalter-Screen für Schritt 0.
 * Keine Datenbank, keine Geschäftslogik, alle Styles ausschließlich über zentrale Theme-Tokens.
 * Inhalt bewusst im unteren, einhändig erreichbaren Bereich verankert.
 */
export function PlaceholderScreen({ routeId }: PlaceholderScreenProps) {
  const route = getRouteById(routeId);

  return (
    <div className="flex h-full flex-col justify-between bg-oled px-[var(--spacing-screen-x)] pt-5 pb-6">
      {/* Oberer ruhiger Kopfbereich (nur Information, keine Pflicht-Aktionen im oberen Drittel) */}
      <header className="flex items-baseline justify-between gap-3">
        <p className="text-xs font-medium text-ink-muted tabular-nums">
          Donnerstag, 10.12.2026
        </p>
        <p className="whitespace-nowrap text-xs font-medium text-ink-muted">
          Schritt 0 · Grundgerüst
        </p>
      </header>

      {/* Unterer Bereich: Screen-Kopf & Platzhalter-Karte ergonomisch im unteren Bildschirmdrittel */}
      <main className="flex flex-col gap-4">
        <div>
          <p className="text-xs font-medium text-ink-muted">{route.areaLabel}</p>
          <h1 className="mt-1 font-display text-4xl font-bold tracking-wide text-ink [text-wrap:balance]">
            {route.label}
          </h1>
        </div>

        <AppCard>
          <p className="text-sm font-semibold text-ink">
            Leerer Platzhalter-Screen
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
            {route.plannedSummary}
          </p>

          <div className="mt-4 border-t border-hairline pt-3">
            <p className="text-xs font-medium text-ink-muted">
              Geplanter Umfang laut Spezifikation
            </p>
            <ul className="mt-2 space-y-1.5 text-sm text-ink-secondary">
              {route.plannedDetails.map((detail) => (
                <li key={detail} className="flex items-start gap-2">
                  <span
                    aria-hidden="true"
                    className="mt-2 h-1 w-1 shrink-0 rounded-full bg-accent"
                  />
                  <span>{detail}</span>
                </li>
              ))}
            </ul>
          </div>
        </AppCard>

        <p className="px-1 text-xs leading-relaxed text-ink-muted">
          Noch keine Datenbank und noch keine Fachlogik. Erst nach deiner
          Design-Freigabe folgen Mockups mit Beispieldaten.
        </p>
      </main>
    </div>
  );
}
