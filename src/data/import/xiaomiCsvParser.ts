import { BlobReader, TextWriter, ZipReader } from '@zip.js/zip.js';

export interface XiaomiSleepExtraInfo {
  hrvMedian: number | null;
  minHrv: number | null;
  maxHrv: number | null;
  hrvLowerQuantile: number | null;
  hrvUpperQuantile: number | null;
  deepMinutes: number | null;
  lightMinutes: number | null;
  remMinutes: number | null;
  sleepEfficiency: number | null;
  avgHr: number | null;
  avgSpo2: number | null;
}

export interface ParsedSleepNight {
  logDate: string; // Aufwach-Datum lokal YYYY-MM-DD
  measuredAtIso: string; // lokaler ISO-Zeitstempel von wake_up_time (für Duplikatschutz)
  sourceTimeUnix: number;
  durationMinutes: number; // Value.duration (NICHT sleep_duration!)
  bedtimeHhMm: string | null;
  waketimeHhMm: string | null;
  avgHrvMs: number | null; // Value.avg_hrv (5..250 ms) oder null bei älterem Band
  timezoneQuarterHours: number | null;
  extra: XiaomiSleepExtraInfo;
}

export interface ParsedRestingHrDay {
  logDate: string; // UTC-Datum von date_time YYYY-MM-DD
  sourceTimeUnix: number;
  bpm: number;
}

export interface XiaomiParsedDay {
  logDate: string;
  sleep: ParsedSleepNight | null;
  restingHr: ParsedRestingHrDay | null;
  steps: number | null;
}

export interface XiaomiParseIssue {
  lineNumber: number;
  key: string;
  logDate: string | null;
  reason: string;
}

export interface XiaomiParsedDataset {
  fileName: string;
  days: XiaomiParsedDay[];
  dateFrom: string | null;
  dateTo: string | null;
  rowsTotal: number;
  rowsRelevant: number;
  rowsIgnoredOtherKeys: number;
  rowsDuplicateInFile: number;
  rowsRejected: number;
  nightsFound: number;
  nightsWithHrv: number;
  restingHrDaysFound: number;
  stepsDaysFound: number;
  napsSkipped: number;
  incompleteNights: number;
  issues: XiaomiParseIssue[];
}

export const XIAOMI_FITNESS_DATA_SUFFIX = '_hlth_center_fitness_data.csv';

/**
 * Erkennt die relevante Xiaomi-CSV über ihre Endung (SPEC 3.8).
 * Akzeptiert zusätzlich pseudonymisierte Beispieldateien mit Namensmuster
 * „*hlth_center_fitness_data*.csv“.
 */
export function isXiaomiFitnessCsvName(fileName: string): boolean {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith(XIAOMI_FITNESS_DATA_SUFFIX)) return true;
  return /hlth_center_fitness_data[^/\\]*\.csv$/i.test(lower);
}

/**
 * Robuster zeilenweiser RFC-4180 CSV-Parser mit Anführungszeichen- & Escape-Unterstützung ("").
 * Verwendet KEIN line.split(","), da die Value-Spalte JSON mit Kommas enthält.
 */
export function parseCsvLine(line: string): string[] {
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
    } else if (ch === ',') {
      fields.push(current);
      current = '';
    } else {
      current += ch;
    }
  }

  fields.push(current);
  return fields;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Wandelt einen Unix-Sekunden-Zeitstempel anhand des Xiaomi-Feldes `timezone`
 * (in Viertelstunden, z. B. 4 = UTC+1, 8 = UTC+2) in lokale Zeit um.
 * Fehlt `timezone`, wird Europe/Berlin verwendet (SPEC 3.8).
 */
