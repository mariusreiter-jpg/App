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
  /** true, wenn die exakten geräteübergreifend zusammengeführten Mi-Fitness-Tagessummen (aggregated_fitness_data) genutzt wurden */
  usedAggregatedSteps: boolean;
  issues: XiaomiParseIssue[];
}

export const XIAOMI_FITNESS_DATA_SUFFIX = '_hlth_center_fitness_data.csv';
export const XIAOMI_AGGREGATED_DATA_SUFFIX =
  '_hlth_center_aggregated_fitness_data.csv';

/**
 * Erkennt die aggregierte Mi-Fitness-CSV (`..._hlth_center_aggregated_fitness_data.csv`),
 * die die offiziellen, geräteübergreifend zusammengeführten Tagessummen (Schritte etc.) enthält.
 */
export function isXiaomiAggregatedFitnessCsvName(fileName: string): boolean {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith(XIAOMI_AGGREGATED_DATA_SUFFIX)) return true;
  return /hlth_center_aggregated_fitness_data[^/\\]*\.csv$/i.test(lower);
}

/**
 * Erkennt die Detail-Fitness-CSV (`..._hlth_center_fitness_data.csv`, inkl. HRV & Schlaf).
 * Schließt `aggregated_fitness_data` bewusst aus, damit beide Dateien sauber getrennt bleiben.
 */
export function isXiaomiFitnessCsvName(fileName: string): boolean {
  const lower = fileName.trim().toLowerCase();
  if (isXiaomiAggregatedFitnessCsvName(lower)) return false;
  if (lower.endsWith(XIAOMI_FITNESS_DATA_SUFFIX)) return true;
  return /hlth_center_fitness_data[^/\\]*\.csv$/i.test(lower);
}

