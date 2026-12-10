import { Activity, FileSpreadsheet, PenLine } from 'lucide-react';

export type DataSourceType = 'manual' | 'health_connect' | 'xiaomi_csv';

interface SourceIconProps {
  source: DataSourceType;
  showLabel?: boolean;
}

const SOURCE_META: Record<
  DataSourceType,
  {
    label: string;
    shortLabel: string;
    colorClass: string;
    Icon: typeof PenLine;
  }
> = {
  manual: {
    label: 'Manuell eingetragen (geschützt)',
    shortLabel: 'Manuell',
    colorClass: 'text-source-manual',
    Icon: PenLine,
  },
  health_connect: {
    label: 'Aus Health Connect synchronisiert',
    shortLabel: 'HC',
    colorClass: 'text-source-hc',
    Icon: Activity,
  },
  xiaomi_csv: {
    label: 'Aus Xiaomi-CSV importiert',
    shortLabel: 'CSV',
    colorClass: 'text-source-xiaomi',
    Icon: FileSpreadsheet,
  },
};

/**
 * Wiederverwendbares Quellen-Icon gemäß Regel 6 & SPEC 3.9.
 * Reine Typografie + Icon ohne Pill-Kapsel.
 */
export function SourceIcon({ source, showLabel = false }: SourceIconProps) {
  const meta = SOURCE_META[source];
  const Icon = meta.Icon;

  return (
    <span
      title={meta.label}
      aria-label={meta.label}
      className={`inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-medium ${meta.colorClass}`}
    >
      <Icon size={13} strokeWidth={2} aria-hidden="true" />
      {showLabel && <span>{meta.shortLabel}</span>}
    </span>
  );
}
