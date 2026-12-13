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
    <div className="flex shrink-0 items-center gap-1 whitespace-nowrap">
      {source ? (
        <SourceIcon source={source} />
      ) : (
        <span className="text-[10px] font-medium text-ink-muted">
          {autoCapable ? 'Auto' : 'Offen'}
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
          className="inline-flex min-h-[26px] items-center gap-1 rounded-[6px] border border-hairline bg-surface-elevated px-1.5 text-[10px] font-semibold text-accent-secondary transition-colors hover:border-accent-secondary hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
        >
          <RotateCcw size={11} aria-hidden="true" />
          <span>Auto</span>
        </button>
      )}
    </div>
  );
}