export function isAnyXiaomiSupportedCsvName(fileName: string): boolean {
  return (
    isXiaomiFitnessCsvName(fileName) ||
    isXiaomiAggregatedFitnessCsvName(fileName)
  );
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
 * SPEC 3.8: Für `resting_heart_rate` und `daily_report` ist das Datum = UTC-Datum (00:00 UTC).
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

function isWearableSid(sid: string): boolean {
  // Xiaomi Smart Bands / Uhren verwenden rein numerische SIDs (z. B. 2270911537),
  // Smartphones & Tablets verwenden "hlth.gen_..."
  return /^\d+$/.test(sid.trim());
}

/**
 * Zeilenweiser Streaming-Parser für Xiaomi Mi Fitness `..._hlth_center_fitness_data.csv` (> 12 MB).
 * - Schlaf & HRV (`sleep` inkl. `avg_hrv`)
 * - Ruhepuls (`resting_heart_rate`)
 * - Schritte-Fallback (`steps`): pro Minute geräteübergreifend dedupliziert (Uhr/Band vor Smartphone),
 *   damit parallele Aufzeichnungen von Band + Handy + Tablet nicht doppelt gezählt werden.
 */
export class XiaomiFitnessStreamParser {
  private readonly fileName: string;
  private lineNumber = 0;
  private headerValidated = false;
  private sidColIdx = 1;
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

  private readonly seenRowKey = new Set<string>();
  private readonly sleepByDate = new Map<
    string,
    { night: ParsedSleepNight; isIncomplete: boolean }
  >();
  private readonly rhrByDate = new Map<string, ParsedRestingHrDay>();
  /** Pro Datum -> Minuten-Bucket -> bester Eintrag (Wearable vor Smartphone, verhindert Doppelzählung) */
  private readonly stepBucketsByDate = new Map<
    string,
    Map<number, { isWearable: boolean; steps: number }>
  >();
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
      const sidIdx = headerCols.indexOf('sid');
      const keyIdx = headerCols.indexOf('key');
      const timeIdx = headerCols.indexOf('time');
      const valIdx = headerCols.indexOf('value');
      if (keyIdx !== -1 && timeIdx !== -1 && valIdx !== -1) {
        if (sidIdx !== -1) this.sidColIdx = sidIdx;
        this.keyColIdx = keyIdx;
        this.timeColIdx = timeIdx;
        this.valueColIdx = valIdx;
        this.headerValidated = true;
        return;
      }
      this.headerValidated = true;
    }

    this.rowsTotal += 1;

    const cols = parseCsvLine(cleanLine);
    const key = (cols[this.keyColIdx] ?? '').trim();
    if (key !== 'sleep' && key !== 'resting_heart_rate' && key !== 'steps') {
      this.rowsIgnoredOtherKeys += 1;
      return;
    }

    this.rowsRelevant += 1;
    const sid = (cols[this.sidColIdx] ?? '').trim();
    const rawTime = (cols[this.timeColIdx] ?? '').trim();
    const rawValue = cols[this.valueColIdx] ?? '';
    const dedupKey = `${sid}::${rawTime}::${key}`;

    if (this.seenRowKey.has(dedupKey)) {
      this.rowsDuplicateInFile += 1;
      return;
    }
    this.seenRowKey.add(dedupKey);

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
      this.handleSteps(payload, rowTimeUnix, sid);
    }
  }

  private handleSteps(
    payload: Record<string, unknown>,
    rowTimeUnix: number | null,
    sid: string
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
    const minuteBucket = Math.floor(timeUnix / 60);
    const rounded = Math.round(count);
    const wearable = isWearableSid(sid);

    let dayBuckets = this.stepBucketsByDate.get(local.dateIso);
    if (!dayBuckets) {
      dayBuckets = new Map();
      this.stepBucketsByDate.set(local.dateIso, dayBuckets);
    }

    const existing = dayBuckets.get(minuteBucket);
    if (
      !existing ||
      (wearable && !existing.isWearable) ||
      (wearable === existing.isWearable && rounded > existing.steps)
    ) {
      dayBuckets.set(minuteBucket, { isWearable: wearable, steps: rounded });
    }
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

    const isIncomplete = payload.is_uncomplete === true;
    // Mi Fitness markiert den Schlaf des laufenden Morgens oft noch mit `is_uncomplete: true`,
    // obwohl Dauer & HRV bereits vollständig vorliegen (z. B. 334 Min. um 06:12).
    // Nur wirklich leere/kurze Fragmente (< 60 Min.) werden als unvollständig verworfen.
    if (isIncomplete && (durationMin === null || durationMin < 60)) {
      this.rowsRejected += 1;
      this.incompleteNights += 1;
      this.issues.push({
        lineNumber: this.lineNumber,
        key: 'sleep',
        logDate: wakeLocal?.dateIso ?? null,
        reason: 'Kurzes unvollständiges Schlaffragment (is_uncomplete = true) – nicht übernommen',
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

    // SPEC 3.8: Hauptschlaf = längste `duration` pro Aufwach-Datum; vollständige Nacht vor unvollständiger
    const existing = this.sleepByDate.get(candidate.logDate);
    if (!existing) {
      this.sleepByDate.set(candidate.logDate, {
        night: candidate,
        isIncomplete,
      });
    } else if (existing.isIncomplete && !isIncomplete) {
      this.napsSkipped += 1;
      this.sleepByDate.set(candidate.logDate, {
        night: candidate,
        isIncomplete: false,
      });
    } else if (!existing.isIncomplete && isIncomplete) {
      this.napsSkipped += 1;
    } else if (candidate.durationMinutes > existing.night.durationMinutes) {
      this.napsSkipped += 1;
      this.sleepByDate.set(candidate.logDate, {
        night: candidate,
        isIncomplete,
      });
    } else {
      this.napsSkipped += 1;
    }
  }

  finalize(): XiaomiParsedDataset {
    const stepsByDate = new Map<string, number>();
    for (const [dateIso, buckets] of this.stepBucketsByDate.entries()) {
      let sum = 0;
      for (const entry of buckets.values()) {
        sum += entry.steps;
      }
      stepsByDate.set(dateIso, sum);
    }

    const allDates = Array.from(
      new Set([
        ...this.sleepByDate.keys(),
        ...this.rhrByDate.keys(),
        ...stepsByDate.keys(),
      ])
    ).sort();

    const days: XiaomiParsedDay[] = allDates.map((logDate) => ({
      logDate,
      sleep: this.sleepByDate.get(logDate)?.night ?? null,
      restingHr: this.rhrByDate.get(logDate) ?? null,
      steps: stepsByDate.get(logDate) ?? null,
    }));

    const nightsFound = this.sleepByDate.size;
    let nightsWithHrv = 0;
    for (const entry of this.sleepByDate.values()) {
      if (entry.night.avgHrvMs !== null) nightsWithHrv += 1;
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
      stepsDaysFound: stepsByDate.size,
      napsSkipped: this.napsSkipped,
      incompleteNights: this.incompleteNights,
      usedAggregatedSteps: false,
      issues: this.issues,
    };
  }
}

/**
 * Zeilenweiser Streaming-Parser für Xiaomi Mi Fitness `..._hlth_center_aggregated_fitness_data.csv`.
 * Enthält unter `Tag = daily_report` + `Sid = default` die 100 % exakten, von Mi Fitness
 * geräteübergreifend (Band + Smartphone + Tablet) berechneten Tages-Gesamtwerte!
 */
export class XiaomiAggregatedFitnessStreamParser {
  private readonly fileName: string;
  private lineNumber = 0;
  private headerValidated = false;
  private sidColIdx = 1;
  private tagColIdx = 2;
  private keyColIdx = 3;
  private timeColIdx = 4;
  private valueColIdx = 5;
  private updateTimeColIdx = 6;

  private rowsTotal = 0;
  private rowsRelevant = 0;
  private rowsIgnoredOtherKeys = 0;
  private rowsRejected = 0;

  private readonly stepsByDate = new Map<
    string,
    { steps: number; isDefault: boolean; updateTime: number }
  >();
  private readonly rhrByDate = new Map<string, ParsedRestingHrDay>();
  private readonly sleepByDate = new Map<string, ParsedSleepNight>();
  private readonly issues: XiaomiParseIssue[] = [];

  constructor(fileName: string) {
    this.fileName = fileName;
  }

  processLine(rawLine: string): void {
    const cleanLine = rawLine.replace(/\r$/, '');
    if (!cleanLine.trim()) return;
    this.lineNumber += 1;

    // Kopfzeile: Uid,Sid,Tag,Key,Time,Value,UpdateTime
    if (!this.headerValidated) {
      const firstLine = cleanLine.replace(/^\uFEFF/, '');
      const headerCols = parseCsvLine(firstLine).map((c) => c.trim().toLowerCase());
      const sidIdx = headerCols.indexOf('sid');
      const tagIdx = headerCols.indexOf('tag');
      const keyIdx = headerCols.indexOf('key');
      const timeIdx = headerCols.indexOf('time');
      const valIdx = headerCols.indexOf('value');
      const updIdx = headerCols.indexOf('updatetime');
      if (tagIdx !== -1 && keyIdx !== -1 && timeIdx !== -1 && valIdx !== -1) {
        if (sidIdx !== -1) this.sidColIdx = sidIdx;
        this.tagColIdx = tagIdx;
        this.keyColIdx = keyIdx;
        this.timeColIdx = timeIdx;
        this.valueColIdx = valIdx;
        if (updIdx !== -1) this.updateTimeColIdx = updIdx;
        this.headerValidated = true;
        return;
      }
      this.headerValidated = true;
    }

    this.rowsTotal += 1;
    const cols = parseCsvLine(cleanLine);
    const tag = (cols[this.tagColIdx] ?? '').trim();
    const key = (cols[this.keyColIdx] ?? '').trim();

    if (
      tag !== 'daily_report' ||
      (key !== 'steps' && key !== 'heart_rate' && key !== 'sleep')
    ) {
      this.rowsIgnoredOtherKeys += 1;
      return;
    }

    this.rowsRelevant += 1;
    const sid = (cols[this.sidColIdx] ?? '').trim();
    const timeUnix = asFiniteNumber(cols[this.timeColIdx]);
    const updateTime = asFiniteNumber(cols[this.updateTimeColIdx]) ?? 0;
    const rawValue = cols[this.valueColIdx] ?? '';

    if (timeUnix === null) {
      this.rowsRejected += 1;
      return;
    }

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
        logDate: formatUnixAsUtcDate(timeUnix),
        reason: 'Ungültiges JSON in aggregierter Spalte Value',
      });
      return;
    }

    const logDate = formatUnixAsUtcDate(timeUnix);
    const isDefault = sid === 'default' || sid === '';

    if (key === 'steps') {
      const count = asFiniteNumber(payload.steps);
      if (count === null || count < 0 || count > 200_000) {
        this.rowsRejected += 1;
        return;
      }
      const prev = this.stepsByDate.get(logDate);
      if (
        !prev ||
        (isDefault && !prev.isDefault) ||
        (isDefault === prev.isDefault && updateTime >= prev.updateTime)
      ) {
        this.stepsByDate.set(logDate, {
          steps: Math.round(count),
          isDefault,
          updateTime,
        });
      }
    } else if (key === 'heart_rate') {
      const rhr = asFiniteNumber(payload.avg_rhr);
      if (rhr !== null && rhr >= 25 && rhr <= 220) {
        const existing = this.rhrByDate.get(logDate);
        if (!existing || isDefault) {
          this.rhrByDate.set(logDate, {
            logDate,
            sourceTimeUnix: timeUnix,
            bpm: Math.round(rhr),
          });
        }
      }
    } else if (key === 'sleep') {
      const segs = Array.isArray(payload.segment_details)
        ? (payload.segment_details as Array<Record<string, unknown>>)
        : [];
      let mainSeg: Record<string, unknown> | null = null;
      let maxSegDur = -1;
      for (const seg of segs) {
        const d = asFiniteNumber(seg.duration);
        if (d !== null && d > maxSegDur) {
          maxSegDur = d;
          mainSeg = seg;
        }
      }
      const durationMin =
        (mainSeg ? asFiniteNumber(mainSeg.duration) : null) ??
        asFiniteNumber(payload.total_duration);
      if (durationMin === null || durationMin <= 0) return;

      const segTz = mainSeg ? asFiniteNumber(mainSeg.timezone) : null;
      const bedUnix = mainSeg ? asFiniteNumber(mainSeg.bedtime) : null;
      const wakeUnix = mainSeg ? asFiniteNumber(mainSeg.wake_up_time) : null;
      const bedLocal =
        bedUnix !== null ? formatUnixWithTimezone(bedUnix, segTz) : null;
      const wakeLocal =
        wakeUnix !== null ? formatUnixWithTimezone(wakeUnix, segTz) : null;

      const candidate: ParsedSleepNight = {
        logDate,
        measuredAtIso: wakeLocal?.isoLocal ?? `${logDate}T07:00:00`,
        sourceTimeUnix: wakeUnix ?? timeUnix,
        durationMinutes: Math.round(durationMin),
        bedtimeHhMm: bedLocal?.clockHhMm ?? null,
        waketimeHhMm: wakeLocal?.clockHhMm ?? null,
        avgHrvMs: null,
        timezoneQuarterHours: segTz,
        extra: {
          hrvMedian: null,
          minHrv: null,
          maxHrv: null,
          hrvLowerQuantile: null,
          hrvUpperQuantile: null,
          deepMinutes: asFiniteNumber(payload.sleep_deep_duration),
          lightMinutes: asFiniteNumber(payload.sleep_light_duration),
          remMinutes: asFiniteNumber(payload.sleep_rem_duration),
          sleepEfficiency: null,
          avgHr: asFiniteNumber(payload.avg_hr),
          avgSpo2: asFiniteNumber(payload.avg_spo2),
        },
      };

      const existing = this.sleepByDate.get(logDate);
      if (!existing || candidate.durationMinutes > existing.durationMinutes) {
        this.sleepByDate.set(logDate, candidate);
      }
    }
  }

  finalize(): XiaomiParsedDataset {
    const allDates = Array.from(
      new Set([
        ...this.stepsByDate.keys(),
        ...this.rhrByDate.keys(),
        ...this.sleepByDate.keys(),
      ])
    ).sort();

    const days: XiaomiParsedDay[] = allDates.map((logDate) => ({
      logDate,
      sleep: this.sleepByDate.get(logDate) ?? null,
      restingHr: this.rhrByDate.get(logDate) ?? null,
      steps: this.stepsByDate.get(logDate)?.steps ?? null,
    }));

    return {
      fileName: this.fileName,
      days,
      dateFrom: allDates[0] ?? null,
      dateTo: allDates[allDates.length - 1] ?? null,
      rowsTotal: this.rowsTotal,
      rowsRelevant: this.rowsRelevant,
      rowsIgnoredOtherKeys: this.rowsIgnoredOtherKeys,
      rowsDuplicateInFile: 0,
      rowsRejected: this.rowsRejected,
      nightsFound: this.sleepByDate.size,
      nightsWithHrv: 0,
      restingHrDaysFound: this.rhrByDate.size,
      stepsDaysFound: this.stepsByDate.size,
      napsSkipped: 0,
      incompleteNights: 0,
      usedAggregatedSteps: this.stepsByDate.size > 0,
      issues: this.issues,
    };
  }
}

