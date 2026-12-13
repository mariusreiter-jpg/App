import { BlobReader, TextWriter, ZipReader } from '@zip.js/zip.js';

export interface GarminParsedDay {
  logDate: string; // YYYY-MM-DD (lokales Kalenderdatum)
  steps: number | null;
  sleepDurationMinutes: number | null;
  bedtime: string | null; // HH:MM
  waketime: string | null; // HH:MM
  restingHrBpm: number | null;
  hrvMs: number | null;
  bodyweightKg: number | null;
  weighInTime: string | null; // HH:MM
}

export interface GarminParseIssue {
  fileName: string;
  lineNumber: number | null;
  logDate: string | null;
  reason: string;
}

export interface GarminParsedDataset {
  fileName: string;
  detectedFiles: string[];
  days: GarminParsedDay[];
  dateFrom: string | null;
  dateTo: string | null;
  rowsTotal: number;
  rowsRejected: number;
  stepsDaysFound: number;
  sleepDaysFound: number;
  restingHrDaysFound: number;
  hrvDaysFound: number;
  weightDaysFound: number;
  issues: GarminParseIssue[];
}

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  januar: 1,
  january: 1,
  feb: 2,
  februar: 2,
  february: 2,
  mar: 3,
  mär: 3,
  mrz: 3,
  märz: 3,
  maerz: 3,
  march: 3,
  apr: 4,
  april: 4,
  mai: 5,
  may: 5,
  jun: 6,
  juni: 6,
  june: 6,
  jul: 7,
  juli: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oct: 10,
  oktober: 10,
  october: 10,
  nov: 11,
  november: 11,
  dez: 12,
  dec: 12,
  dezember: 12,
  december: 12,
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 2005 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

function toIsoDate(year: number, month: number, day: number): string | null {
  if (!isValidCalendarDate(year, month, day)) return null;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function inferYearForMonthDay(
  month: number,
  day: number,
  referenceDate: Date
): number {
  const refYear = referenceDate.getFullYear();
  const candidate = new Date(refYear, month - 1, day);
  // Falls das Datum mehr als 14 Tage in der Zukunft liegt, gehört es ins Vorjahr
  const diffDays =
    (candidate.getTime() - referenceDate.getTime()) / (1000 * 60 * 60 * 24);
  return diffDays > 14 ? refYear - 1 : refYear;
}

/**
 * Parst alle gängigen Garmin-Connect-Datumsformate (DE & EN, mit oder ohne Jahr).
 */
export function parseGarminDate(
  raw: unknown,
  referenceDate: Date = new Date()
): string | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const ms = raw > 1e12 ? raw : raw > 1e9 ? raw * 1000 : null;
    if (ms === null) return null;
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return null;
    return toIsoDate(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }

  const trimmed = String(raw)
    .replace(/^\uFEFF/, '')
    .replace(/^["']+|["']+$/g, '')
    .trim();
  if (!trimmed || trimmed === '--' || trimmed === '-') return null;

  // 1. ISO YYYY-MM-DD (optional mit Uhrzeit)
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    return toIsoDate(
      Number(isoMatch[1]),
      Number(isoMatch[2]),
      Number(isoMatch[3])
    );
  }

  // 2. Deutsch DD.MM.YYYY (optional mit Uhrzeit)
  const deMatch = trimmed.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})(?:\s.*)?$/);
  if (deMatch) {
    const rawYear = Number(deMatch[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    return toIsoDate(year, Number(deMatch[2]), Number(deMatch[1]));
  }

  // 3. Slash-Format YYYY/MM/DD oder DD/MM/YYYY
  const slashIso = trimmed.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})(?:\s.*)?$/);
  if (slashIso) {
    return toIsoDate(
      Number(slashIso[1]),
      Number(slashIso[2]),
      Number(slashIso[3])
    );
  }
  const slashDmy = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s.*)?$/);
  if (slashDmy) {
    const a = Number(slashDmy[1]);
    const b = Number(slashDmy[2]);
    const year = Number(slashDmy[3]);
    if (a > 12) return toIsoDate(year, b, a);
    if (b > 12) return toIsoDate(year, a, b);
    return toIsoDate(year, b, a);
  }

  // 4. „2. Dez. 2026“, „2. Dez.“, „02 Dez 2026“, „2 Dec“
  const dayMonthMatch = trimmed.match(
    /^(\d{1,2})\.?\s+([A-Za-zÄÖÜäöü]+)\.?(?:,?\s+(\d{4}))?$/
  );
  if (dayMonthMatch) {
    const day = Number(dayMonthMatch[1]);
    const monthKey = dayMonthMatch[2].toLowerCase();
    const month = MONTH_NAME_MAP[monthKey];
    if (month) {
      const year = dayMonthMatch[3]
        ? Number(dayMonthMatch[3])
        : inferYearForMonthDay(month, day, referenceDate);
      return toIsoDate(year, month, day);
    }
  }

  // 5. „Dec 2, 2026“, „Dez 2“, „Dec 02 2026“
  const monthDayMatch = trimmed.match(
    /^([A-Za-zÄÖÜäöü]+)\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?$/
  );
  if (monthDayMatch) {
    const monthKey = monthDayMatch[1].toLowerCase();
    const month = MONTH_NAME_MAP[monthKey];
    const day = Number(monthDayMatch[2]);
    if (month) {
      const year = monthDayMatch[3]
        ? Number(monthDayMatch[3])
        : inferYearForMonthDay(month, day, referenceDate);
      return toIsoDate(year, month, day);
    }
  }

  return null;
}