export function formatUnixWithTimezone(
  unixSeconds: number,
  timezoneQuarterHours: number | null | undefined
): { dateIso: string; clockHhMm: string; isoLocal: string } {
  if (
    timezoneQuarterHours !== null &&
    timezoneQuarterHours !== undefined &&
    Number.isFinite(timezoneQuarterHours)
  ) {
    const shiftedMs = (unixSeconds + timezoneQuarterHours * 15 * 60) * 1000;
    const dt = new Date(shiftedMs);
    const y = dt.getUTCFullYear();
    const m = pad2(dt.getUTCMonth() + 1);
    const d = pad2(dt.getUTCDate());
    const hh = pad2(dt.getUTCHours());
    const mm = pad2(dt.getUTCMinutes());
    const ss = pad2(dt.getUTCSeconds());
    return {
      dateIso: `${y}-${m}-${d}`,
      clockHhMm: `${hh}:${mm}`,
      isoLocal: `${y}-${m}-${d}T${hh}:${mm}:${ss}`,
    };
  }

  // Fallback: Europe/Berlin
  const dt = new Date(unixSeconds * 1000);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(dt);

  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? '00';
  const y = get('year');
  const m = get('month');
  const d = get('day');
  const hh = get('hour') === '24' ? '00' : get('hour');
  const mm = get('minute');
  const ss = get('second');
  return {
    dateIso: `${y}-${m}-${d}`,
    clockHhMm: `${hh}:${mm}`,
    isoLocal: `${y}-${m}-${d}T${hh}:${mm}:${ss}`,
  };
}

/**
 * SPEC 3.8: Für `resting_heart_rate` ist das Datum = `date_time` als UTC-Datum (00:00 UTC).
 */
