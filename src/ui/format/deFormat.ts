/**
 * Zentrale deutsche Zahlen- und Zeitformatierung (Regel 3: Dezimalkomma, TT.MM.JJJJ).
 */
export function formatDecimalDe(value: number, maxFractionDigits = 1): string {
  return value.toLocaleString('de-DE', {
    minimumFractionDigits: maxFractionDigits > 0 && !Number.isInteger(value) ? 1 : 0,
    maximumFractionDigits: maxFractionDigits,
  });
}

export function formatWeightDe(value: number): string {
  return value.toLocaleString('de-DE', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

export function formatIntegerDe(value: number): string {
  return Math.round(value).toLocaleString('de-DE');
}

export function formatRestClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatIsoDateDe(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return isoDate;
  }
  const [year, month, day] = parts;
  return `${String(day).padStart(2, '0')}.${String(month).padStart(2, '0')}.${year}`;
}

export function formatIsoDateShortDe(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return isoDate;
  }
  const [, month, day] = parts;
  return `${String(day).padStart(2, '0')}.${String(month).padStart(2, '0')}.`;
}

const WEEKDAYS_SHORT_DE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'] as const;
const WEEKDAYS_LONG_DE = [
  'Sonntag',
  'Montag',
  'Dienstag',
  'Mittwoch',
  'Donnerstag',
  'Freitag',
  'Samstag',
] as const;

export function formatWeekdayShortDe(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return '';
  const dt = new Date(Date.UTC(y, m - 1, d));
  return WEEKDAYS_SHORT_DE[dt.getUTCDay()] ?? '';
}

export function formatWeekdayLongDe(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return '';
  const dt = new Date(Date.UTC(y, m - 1, d));
  return WEEKDAYS_LONG_DE[dt.getUTCDay()] ?? '';
}

export function formatDurationMinutesHhMm(totalMinutes: number | null): string {
  if (totalMinutes === null || !Number.isFinite(totalMinutes) || totalMinutes < 0) {
    return '–';
  }
  const rounded = Math.round(totalMinutes);
  const hh = Math.floor(rounded / 60);
  const mm = rounded % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function parseDeNumberInput(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (!normalized) return null;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