/**
 * Führt Detail-Daten (`hlth_center_fitness_data`, inkl. HRV & Schlaf) und
 * offizielle Mi-Fitness-Tagessummen (`hlth_center_aggregated_fitness_data`) zusammen:
 * - Schritte: Aggregierte Mi-Fitness-Tagessummen haben immer Vorrang (100 % exakt!).
 * - Schlaf & HRV: Detail-Datei hat Vorrang (enthält `avg_hrv` & Zeitzone).
 * - Ruhepuls: Detail-Datei hat Vorrang, sonst aggregierter `avg_rhr`.
 */
export function mergeXiaomiDatasets(
  rawDataset: XiaomiParsedDataset | null,
  aggregatedDataset: XiaomiParsedDataset | null,
  displayFileName?: string
): XiaomiParsedDataset {
  if (!rawDataset && !aggregatedDataset) {
    throw new Error('Keine gültige Xiaomi-Datei zum Zusammenführen vorhanden.');
  }
  if (!rawDataset && aggregatedDataset) {
    return aggregatedDataset;
  }
  if (rawDataset && !aggregatedDataset) {
    return rawDataset;
  }

  const raw = rawDataset!;
  const agg = aggregatedDataset!;

  const rawByDate = new Map(raw.days.map((d) => [d.logDate, d]));
  const aggByDate = new Map(agg.days.map((d) => [d.logDate, d]));

  const allDates = Array.from(
    new Set([...rawByDate.keys(), ...aggByDate.keys()])
  ).sort();

  let nightsFound = 0;
  let nightsWithHrv = 0;
  let restingHrDaysFound = 0;
  let stepsDaysFound = 0;

  const days: XiaomiParsedDay[] = allDates.map((logDate) => {
    const r = rawByDate.get(logDate);
    const a = aggByDate.get(logDate);

    const sleep: ParsedSleepNight | null =
      r?.sleep && a?.sleep
        ? {
            ...r.sleep,
            bedtimeHhMm: r.sleep.bedtimeHhMm ?? a.sleep.bedtimeHhMm,
            waketimeHhMm: r.sleep.waketimeHhMm ?? a.sleep.waketimeHhMm,
          }
        : r?.sleep ?? a?.sleep ?? null;
    const restingHr = r?.restingHr ?? a?.restingHr ?? null;
    // Aggregierte Mi-Fitness-Tagessumme gewinnt IMMER für Schritte!
    const steps = a?.steps ?? r?.steps ?? null;

    if (sleep) {
      nightsFound += 1;
      if (sleep.avgHrvMs !== null) nightsWithHrv += 1;
    }
    if (restingHr) restingHrDaysFound += 1;
    if (steps !== null) stepsDaysFound += 1;

    return { logDate, sleep, restingHr, steps };
  });

  return {
    fileName: displayFileName ?? `${raw.fileName} + Tagessummen`,
    days,
    dateFrom: allDates[0] ?? null,
    dateTo: allDates[allDates.length - 1] ?? null,
    rowsTotal: raw.rowsTotal + agg.rowsTotal,
    rowsRelevant: raw.rowsRelevant + agg.rowsRelevant,
    rowsIgnoredOtherKeys: raw.rowsIgnoredOtherKeys + agg.rowsIgnoredOtherKeys,
    rowsDuplicateInFile: raw.rowsDuplicateInFile + agg.rowsDuplicateInFile,
    rowsRejected: raw.rowsRejected + agg.rowsRejected,
    nightsFound,
    nightsWithHrv,
    restingHrDaysFound,
    stepsDaysFound,
    napsSkipped: raw.napsSkipped + agg.napsSkipped,
    incompleteNights: raw.incompleteNights + agg.incompleteNights,
    usedAggregatedSteps: agg.usedAggregatedSteps,
    issues: [...raw.issues, ...agg.issues],
  };
}