/**
 * Parst Integer-Werte (z. B. Schritte „13.449“, „13,449“, „13449“).
 */
export function parseGarminInteger(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? Math.round(raw) : null;
  }
  const cleaned = String(raw)
    .replace(/^\uFEFF/, '')
    .replace(/^["']+|["']+$/g, '')
    .replace(/\u00A0/g, ' ')
    .trim();
  if (!cleaned || cleaned === '--' || cleaned === '-' || cleaned === 'N/A') {
    return null;
  }

  // Einheiten am Ende entfernen (z. B. "52 bpm", "13.449 Schritte")
  const numericToken = cleaned.match(/-?[\d.,\s]+/)?.[0]?.trim();
  if (!numericToken) return null;

  const compact = numericToken.replace(/\s+/g, '');
  // Tausenderpunkte/Kommas erkennen: z. B. "13.449" oder "13,449" oder "1.234.567"
  if (/^-?\d{1,3}(?:\.\d{3})+$/.test(compact)) {
    const n = Number(compact.replace(/\./g, ''));
    return Number.isFinite(n) ? Math.round(n) : null;
  }
  if (/^-?\d{1,3}(?:,\d{3})+$/.test(compact)) {
    const n = Number(compact.replace(/,/g, ''));
    return Number.isFinite(n) ? Math.round(n) : null;
  }
  // Dezimalzahl (z. B. "52,4" oder "52.4")
  const normalized = compact.replace(',', '.');
  const n = Number(normalized);
  return Number.isFinite(n) ? Math.round(n) : null;
}

/**
 * Parst Dezimalwerte (z. B. Gewicht „104,4 kg“, „104.4“, HRV „61,5 ms“).
 */
export function parseGarminDecimal(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  const cleaned = String(raw)
    .replace(/^\uFEFF/, '')
    .replace(/^["']+|["']+$/g, '')
    .replace(/\u00A0/g, ' ')
    .trim();
  if (!cleaned || cleaned === '--' || cleaned === '-' || cleaned === 'N/A') {
    return null;
  }
  const numericToken = cleaned.match(/-?[\d.,]+/)?.[0];
  if (!numericToken) return null;

  let normalized = numericToken;
  if (normalized.includes(',') && normalized.includes('.')) {
    if (normalized.lastIndexOf(',') > normalized.lastIndexOf('.')) {
      normalized = normalized.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = normalized.replace(/,/g, '');
    }
  } else if (normalized.includes(',')) {
    if (/^-?\d{1,3}(?:,\d{3})+$/.test(normalized)) {
      normalized = normalized.replace(/,/g, '');
    } else {
      normalized = normalized.replace(',', '.');
    }
  }

  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

/**
 * Parst Schlafdauer aus Garmin-Strings („7h 42min“, „7 Std. 42 Min.“, „07:42“, Minuten oder Sekunden).
 */
export function parseGarminDurationMinutes(
  raw: unknown,
  hintSeconds = false
): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    if (raw <= 0) return null;
    const mins = hintSeconds || raw > 1440 ? Math.round(raw / 60) : Math.round(raw);
    return mins >= 30 && mins <= 1440 ? mins : null;
  }

  const s = String(raw)
    .replace(/^\uFEFF/, '')
    .replace(/^["']+|["']+$/g, '')
    .trim();
  if (!s || s === '--' || s === '-') return null;

  // Format: "7h 42min", "7 h 42 m", "7 Std. 42 Min.", "7Std 42Min"
  const hmText = s.match(
    /(\d{1,2})\s*(?:h|std\.?|stunden?)\s*(?:(\d{1,2})\s*(?:m|min\.?|minuten?))?/i
  );
  if (hmText) {
    const h = Number(hmText[1]);
    const m = hmText[2] ? Number(hmText[2]) : 0;
    const total = h * 60 + m;
    return total >= 30 && total <= 1440 ? total : null;
  }

  // Format: "07:42" oder "07:42:00"
  const colonMatch = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (colonMatch) {
    const total = Number(colonMatch[1]) * 60 + Number(colonMatch[2]);
    return total >= 30 && total <= 1440 ? total : null;
  }

  // Reine Zahl (Minuten oder Sekunden)
  const num = parseGarminDecimal(s);
  if (num !== null && num > 0) {
    const mins = hintSeconds || num > 1440 ? Math.round(num / 60) : Math.round(num);
    return mins >= 30 && mins <= 1440 ? mins : null;
  }
  return null;
}

/**
 * Extrahiert eine Uhrzeit HH:MM aus ISO-String, Epoch-ms oder 12h/24h-Text („23:15“, „11:15 PM“).
 */
export function parseGarminClockHhMm(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const ms = raw > 1e12 ? raw : raw > 1e9 ? raw * 1000 : null;
    if (ms === null) return null;
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return null;
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  const s = String(raw)
    .replace(/^\uFEFF/, '')
    .replace(/^["']+|["']+$/g, '')
    .trim();
  if (!s || s === '--' || s === '-') return null;

  // ISO-Timestamp mit Zeitzone (z. B. "2026-12-01T22:15:00.0" oder "...Z")
  const isoTs = s.match(/^\d{4}-\d{2}-\d{2}[T\s](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/);
  if (isoTs) {
    if (isoTs[3]) {
      const parsed = new Date(s);
      if (!Number.isNaN(parsed.getTime())) {
        return `${pad2(parsed.getHours())}:${pad2(parsed.getMinutes())}`;
      }
    }
    return `${isoTs[1]}:${isoTs[2]}`;
  }

  // 12-Stunden-Format "11:15 PM" / "6:50 AM"
  const ampm = s.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (ampm) {
    let h = Number(ampm[1]);
    const m = Number(ampm[2]);
    const mer = ampm[3].toUpperCase();
    if (mer === 'PM' && h < 12) h += 12;
    if (mer === 'AM' && h === 12) h = 0;
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${pad2(h)}:${pad2(m)}`;
    }
  }

  // 24-Stunden-Format "23:15"
  const hhmm = s.match(/\b(\d{1,2}):(\d{2})\b/);
  if (hhmm) {
    const h = Number(hhmm[1]);
    const m = Number(hhmm[2]);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${pad2(h)}:${pad2(m)}`;
    }
  }
  return null;
}

function normalizeGarminWeightKg(raw: unknown): number | null {
  const num = parseGarminDecimal(raw);
  if (num === null || num <= 0) return null;
  // Garmin JSON speichert Gewicht oft in Gramm (z. B. 104400 = 104,4 kg)
  const kg = num > 400 ? num / 1000 : num;
  if (kg < 25 || kg > 300) return null;
  return Number(kg.toFixed(1));
}

function ensureDay(
  map: Map<string, GarminParsedDay>,
  logDate: string
): GarminParsedDay {
  let day = map.get(logDate);
  if (!day) {
    day = {
      logDate,
      steps: null,
      sleepDurationMinutes: null,
      bedtime: null,
      waketime: null,
      restingHrBpm: null,
      hrvMs: null,
      bodyweightKg: null,
      weighInTime: null,
    };
    map.set(logDate, day);
  }
  return day;
}

function finalizeGarminDataset(
  fileName: string,
  detectedFiles: string[],
  dayMap: Map<string, GarminParsedDay>,
  rowsTotal: number,
  rowsRejected: number,
  issues: GarminParseIssue[]
): GarminParsedDataset {
  const days = Array.from(dayMap.values())
    .filter(
      (d) =>
        d.steps !== null ||
        d.sleepDurationMinutes !== null ||
        d.restingHrBpm !== null ||
        d.hrvMs !== null ||
        d.bodyweightKg !== null
    )
    .sort((a, b) => a.logDate.localeCompare(b.logDate));

  let stepsDaysFound = 0;
  let sleepDaysFound = 0;
  let restingHrDaysFound = 0;
  let hrvDaysFound = 0;
  let weightDaysFound = 0;

  for (const d of days) {
    if (d.steps !== null) stepsDaysFound += 1;
    if (d.sleepDurationMinutes !== null) sleepDaysFound += 1;
    if (d.restingHrBpm !== null) restingHrDaysFound += 1;
    if (d.hrvMs !== null) hrvDaysFound += 1;
    if (d.bodyweightKg !== null) weightDaysFound += 1;
  }

  return {
    fileName,
    detectedFiles,
    days,
    dateFrom: days.length > 0 ? days[0].logDate : null,
    dateTo: days.length > 0 ? days[days.length - 1].logDate : null,
    rowsTotal,
    rowsRejected,
    stepsDaysFound,
    sleepDaysFound,
    restingHrDaysFound,
    hrvDaysFound,
    weightDaysFound,
    issues,
  };
}

function parseDelimitedLine(line: string, delimiter: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      fields.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

function detectDelimiter(headerLine: string): string {
  const count = (ch: string) => {
    let inQuotes = false;
    let total = 0;
    for (let i = 0; i < headerLine.length; i += 1) {
      const c = headerLine[i];
      if (c === '"') inQuotes = !inQuotes;
      else if (!inQuotes && c === ch) total += 1;
    }
    return total;
  };
  const semi = count(';');
  const comma = count(',');
  const tab = count('\t');
  if (tab > comma && tab > semi) return '\t';
  if (semi > comma) return ';';
  return ',';
}

function normalizeHeader(raw: string): string {
  return raw
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[ä]/g, 'ae')
    .replace(/[ö]/g, 'oe')
    .replace(/[ü]/g, 'ue')
    .replace(/[ß]/g, 'ss')
    .replace(/\s+/g, ' ');
}

function ingestGarminJsonArrayOrObject(
  parsed: unknown,
  fileName: string,
  dayMap: Map<string, GarminParsedDay>,
  counters: { rowsTotal: number; rowsRejected: number },
  referenceDate: Date
): void {
  const records: Record<string, unknown>[] = [];

  const collectRecords = (node: unknown) => {
    if (!node) return;
    if (Array.isArray(node)) {
      for (const item of node) {
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          records.push(item as Record<string, unknown>);
        }
      }
      return;
    }
    if (typeof node === 'object') {
      const obj = node as Record<string, unknown>;
      // Garmin Wrapper-Strukturen (z. B. dailyWeightSummaries, dateWeightList, allWeightMetrics, hrvSummaries)
      const nestedArrayKeys = [
        'allWeightMetrics',
        'dateWeightList',
        'dailyWeightSummaries',
        'hrvSummaries',
        'sleepData',
        'dailySummaries',
        'userMetrics',
      ];
      let foundNested = false;
      for (const key of nestedArrayKeys) {
        if (Array.isArray(obj[key])) {
          foundNested = true;
          collectRecords(obj[key]);
        }
      }
      if (!foundNested) {
        records.push(obj);
      }
    }
  };

  collectRecords(parsed);

  const lowerFile = fileName.toLowerCase();

  for (const rec of records) {
    counters.rowsTotal += 1;
    const rawDate =
      rec.calendarDate ??
      rec.summaryDate ??
      rec.date ??
      rec.logDate ??
      rec.sleepEndTimestampLocal ??
      rec.sleepEndTimestampGMT ??
      rec.timestampGMT ??
      rec.samplePk;

    const logDate = parseGarminDate(rawDate, referenceDate);
    if (!logDate) {
      counters.rowsRejected += 1;
      continue;
    }

    let matchedAny = false;

    // 1. Schritte (UDSFile: totalSteps)
    const rawSteps = rec.totalSteps ?? rec.steps ?? rec.stepCount;
    const stepsVal = parseGarminInteger(rawSteps);
    if (stepsVal !== null && stepsVal > 0 && stepsVal <= 200000) {
      const day = ensureDay(dayMap, logDate);
      day.steps =
        day.steps === null ? stepsVal : Math.max(day.steps, stepsVal);
      matchedAny = true;
    }

    // 2. Schlaf (sleepData.json: deep/light/rem + bedtime/waketime, oder UDSFile: sleepingSeconds)
    const deepSec = parseGarminDecimal(rec.deepSleepSeconds);
    const lightSec = parseGarminDecimal(rec.lightSleepSeconds);
    const remSec = parseGarminDecimal(rec.remSleepSeconds);
    const stageSumSec =
      (deepSec ?? 0) + (lightSec ?? 0) + (remSec ?? 0);

    let sleepMins: number | null = null;
    if (stageSumSec >= 1800) {
      sleepMins = Math.round(stageSumSec / 60);
    } else if (rec.sleepTimeSeconds !== undefined) {
      sleepMins = parseGarminDurationMinutes(rec.sleepTimeSeconds, true);
    } else if (rec.sleepingSeconds !== undefined) {
      sleepMins = parseGarminDurationMinutes(rec.sleepingSeconds, true);
    }

    if (sleepMins !== null && sleepMins >= 30 && sleepMins <= 1440) {
      const day = ensureDay(dayMap, logDate);
      // Detaillierte sleepData.json-Daten überschreiben bloßes UDSFile sleepingSeconds
      const isDetailedSleep =
        stageSumSec >= 1800 ||
        lowerFile.includes('sleep') ||
        rec.sleepStartTimestampGMT !== undefined ||
        rec.sleepStartTimestampLocal !== undefined;
      if (day.sleepDurationMinutes === null || isDetailedSleep) {
        day.sleepDurationMinutes = sleepMins;
      }

      const bed = parseGarminClockHhMm(
        rec.sleepStartTimestampLocal ?? rec.sleepStartTimestampGMT
      );
      const wake = parseGarminClockHhMm(
        rec.sleepEndTimestampLocal ?? rec.sleepEndTimestampGMT
      );
      if (bed && (day.bedtime === null || isDetailedSleep)) {
        day.bedtime = bed;
      }
      if (wake && (day.waketime === null || isDetailedSleep)) {
        day.waketime = wake;
      }
      matchedAny = true;
    }

    // 3. Ruhepuls (UDSFile: restingHeartRate / currentDayRestingHeartRate)
    const rawRhr =
      rec.restingHeartRate ??
      rec.currentDayRestingHeartRate ??
      rec.lastSevenDaysAvgRestingHeartRate;
    // Bevorzuge den echten Tageswert (nicht 7-Tage-Schnitt)
    const exactRhr = parseGarminInteger(
      rec.restingHeartRate ?? rec.currentDayRestingHeartRate
    );
    const rhrVal = exactRhr ?? (rawRhr !== undefined ? null : null);
    if (rhrVal !== null && rhrVal >= 30 && rhrVal <= 130) {
      const day = ensureDay(dayMap, logDate);
      if (day.restingHrBpm === null) {
        day.restingHrBpm = rhrVal;
      }
      matchedAny = true;
    }

    // 4. HRV (Garmin HRV-Dateien: lastNightAvg / hrvSummary.lastNightAvg / hrvValue)
    const hrvSummary =
      rec.hrvSummary && typeof rec.hrvSummary === 'object'
        ? (rec.hrvSummary as Record<string, unknown>)
        : null;
    const rawHrv =
      rec.lastNightAvg ??
      hrvSummary?.lastNightAvg ??
      rec.hrvValue ??
      rec.overnightAvgHrv;
    const hrvVal = parseGarminDecimal(rawHrv);
    if (hrvVal !== null && hrvVal >= 5 && hrvVal <= 250) {
      const day = ensureDay(dayMap, logDate);
      day.hrvMs = Number(hrvVal.toFixed(1));
      matchedAny = true;
    }

    // 5. Körpergewicht (userBiometrics / weight JSON: weight in Gramm oder kg)
    const rawWeight = rec.weight ?? rec.bodyWeight ?? rec.weightKg;
    const weightKg = normalizeGarminWeightKg(rawWeight);
    if (weightKg !== null) {
      const day = ensureDay(dayMap, logDate);
      const weighTime = parseGarminClockHhMm(
        rec.timestampGMT ?? rec.date ?? rec.measurementTime
      );
      // Morgendliche Messung bevorzugen (früheste Zeit des Tages)
      if (
        day.bodyweightKg === null ||
        (weighTime && day.weighInTime && weighTime < day.weighInTime)
      ) {
        day.bodyweightKg = weightKg;
        if (weighTime) day.weighInTime = weighTime;
      }
      matchedAny = true;
    }

    if (!matchedAny) {
      counters.rowsRejected += 1;
    }
  }
}

/**
 * Parst eine einzelne Garmin-Connect-JSON-Datei (z. B. UDSFile_*.json, *_sleepData.json).
 */
export function parseGarminJsonText(
  jsonText: string,
  fileName: string,
  referenceDate: Date = new Date()
): GarminParsedDataset {
  const dayMap = new Map<string, GarminParsedDay>();
  const issues: GarminParseIssue[] = [];
  const counters = { rowsTotal: 0, rowsRejected: 0 };

  try {
    const parsed: unknown = JSON.parse(jsonText.replace(/^\uFEFF/, ''));
    ingestGarminJsonArrayOrObject(
      parsed,
      fileName,
      dayMap,
      counters,
      referenceDate
    );
  } catch {
    issues.push({
      fileName,
      lineNumber: null,
      logDate: null,
      reason: 'JSON konnte nicht gelesen werden.',
    });
  }

  return finalizeGarminDataset(
    fileName,
    [fileName],
    dayMap,
    counters.rowsTotal,
    counters.rowsRejected,
    issues
  );
}

/**
 * Parst Garmin Connect Web CSV-Exporte (Schritte, Schlaf, Ruhepuls, HRV, Gewicht – DE & EN).
 */
export function parseGarminCsvText(
  csvText: string,
  fileName: string,
  referenceDate: Date = new Date()
): GarminParsedDataset {
  const dayMap = new Map<string, GarminParsedDay>();
  const issues: GarminParseIssue[] = [];
  let rowsTotal = 0;
  let rowsRejected = 0;

  const lines = csvText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  if (lines.length < 2) {
    return finalizeGarminDataset(fileName, [fileName], dayMap, 0, 0, [
      {
        fileName,
        lineNumber: 1,
        logDate: null,
        reason: 'CSV enthält keine Datenzeilen.',
      },
    ]);
  }

  const delimiter = detectDelimiter(lines[0]);
  const rawHeaders = parseDelimitedLine(lines[0], delimiter);
  const headers = rawHeaders.map(normalizeHeader);
  const lowerFile = fileName.toLowerCase();

  const findCol = (pred: (h: string, idx: number) => boolean): number =>
    headers.findIndex(pred);

  let dateCol = findCol(
    (h) =>
      h === 'datum' ||
      h === 'date' ||
      h === 'kalenderdatum' ||
      h === 'calendar date' ||
      h.includes('datum') ||
      h.includes('date') ||
      h.includes('schlafbewertung') ||
      h.includes('sleep score')
  );
  // Garmin Sleep/Steps 4-Wochen-CSV hat manchmal eine Überschrift wie "Schritte 4 Wochen" in Spalte 0
  if (dateCol < 0) {
    dateCol = 0;
  }

  let stepsCol = findCol(
    (h) =>
      h.includes('schritt') ||
      h.includes('step') ||
      h === 'ist' ||
      h === 'actual'
  );
  // Prüfen, ob "ist"/"actual" wirklich Schritte ist (nicht z. B. Gewicht/Schlaf)
  if (
    stepsCol >= 0 &&
    (headers[stepsCol] === 'ist' || headers[stepsCol] === 'actual')
  ) {
    const looksLikeWeight =
      lowerFile.includes('weight') || lowerFile.includes('gewicht');
    const looksLikeSleep =
      lowerFile.includes('sleep') || lowerFile.includes('schlaf');
    const looksLikeRhr =
      lowerFile.includes('heart') ||
      lowerFile.includes('puls') ||
      lowerFile.includes('herz');
    if (looksLikeWeight || looksLikeSleep || looksLikeRhr) {
      stepsCol = -1;
    }
  }

  const sleepCol = findCol(
    (h) =>
      h.includes('schlafdauer') ||
      h === 'dauer' ||
      h === 'duration' ||
      h.includes('sleep duration') ||
      h.includes('gesamtschlaf') ||
      h.includes('total sleep')
  );
  const bedtimeCol = findCol(
    (h) =>
      h.includes('schlafenszeit') ||
      h.includes('einschlaf') ||
      h.includes('bedtime') ||
      h.includes('bed time')
  );
  const waketimeCol = findCol(
    (h) =>
      h.includes('aufwach') ||
      h.includes('weckzeit') ||
      h.includes('wake time') ||
      h.includes('waketime')
  );
  const rhrCol = findCol(
    (h) =>
      h.includes('ruhepuls') ||
      h.includes('ruheherzfrequenz') ||
      h.includes('resting heart') ||
      h === 'rhr'
  );
  const hrvCol = findCol((h) => h.includes('hrv') || h.includes('hfv'));
  const weightCol = findCol(
    (h) =>
      h.includes('gewicht') ||
      h.includes('weight') ||
      h.includes('koerpergewicht')
  );
  const timeCol = findCol(
    (h) => h === 'zeit' || h === 'time' || h.includes('wiegezeit')
  );

  // Wenn eine 2-Spalten-Schritte-CSV eine unübliche Überschrift in Spalte 1 hat
  if (
    stepsCol < 0 &&
    sleepCol < 0 &&
    rhrCol < 0 &&
    hrvCol < 0 &&
    weightCol < 0 &&
    headers.length >= 2 &&
    (lowerFile.includes('step') || lowerFile.includes('schritt'))
  ) {
    stepsCol = 1;
  }

  for (let i = 1; i < lines.length; i += 1) {
    const cols = parseDelimitedLine(lines[i], delimiter);
    if (cols.every((c) => !c.trim())) continue;
    rowsTotal += 1;

    const logDate = parseGarminDate(cols[dateCol], referenceDate);
    if (!logDate) {
      rowsRejected += 1;
      continue;
    }

    let matchedAny = false;

    if (stepsCol >= 0 && cols[stepsCol] !== undefined) {
      const stepsVal = parseGarminInteger(cols[stepsCol]);
      if (stepsVal !== null && stepsVal > 0 && stepsVal <= 200000) {
        const day = ensureDay(dayMap, logDate);
        day.steps = stepsVal;
        matchedAny = true;
      }
    }

    if (sleepCol >= 0 && cols[sleepCol] !== undefined) {
      const hintSeconds = headers[sleepCol].includes('sek') || headers[sleepCol].includes('sec');
      const mins = parseGarminDurationMinutes(cols[sleepCol], hintSeconds);
      if (mins !== null) {
        const day = ensureDay(dayMap, logDate);
        day.sleepDurationMinutes = mins;
        matchedAny = true;
      }
    }

    if (bedtimeCol >= 0 && cols[bedtimeCol] !== undefined) {
      const bed = parseGarminClockHhMm(cols[bedtimeCol]);
      if (bed) {
        const day = ensureDay(dayMap, logDate);
        day.bedtime = bed;
        matchedAny = true;
      }
    }

    if (waketimeCol >= 0 && cols[waketimeCol] !== undefined) {
      const wake = parseGarminClockHhMm(cols[waketimeCol]);
      if (wake) {
        const day = ensureDay(dayMap, logDate);
        day.waketime = wake;
        matchedAny = true;
      }
    }

    if (rhrCol >= 0 && cols[rhrCol] !== undefined) {
      const rhr = parseGarminInteger(cols[rhrCol]);
      if (rhr !== null && rhr >= 30 && rhr <= 130) {
        const day = ensureDay(dayMap, logDate);
        day.restingHrBpm = rhr;
        matchedAny = true;
      }
    }

    if (hrvCol >= 0 && cols[hrvCol] !== undefined) {
      const hrv = parseGarminDecimal(cols[hrvCol]);
      if (hrv !== null && hrv >= 5 && hrv <= 250) {
        const day = ensureDay(dayMap, logDate);
        day.hrvMs = Number(hrv.toFixed(1));
        matchedAny = true;
      }
    }

    if (weightCol >= 0 && cols[weightCol] !== undefined) {
      const weightKg = normalizeGarminWeightKg(cols[weightCol]);
      if (weightKg !== null) {
        const day = ensureDay(dayMap, logDate);
        day.bodyweightKg = weightKg;
        if (timeCol >= 0 && cols[timeCol]) {
          const wt = parseGarminClockHhMm(cols[timeCol]);
          if (wt) day.weighInTime = wt;
        }
        matchedAny = true;
      }
    }

    if (!matchedAny) {
      rowsRejected += 1;
    }
  }

  if (dayMap.size === 0) {
    issues.push({
      fileName,
      lineNumber: 1,
      logDate: null,
      reason:
        'Keine unterstützten Garmin-Spalten (Datum, Schritte, Schlaf, Ruhepuls, HRV oder Gewicht) erkannt.',
    });
  }

  return finalizeGarminDataset(
    fileName,
    [fileName],
    dayMap,
    rowsTotal,
    rowsRejected,
    issues
  );
}

function isRelevantGarminZipEntry(entryName: string): boolean {
  const lower = entryName.toLowerCase();
  if (lower.startsWith('__macosx/') || lower.includes('/._')) return false;
  if (lower.endsWith('.csv')) return true;
  if (!lower.endsWith('.json')) return false;

  const base = lower.split('/').pop() ?? lower;
  return (
    base.startsWith('udsfile_') ||
    base.includes('sleepdata') ||
    base.includes('sleep_') ||
    base.includes('weight') ||
    base.includes('biometric') ||
    base.includes('hrv')
  );
}

/**
 * Liest eine Garmin-Export-.zip-Datei (z. B. offizieller Garmin-Datenexport mit UDSFile_*.json & sleepData.json
 * oder gezippte Garmin-CSVs) vollständig lokal im Browser / WebView.
 */
export async function parseGarminZipBlob(
  zipBlob: Blob,
  fileName: string,
  referenceDate: Date = new Date()
): Promise<GarminParsedDataset> {
  const reader = new ZipReader(new BlobReader(zipBlob));
  const datasets: GarminParsedDataset[] = [];

  try {
    const entries = await reader.getEntries();
    const relevantEntries = entries.filter(
      (entry) => !entry.directory && isRelevantGarminZipEntry(entry.filename)
    );

    // Zuerst UDSFile (Basis), danach sleepData/HRV/Weight damit detaillierter Schlaf Vorrang hat
    relevantEntries.sort((a, b) => {
      const rank = (name: string) => {
        const l = name.toLowerCase();
        if (l.includes('udsfile_')) return 1;
        if (l.includes('sleep')) return 2;
        if (l.includes('hrv')) return 3;
        if (l.includes('weight') || l.includes('biometric')) return 4;
        return 5;
      };
      return rank(a.filename) - rank(b.filename);
    });

    for (const entry of relevantEntries) {
      if (entry.directory || !('getData' in entry) || !entry.getData) continue;
      try {
        const text = await entry.getData(new TextWriter());
        const shortName = entry.filename.split('/').pop() ?? entry.filename;
        const parsed = entry.filename.toLowerCase().endsWith('.csv')
          ? parseGarminCsvText(text, shortName, referenceDate)
          : parseGarminJsonText(text, shortName, referenceDate);
        if (parsed.days.length > 0) {
          datasets.push(parsed);
        }
      } catch {
        // einzelne defekte/geschützte Einträge im ZIP überspringen
      }
    }
  } finally {
    await reader.close();
  }

  if (datasets.length === 0) {
    throw new Error(
      'In dieser Garmin-.zip wurden keine Tagesdaten (UDSFile_*.json, *_sleepData.json oder CSV) gefunden.'
    );
  }

  return mergeGarminDatasets(datasets, fileName);
}

/**
 * Führt mehrere Garmin-Datensätze (z. B. Schritte.csv + Schlaf.csv + Ruhepuls.csv oder mehrere UDSFiles)
 * pro lokalem Kalendertag sauber zusammen.
 */
export function mergeGarminDatasets(
  datasets: ReadonlyArray<GarminParsedDataset>,
  combinedFileName: string
): GarminParsedDataset {
  const dayMap = new Map<string, GarminParsedDay>();
  const detectedFiles: string[] = [];
  const issues: GarminParseIssue[] = [];
  let rowsTotal = 0;
  let rowsRejected = 0;

  for (const ds of datasets) {
    rowsTotal += ds.rowsTotal;
    rowsRejected += ds.rowsRejected;
    issues.push(...ds.issues);
    for (const f of ds.detectedFiles) {
      if (!detectedFiles.includes(f)) detectedFiles.push(f);
    }

    for (const srcDay of ds.days) {
      const dst = ensureDay(dayMap, srcDay.logDate);
      if (srcDay.steps !== null) {
        dst.steps =
          dst.steps === null ? srcDay.steps : Math.max(dst.steps, srcDay.steps);
      }
      if (srcDay.sleepDurationMinutes !== null) {
        dst.sleepDurationMinutes = srcDay.sleepDurationMinutes;
      }
      if (srcDay.bedtime !== null) {
        dst.bedtime = srcDay.bedtime;
      }
      if (srcDay.waketime !== null) {
        dst.waketime = srcDay.waketime;
      }
      if (srcDay.restingHrBpm !== null) {
        dst.restingHrBpm = srcDay.restingHrBpm;
      }
      if (srcDay.hrvMs !== null) {
        dst.hrvMs = srcDay.hrvMs;
      }
      if (srcDay.bodyweightKg !== null) {
        dst.bodyweightKg = srcDay.bodyweightKg;
      }
      if (srcDay.weighInTime !== null) {
        dst.weighInTime = srcDay.weighInTime;
      }
    }
  }

  return finalizeGarminDataset(
    combinedFileName,
    detectedFiles,
    dayMap,
    rowsTotal,
    rowsRejected,
    issues
  );
}
