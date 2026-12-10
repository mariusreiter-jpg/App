import { useMemo, useState } from 'react';
import { Check, Disc3, X } from 'lucide-react';
import { formatDecimalDe } from '../format/deFormat';

interface PlateCalculatorModalProps {
  open: boolean;
  initialWeightKg?: number;
  onClose: () => void;
  onApplyWeight?: (totalKg: number) => void;
}

interface PlateSpec {
  weightKg: number;
  label: string;
  heightPx: number;
  widthPx: number;
  fill: string;
  stroke: string;
  textColor: string;
}

const STANDARD_PLATES: ReadonlyArray<PlateSpec> = [
  {
    weightKg: 25,
    label: '25',
    heightPx: 92,
    widthPx: 20,
    fill: '#DC2626',
    stroke: '#FCA5A5',
    textColor: '#FFFFFF',
  },
  {
    weightKg: 20,
    label: '20',
    heightPx: 88,
    widthPx: 18,
    fill: '#2F80ED',
    stroke: '#93C5FD',
    textColor: '#FFFFFF',
  },
  {
    weightKg: 15,
    label: '15',
    heightPx: 78,
    widthPx: 16,
    fill: '#EAB308',
    stroke: '#FEF08A',
    textColor: '#111111',
  },
  {
    weightKg: 10,
    label: '10',
    heightPx: 68,
    widthPx: 15,
    fill: '#16A34A',
    stroke: '#86EFAC',
    textColor: '#FFFFFF',
  },
  {
    weightKg: 5,
    label: '5',
    heightPx: 54,
    widthPx: 14,
    fill: '#E4E4E7',
    stroke: '#FFFFFF',
    textColor: '#111111',
  },
  {
    weightKg: 2.5,
    label: '2,5',
    heightPx: 44,
    widthPx: 12,
    fill: '#52525B',
    stroke: '#A1A1AA',
    textColor: '#FFFFFF',
  },
  {
    weightKg: 1.25,
    label: '1,25',
    heightPx: 36,
    widthPx: 10,
    fill: '#3F3F46',
    stroke: '#D4D4D8',
    textColor: '#FFFFFF',
  },
];

const BAR_STORAGE_KEY = 'eisen_plate_calc_bar_kg';

function readStoredBarKg(): 15 | 20 {
  try {
    const raw = localStorage.getItem(BAR_STORAGE_KEY);
    if (raw === '15') return 15;
  } catch {
    // ignore
  }
  return 20;
}

export function calculatePlatesPerSide(
  totalWeightKg: number,
  barWeightKg: 15 | 20
): {
  plates: PlateSpec[];
  grouped: Array<{ plate: PlateSpec; count: number }>;
  perSideKg: number;
  achievedTotalKg: number;
  remainderKg: number;
} {
  const safeTotal = Number.isFinite(totalWeightKg) ? Math.max(barWeightKg, totalWeightKg) : barWeightKg;
  let remainingPerSide = Math.max(0, (safeTotal - barWeightKg) / 2);
  const plates: PlateSpec[] = [];
  const counts = new Map<number, number>();

  for (const spec of STANDARD_PLATES) {
    while (remainingPerSide + 1e-6 >= spec.weightKg && plates.length < 14) {
      plates.push(spec);
      counts.set(spec.weightKg, (counts.get(spec.weightKg) ?? 0) + 1);
      remainingPerSide = Number((remainingPerSide - spec.weightKg).toFixed(4));
    }
  }

  const perSideKg = plates.reduce((sum, p) => sum + p.weightKg, 0);
  const achievedTotalKg = Number((barWeightKg + perSideKg * 2).toFixed(2));
  const remainderKg = Number((safeTotal - achievedTotalKg).toFixed(2));
  const grouped = STANDARD_PLATES.filter((p) => (counts.get(p.weightKg) ?? 0) > 0).map(
    (plate) => ({ plate, count: counts.get(plate.weightKg) ?? 0 })
  );

  return { plates, grouped, perSideKg, achievedTotalKg, remainderKg };
}