/**
 * Parst einen Text-Inhalt zeilenweise (erkennt automatisch Detail- vs. Aggregated-CSV).
 */
export function parseXiaomiCsvText(
  csvText: string,
  fileName: string
): XiaomiParsedDataset {
  const parser = isXiaomiAggregatedFitnessCsvName(fileName)
    ? new XiaomiAggregatedFitnessStreamParser(fileName)
    : new XiaomiFitnessStreamParser(fileName);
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
 * Erkennt automatisch Detail-CSV vs. Aggregated-CSV anhand des Dateinamens.
 */
export async function parseXiaomiCsvStream(
  stream: ReadableStream<Uint8Array>,
  fileName: string,
  onProgress?: (rowsProcessed: number) => void
): Promise<XiaomiParsedDataset> {
  const parser = isXiaomiAggregatedFitnessCsvName(fileName)
    ? new XiaomiAggregatedFitnessStreamParser(fileName)
    : new XiaomiFitnessStreamParser(fileName);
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
  aggregatedEntryName: string | null;
  encrypted: boolean;
}

/**
 * Sucht in einer Xiaomi-ZIP-Datei nach `_hlth_center_fitness_data.csv` UND
 * `_hlth_center_aggregated_fitness_data.csv` und prüft, ob ein Passwort (AES) benötigt wird.
 */
export async function inspectXiaomiZip(blob: Blob): Promise<ZipInspectionResult> {
  const zipReader = new ZipReader(new BlobReader(blob));
  try {
    const entries = await zipReader.getEntries();
    const rawMatch = entries.find(
      (entry) => !entry.directory && isXiaomiFitnessCsvName(entry.filename)
    );
    const aggMatch = entries.find(
      (entry) =>
        !entry.directory && isXiaomiAggregatedFitnessCsvName(entry.filename)
    );
    const primary = rawMatch ?? aggMatch;
    if (!primary) {
      throw new Error(
        'Keine passende Mi-Fitness-CSV („_hlth_center_fitness_data.csv“ oder „_hlth_center_aggregated_fitness_data.csv“) im ZIP-Archiv gefunden.'
      );
    }
    return {
      matchedEntryName: primary.filename,
      aggregatedEntryName: aggMatch?.filename ?? null,
      encrypted: Boolean(rawMatch?.encrypted || aggMatch?.encrypted),
    };
  } finally {
    await zipReader.close();
  }
}

/**
 * Entschlüsselt (falls AES-geschützt) sowohl Detail-CSV als auch Aggregated-CSV aus dem
 * Xiaomi-ZIP und führt sie direkt zusammen (100 % lokal im Browser).
 */
export async function parseXiaomiZipBlob(
  blob: Blob,
  password?: string
): Promise<XiaomiParsedDataset> {
  const zipReader = new ZipReader(new BlobReader(blob));
  try {
    const entries = await zipReader.getEntries();
    const rawMatch = entries.find(
      (entry) => !entry.directory && isXiaomiFitnessCsvName(entry.filename)
    );
    const aggMatch = entries.find(
      (entry) =>
        !entry.directory && isXiaomiAggregatedFitnessCsvName(entry.filename)
    );

    if (!rawMatch && !aggMatch) {
      throw new Error(
        'Keine passende Mi-Fitness-CSV im ZIP gefunden.'
      );
    }

    try {
      let rawDataset: XiaomiParsedDataset | null = null;
      let aggDataset: XiaomiParsedDataset | null = null;

      if (
        rawMatch &&
        'getData' in rawMatch &&
        typeof rawMatch.getData === 'function'
      ) {
        const csvText = await rawMatch.getData(new TextWriter(), {
          password: password || undefined,
        });
        rawDataset = parseXiaomiCsvText(csvText, rawMatch.filename);
      }

      if (
        aggMatch &&
        'getData' in aggMatch &&
        typeof aggMatch.getData === 'function'
      ) {
        const aggText = await aggMatch.getData(new TextWriter(), {
          password: password || undefined,
        });
        aggDataset = parseXiaomiCsvText(aggText, aggMatch.filename);
      }

      return mergeXiaomiDatasets(
        rawDataset,
        aggDataset,
        rawMatch && aggMatch
          ? `${rawMatch.filename} + Tagessummen`
          : (rawMatch ?? aggMatch)!.filename
      );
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
