import { RotateCcw } from 'lucide-react';
import {
  SourceIcon,
  type DataSourceType,
} from '../../components/SourceIcon';

interface FieldSourceControlProps {
  source?: DataSourceType;
  autoCapable?: boolean;
  hasCachedAutoValue?: boolean;
  onResetToAuto?: () => void;
}

/**
 * Zeigt das Quellen-Icon (Manuell / HC / CSV) gemäß SPEC 3.9
 * und bietet bei manuell überschriebenen Auto-Feldern die Aktion „Zurück auf automatisch“.
 */
export function FieldSourceControl({
  source,
  autoCapable = false,
  hasCachedAutoValue = false,
  onResetToAuto,
}: FieldSourceControlProps) {
  const showReset = autoCapable && source === 'manual' && Boolean(onResetToAuto);

  return (
    <div className="flex items-center gap-2">
      {source ? (
        <SourceIcon source={source} showLabel />
      ) : (
        <span className="text-[11px] font-medium text-ink-muted">
          {autoCapable ? 'Auto bereit' : 'Offen'}
        </span>
      )}

      {showReset && onResetToAuto && (
        <button
          type="button"
          onClick={onResetToAuto}
          title={
            hasCachedAutoValue
              ? 'Manuellen Wert verwerfen und letzten automatischen Wert wiederherstellen'
              : 'Manuelle Sperre entfernen (nächster Sync/Import darf wieder schreiben)'
          }
          className="inline-flex min-h-[32px] items-center gap-1 rounded-[var(--radius-sm)] border border-hairline bg-surface-elevated px-2 text-[11px] font-semibold text-accent-secondary transition-colors hover:border-accent-secondary hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
        >
          <RotateCcw size={12} aria-hidden="true" />
          <span>Auf Auto</span>
        </button>
      )}
    </div>
  );
}
