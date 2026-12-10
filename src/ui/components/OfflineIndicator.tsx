import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

/**
 * Dezenter Offline-Hinweis – blendet sich nur ein, wenn keine Verbindung besteht.
 */
export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="flex items-center justify-center gap-1.5 bg-surface-elevated px-3 py-1.5 text-[11px] font-medium text-ink-secondary"
    >
      <WifiOff size={13} className="shrink-0 text-accent-tertiary" aria-hidden="true" />
      <span>Offline-Modus aktiv · Alle Daten werden lokal gespeichert</span>
    </div>
  );
}