/**
 * Langhantel-Scheibenrechner mit 1-Tap-Umschaltung zwischen 20 kg Stange und 15 kg Stange
 * sowie grafischer Darstellung der Scheiben pro Seite.
 */
export function PlateCalculatorModal({
  open,
  initialWeightKg = 80,
  onClose,
  onApplyWeight,
}: PlateCalculatorModalProps) {
  const [barWeightKg, setBarWeightKg] = useState<15 | 20>(() => readStoredBarKg());
  const [targetWeightKg, setTargetWeightKg] = useState<number>(() =>
    Math.max(20, initialWeightKg || 60)
  );

  const result = useMemo(
    () => calculatePlatesPerSide(targetWeightKg, barWeightKg),
    [targetWeightKg, barWeightKg]
  );

  if (!open) return null;

  const handleSelectBar = (kg: 15 | 20) => {
    setBarWeightKg(kg);
    try {
      localStorage.setItem(BAR_STORAGE_KEY, String(kg));
    } catch {
      // ignore
    }
    if (targetWeightKg < kg) {
      setTargetWeightKg(kg);
    }
  };

  const adjustWeight = (delta: number) => {
    setTargetWeightKg((prev) =>
      Number(Math.max(barWeightKg, Math.min(400, prev + delta)).toFixed(2))
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Langhantel-Scheibenrechner"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-xs sm:items-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[440px] rounded-[24px] border border-white/10 bg-[#18181B] p-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Kopfzeile */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-accent-soft text-accent">
              <Disc3 size={18} />
            </span>
            <div>
              <h2 className="font-display text-base font-bold text-white">
                Scheibenrechner
              </h2>
              <p className="text-[11px] text-ink-muted">
                Scheiben pro Seite für Langhantel
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.08] text-ink-secondary hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        {/* 1-Tap Stangen-Umschalter: 20 kg vs. 15 kg */}
        <div className="mt-3.5 grid grid-cols-2 gap-1.5 rounded-[14px] bg-black/50 p-1">
          {([20, 15] as const).map((kg) => {
            const active = barWeightKg === kg;
            return (
              <button
                key={kg}
                type="button"
                onClick={() => handleSelectBar(kg)}
                className={`min-h-[44px] rounded-[11px] px-3 text-xs font-bold transition-colors ${
                  active
                    ? 'bg-accent text-white'
                    : 'text-ink-secondary hover:text-white'
                }`}
              >
                {kg} kg Stange
              </button>
            );
          })}
        </div>

        {/* Zielgewicht + Schnell-Tasten */}
        <div className="mt-3 rounded-[16px] bg-black/45 p-3 ring-1 ring-white/5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-ink-secondary">
              Gesamtgewicht
            </span>
            <span className="font-mono text-2xl font-bold text-white tabular-nums">
              {formatDecimalDe(targetWeightKg, targetWeightKg % 1 === 0 ? 0 : 1)} kg
            </span>
          </div>

          <div className="mt-2.5 grid grid-cols-6 gap-1.5">
            {[-10, -5, -2.5, 2.5, 5, 10].map((delta) => (
              <button
                key={delta}
                type="button"
                onClick={() => adjustWeight(delta)}
                className={`min-h-[40px] rounded-[10px] border font-mono text-xs font-bold tabular-nums transition-colors ${
                  delta > 0
                    ? 'border-[var(--color-accent-border)] bg-accent-soft text-accent hover:bg-accent hover:text-white'
                    : 'border-white/10 bg-[#232328] text-ink-secondary hover:text-white'
                }`}
              >
                {delta > 0 ? `+${formatDecimalDe(delta, delta % 1 === 0 ? 0 : 1)}` : formatDecimalDe(delta, delta % 1 === 0 ? 0 : 1)}
              </button>
            ))}
          </div>
        </div>

        {/* Visuelle Langhantel-Hülse (eine Seite) */}
        <div className="mt-3 rounded-[16px] bg-[#101013] px-3 py-4 ring-1 ring-white/5">
          <p className="mb-2 text-center text-[11px] font-medium text-ink-muted">
            Bestückung pro Seite ({formatDecimalDe(result.perSideKg, result.perSideKg % 1 === 0 ? 0 : 2)} kg)
          </p>

          <div className="flex h-[104px] items-center justify-center overflow-x-auto">
            <div className="flex items-center">
              {/* Stangenschaft links */}
              <div className="h-3.5 w-14 rounded-l-full bg-gradient-to-b from-zinc-300 via-zinc-400 to-zinc-600" />
              {/* Kragen (Collar-Anschlag) */}
              <div className="h-9 w-2.5 rounded-[2px] bg-gradient-to-b from-zinc-200 via-zinc-400 to-zinc-600" />
              {/* Scheiben */}
              <div className="relative flex min-w-[165px] items-center">
                {/* Hülse dahinter */}
                <div className="absolute inset-x-0 top-1/2 h-4 -translate-y-1/2 rounded-r-md bg-gradient-to-b from-zinc-400 via-zinc-500 to-zinc-700" />
                <div className="relative z-10 flex items-center gap-[2px] pl-1">
                  {result.plates.length === 0 ? (
                    <span className="ml-4 rounded bg-black/70 px-2 py-1 text-[11px] font-medium text-ink-muted">
                      Nur {barWeightKg} kg Stange
                    </span>
                  ) : (
                    result.plates.map((plate, idx) => (
                      <div
                        key={`${plate.weightKg}-${idx}`}
                        style={{
                          height: `${plate.heightPx}px`,
                          width: `${plate.widthPx}px`,
                          backgroundColor: plate.fill,
                          borderColor: plate.stroke,
                          color: plate.textColor,
                        }}
                        className="flex shrink-0 items-center justify-center rounded-[4px] border text-[9px] font-extrabold shadow-sm"
                        title={`${plate.label} kg`}
                      >
                        <span className="-rotate-90 whitespace-nowrap leading-none">
                          {plate.label}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Aufzählung pro Seite */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
            {result.grouped.length === 0 ? (
              <span className="text-xs text-ink-muted">
                Keine Scheiben nötig (nur {barWeightKg} kg Stange)
              </span>
            ) : (
              result.grouped.map(({ plate, count }) => (
                <span
                  key={plate.weightKg}
                  className="inline-flex items-center gap-1.5 rounded-[9px] bg-[#1E1E24] px-2.5 py-1 font-mono text-xs font-semibold text-white tabular-nums"
                >
                  <span
                    style={{ backgroundColor: plate.fill }}
                    className="h-2.5 w-2.5 rounded-full"
                  />
                  <span>
                    {count}× {plate.label} kg
                  </span>
                </span>
              ))
            )}
          </div>

          {Math.abs(result.remainderKg) >= 0.1 && (
            <p className="mt-2 text-center text-[11px] text-score-2">
              Nächstes steckbares Gewicht: {formatDecimalDe(result.achievedTotalKg, 1)} kg (Rest {formatDecimalDe(result.remainderKg, 2)} kg)
            </p>
          )}
        </div>

        {/* Fußzeile */}
        <div className="mt-3.5 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] flex-1 rounded-[14px] border border-white/10 bg-[#232328] text-xs font-semibold text-ink-secondary hover:text-white"
          >
            Schließen
          </button>
          {onApplyWeight && (
            <button
              type="button"
              onClick={() => {
                onApplyWeight(result.achievedTotalKg);
                onClose();
              }}
              className="flex min-h-[46px] flex-[1.5] items-center justify-center gap-1.5 rounded-[14px] bg-accent px-4 text-xs font-bold text-white"
            >
              <Check size={15} strokeWidth={2.5} />
              <span>
                {formatDecimalDe(result.achievedTotalKg, 1)} kg übernehmen
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