export function formatUnixAsUtcDate(unixSeconds: number): string {
  const dt = new Date(unixSeconds * 1000);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(
    dt.getUTCDate()
  )}`;
}

function asFiniteNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/**
 * Zeilenweiser Streaming-Parser für Xiaomi Mi Fitness `..._hlth_center_fitness_data.csv` (> 12 MB).
 * Verarbeitet ausschließlich `sleep` und `resting_heart_rate`, alle anderen Keys werden vor JSON.parse übersprungen.
 */
export class XiaomiFitnessStreamParser {
  private readonly fileName: string;
  private lineNumber = 0;
  private headerValidated = false;
  private keyColIdx = 2;
  private timeColIdx = 3;
  private valueColIdx = 4;

  private rowsTotal = 0;
  private rowsRelevant = 0;
  private rowsIgnoredOtherKeys = 0;
  private rowsDuplicateInFile = 0;
  private rowsRejected = 0;
  private napsSkipped = 0;
  private incompleteNights = 0;

  private readonly seenTimeKey = new Set<string>();
  private readonly sleepByDate = new Map<string, ParsedSleepNight>();
  private readonly rhrByDate = new Map<string, ParsedRestingHrDay>();
  private readonly stepsByDate = new Map<string, number>();
  private readonly issues: XiaomiParseIssue[] = [];

  constructor(fileName: string) {
    this.fileName = fileName;
  }

  processLine(rawLine: string): void {
    const cleanLine = rawLine.replace(/\r$/, '');
    if (!cleanLine.trim()) return;
    this.lineNumber += 1;

    // Erste Zeile = Kopfzeile prüfen (Uid,Sid,Key,Time,Value,UpdateTime)
    if (!this.headerValidated) {
      const firstLine = cleanLine.replace(/^\uFEFF/, '');
      const headerCols = parseCsvLine(firstLine).map((c) => c.trim().toLowerCase());
      const keyIdx = headerCols.indexOf('key');
      const timeIdx = headerCols.indexOf('time');
      const valIdx = headerCols.indexOf('value');
      if (keyIdx !== -1 && timeIdx !== -1 && valIdx !== -1) {
        this.keyColIdx = keyIdx;
        this.timeColIdx = timeIdx;
        this.valueColIdx = valIdx;
        this.headerValidated = true;
        return;
      }
      // Falls Datei ohne Header beginnt, Standard-Spalten nutzen und Zeile parsen
      this.headerValidated = true;
    }

    this.rowsTotal += 1;

    // Schneller Vorfilter ohne vollständiges JSON-Parsing für nicht relevante Keys
    const cols = parseCsvLine(cleanLine);
    const key = (cols[this.keyColIdx] ?? '').trim();
    if (key !== 'sleep' && key !== 'resting_heart_rate' && key !== 'steps') {
      this.rowsIgnoredOtherKeys += 1;
      return;
    }

    this.rowsRelevant += 1;
    const rawTime = (cols[this.timeColIdx] ?? '').trim();
    const rawValue = cols[this.valueColIdx] ?? '';
    const dedupKey = `${rawTime}::${key}`;

    if (this.seenTimeKey.has(dedupKey)) {
      this.rowsDuplicateInFile += 1;
      return;
    }
    this.seenTimeKey.add(dedupKey);

    let payload: Record<string, unknown>;
    try {
      const parsed = JSON.parse(rawValue) as unknown;
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Value ist kein JSON-Objekt');
      }
      payload = parsed as Record<string, unknown>;
    } catch {
      this.rowsRejected += 1;
      this.issues.push({
        lineNumber: this.lineNumber,
        key,
        logDate: null,
        reason: 'Ungültiges JSON in Spalte Value',
      });
      return;
    }

    const rowTimeUnix = asFiniteNumber(rawTime);

    if (key === 'resting_heart_rate') {
      this.handleRestingHeartRate(payload, rowTimeUnix);
    } else if (key === 'sleep') {
      this.handleSleep(payload, rowTimeUnix);
    } else if (key === 'steps') {
      this.handleSteps(payload, rowTimeUnix);
    }
  }

  private handleSteps(
    payload: Record<string, unknown>,
    rowTimeUnix: number | null
  ): void {
    const count = asFiniteNumber(payload.steps);
    const timeUnix = asFiniteNumber(payload.time) ?? rowTimeUnix;
    if (count === null || timeUnix === null || count < 0 || count > 200_000) {
      this.rowsRejected += 1;
      this.issues.push({
        lineNumber: this.lineNumber,
        key: 'steps',
        logDate: null,
        reason: `Unplausible Schrittzahl (${String(payload.steps ?? 'leer')})`,
      });
      return;
    }

    const tzQuarter = asFiniteNumber(payload.timezone);
    const local = formatUnixWithTimezone(timeUnix, tzQuarter);
    const prev = this.stepsByDate.get(local.dateIso) ?? 0;
    this.stepsByDate.set(local.dateIso, prev + Math.round(count));
  }

  private handleRestingHeartRate(
    payload: Record<string, unknown>,
    rowTimeUnix: number | null
  ): void {
    const bpm = asFiniteNumber(payload.bpm);
    const dateTimeUnix = asFiniteNumber(payload.date_time) ?? rowTimeUnix;

    if (bpm === null || dateTimeUnix === null || bpm < 25 || bpm > 220) {
      this.rowsRejected += 1;
      this.issues.push({
        lineNumber: this.lineNumber,
        key: 'resting_heart_rate',
        logDate: dateTimeUnix !== null ? formatUnixAsUtcDate(dateTimeUnix) : null,
        reason: `Unplausibler Ruhepuls (${String(payload.bpm ?? 'leer')})`,
      });
      return;
    }

    const logDate = formatUnixAsUtcDate(dateTimeUnix);
    const existing = this.rhrByDate.get(logDate);
    if (!existing || dateTimeUnix >= existing.sourceTimeUnix) {
      this.rhrByDate.set(logDate, {
        logDate,
        sourceTimeUnix: dateTimeUnix,
        bpm: Math.round(bpm),
      });
    }
  }

  private handleSleep(
    payload: Record<string, unknown>,
    rowTimeUnix: number | null
  ): void {
    const tzQuarter = asFiniteNumber(payload.timezone);
    const wakeUnix =
      asFiniteNumber(payload.wake_up_time) ??
      asFiniteNumber(payload.device_wake_up_time) ??
      rowTimeUnix;
    const bedUnix =
      asFiniteNumber(payload.bedtime) ?? asFiniteNumber(payload.device_bedtime);

    // SPEC 3.8: Unbedingt `duration` verwenden, NICHT `sleep_duration`!
    const durationMin = asFiniteNumber(payload.duration);

    const wakeLocal =
      wakeUnix !== null ? formatUnixWithTimezone(wakeUnix, tzQuarter) : null;
    const bedLocal =
      bedUnix !== null ? formatUnixWithTimezone(bedUnix, tzQuarter) : null;

    if (payload.is_uncomplete === true) {
      this.rowsRejected += 1;
      this.incompleteNights += 1;
      this.issues.push({
        lineNumber: this.lineNumber,
        key: 'sleep',
        logDate: wakeLocal?.dateIso ?? null,
        reason: 'Nacht als unvollständig markiert (is_uncomplete = true) – nicht übernommen',
      });
      return;
    }

    if (!wakeLocal || durationMin === null || durationMin <= 0) {
      this.rowsRejected += 1;
      this.issues.push({
        lineNumber: this.lineNumber,
        key: 'sleep',
        logDate: wakeLocal?.dateIso ?? null,
        reason: 'Fehlende Aufwachzeit oder ungültige Schlafdauer (duration)',
      });
      return;
    }

    // HRV-Plausibilitätsfilter 5–250 ms (SPEC 3.8)
    const rawHrv = asFiniteNumber(payload.avg_hrv);
    let avgHrvMs: number | null = null;
    if (rawHrv !== null) {
      if (rawHrv >= 5 && rawHrv <= 250) {
        avgHrvMs = Number(rawHrv.toFixed(1));
      } else {
        this.issues.push({
          lineNumber: this.lineNumber,
          key: 'sleep',
          logDate: wakeLocal.dateIso,
          reason: `HRV ${rawHrv} ms außerhalb Plausibilitätsbereich (5–250 ms) – HRV ignoriert`,
        });
      }
    }

    const candidate: ParsedSleepNight = {
      logDate: wakeLocal.dateIso,
      measuredAtIso: wakeLocal.isoLocal,
      sourceTimeUnix: wakeUnix ?? rowTimeUnix ?? 0,
      durationMinutes: Math.round(durationMin),
      bedtimeHhMm: bedLocal?.clockHhMm ?? null,
      waketimeHhMm: wakeLocal.clockHhMm,
      avgHrvMs,
      timezoneQuarterHours: tzQuarter,
      extra: {
        hrvMedian: asFiniteNumber(payload.hrv_median),
        minHrv: asFiniteNumber(payload.min_hrv),
        maxHrv: asFiniteNumber(payload.max_hrv),
        hrvLowerQuantile: asFiniteNumber(payload.hrv_lower_quantile),
        hrvUpperQuantile: asFiniteNumber(payload.hrv_upper_quantile),
        deepMinutes: asFiniteNumber(payload.sleep_deep_duration),
        lightMinutes: asFiniteNumber(payload.sleep_light_duration),
        remMinutes: asFiniteNumber(payload.sleep_rem_duration),
        sleepEfficiency: asFiniteNumber(payload.sleep_efficiency),
        avgHr: asFiniteNumber(payload.avg_hr),
        avgSpo2: asFiniteNumber(payload.avg_spo2),
      },
    };

    // SPEC 3.8: Hauptschlaf = längste `duration` pro Aufwach-Datum; HRV nur aus Hauptschlaf
    const existing = this.sleepByDate.get(candidate.logDate);
    if (!existing) {
      this.sleepByDate.set(candidate.logDate, candidate);
    } else if (candidate.durationMinutes > existing.durationMinutes) {
      this.napsSkipped += 1;
      this.sleepByDate.set(candidate.logDate, candidate);
    } else {
      this.napsSkipped += 1;
    }
  }

  finalize(): XiaomiParsedDataset {
    const allDates = Array.from(
      new Set([
        ...this.sleepByDate.keys(),
        ...this.rhrByDate.keys(),
        ...this.stepsByDate.keys(),
      ])
    ).sort();

    const days: XiaomiParsedDay[] = allDates.map((logDate) => ({
      logDate,
      sleep: this.sleepByDate.get(logDate) ?? null,
      restingHr: this.rhrByDate.get(logDate) ?? null,
      steps: this.stepsByDate.get(logDate) ?? null,
    }));

    const nightsFound = this.sleepByDate.size;
    let nightsWithHrv = 0;
    for (const n of this.sleepByDate.values()) {
      if (n.avgHrvMs !== null) nightsWithHrv += 1;
    }

    return {
      fileName: this.fileName,
      days,
      dateFrom: allDates[0] ?? null,
      dateTo: allDates[allDates.length - 1] ?? null,
      rowsTotal: this.rowsTotal,
      rowsRelevant: this.rowsRelevant,
      rowsIgnoredOtherKeys: this.rowsIgnoredOtherKeys,
      rowsDuplicateInFile: this.rowsDuplicateInFile,
      rowsRejected: this.rowsRejected,
      nightsFound,
      nightsWithHrv,
      restingHrDaysFound: this.rhrByDate.size,
      stepsDaysFound: this.stepsByDate.size,
      napsSkipped: this.napsSkipped,
      incompleteNights: this.incompleteNights,
      issues: this.issues,
    };
  }
}

/**
 * Parst einen Text-Inhalt zeilenweise (für Unit-Tests und kleinere Dateien).
 */
export function parseXiaomiCsvText(
  csvText: string,
  fileName: string
): XiaomiParsedDataset {
  const parser = new XiaomiFitnessStreamParser(fileName);
  let start = 0;
  for (let i = 0; i < csvText.length; i += 1) {
    if (csvText.charCodeAt(i) === 10) {
      parser.processLine(csvText.slice(start, i));
      start = i + 1;
    }
  }
  if (start < csvText.length) {
    parser.processLine(csvText.slice(start));
  }
  return parser.finalize();
}

/**
 * Echter Chunk-Stream für große CSV-Dateien (> 12 MB / > 100.000 Zeilen) ohne Voll-Buffering.
 */
export async function parseXiaomiCsvStream(
  stream: ReadableStream<Uint8Array>,
  fileName: string,
  onProgress?: (rowsProcessed: number) => void
): Promise<XiaomiParsedDataset> {
  const parser = new XiaomiFitnessStreamParser(fileName);
  const reader = stream.getReader();
  const decoder = new TextDecoder('utf-8');
  let remainder = '';
  let linesRead = 0;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      remainder += decoder.decode(value, { stream: true });

      let newlineIdx = remainder.indexOf('\n');
      while (newlineIdx !== -1) {
        parser.processLine(remainder.slice(0, newlineIdx));
        remainder = remainder.slice(newlineIdx + 1);
        linesRead += 1;
        if (onProgress && linesRead % 5000 === 0) {
          onProgress(linesRead);
        }
        newlineIdx = remainder.indexOf('\n');
      }
    }

    remainder += decoder.decode();
    if (remainder.trim().length > 0) {
      parser.processLine(remainder);
    }
  } finally {
    reader.releaseLock();
  }

  return parser.finalize();
}

export interface ZipInspectionResult {
  matchedEntryName: string;
  encrypted: boolean;
}

/**
 * Sucht in einer Xiaomi-ZIP-Datei nach dem Eintrag mit Endung `_hlth_center_fitness_data.csv`
 * und prüft, ob ein Passwort (AES) benötigt wird.
 */
export async function inspectXiaomiZip(blob: Blob): Promise<ZipInspectionResult> {
  const zipReader = new ZipReader(new BlobReader(blob));
  try {
    const entries = await zipReader.getEntries();
    const match = entries.find(
      (entry) => !entry.directory && isXiaomiFitnessCsvName(entry.filename)
    );
    if (!match) {
      throw new Error(
        'Keine passende Datei mit Endung „_hlth_center_fitness_data.csv“ im ZIP-Archiv gefunden.'
      );
    }
    return {
      matchedEntryName: match.filename,
      encrypted: Boolean(match.encrypted),
    };
  } finally {
    await zipReader.close();
  }
}

/**
 * Entschlüsselt (falls AES-geschützt) den passenden CSV-Eintrag aus dem Xiaomi-ZIP
 * und parst ihn zeilenweise – 100 % lokal im Browser.
 */
export async function parseXiaomiZipBlob(
  blob: Blob,
  password?: string
): Promise<XiaomiParsedDataset> {
  const zipReader = new ZipReader(new BlobReader(blob));
  try {
    const entries = await zipReader.getEntries();
    const match = entries.find(
      (entry) => !entry.directory && isXiaomiFitnessCsvName(entry.filename)
    );
    if (!match || !('getData' in match) || typeof match.getData !== 'function') {
      throw new Error(
        'Keine Datei mit Endung „_hlth_center_fitness_data.csv“ im ZIP gefunden.'
      );
    }

    try {
      const csvText = await match.getData(new TextWriter(), {
        password: password || undefined,
      });
      return parseXiaomiCsvText(csvText, match.filename);
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (
        msg.includes('password') ||
        msg.includes('encrypted') ||
        msg.includes('invalid')
      ) {
        throw new Error(
          'ZIP-Passwort fehlt oder ist ungültig. Bitte das AES-Passwort aus dem Xiaomi-Download prüfen.'
        );
      }
      throw err;
    }
  } finally {
    await zipReader.close();
  }
}
