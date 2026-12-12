import {
  aggregateDayWorkouts,
  type DailyLogRecord,
} from './types';

export interface ProgramWeekWindow {
  weekNumber: number; // ISO-Kalenderwoche (KW 1..53)
  isoWeekYear?: number; // ISO-Kalenderjahr zur KW
  weekOffset: number; // eindeutiger monotoner Wochenindex (Mo..So)
  startDateIso: string; // Montag YYYY-MM-DD
  endDateIso: string; // Sonntag YYYY-MM-DD
  dates: string[]; // genau 7 ISO-Tage in Reihenfolge (Mo..So)
}

export interface WeeklyAverageSummary {
  loggedDaysCount: number;
  avgBodyweightKg: number | null;
  avgCaloriesKcal: number | null;
  avgProteinG: number | null;
  avgCarbsG: number | null;
  avgFatG: number | null;
  avgHungerScore: number | null;
  avgSteps: number | null;
  sumCardioMinutes: number | null;
  workoutDaysCount: number;
  avgStrengthRating: number | null;
  avgSleepDurationMinutes: number | null;
  avgSleepQualityScore: number | null;
  avgBedtime: string | null;
  avgWaketime: string | null;
  avgEnergyScore: number | null;
  avgMoodScore: number | null;
  avgStressScore: number | null;
  avgRecoveryScore: number | null;
  sorenessYesDaysCount: number;
  avgRestingHrBpm: number | null;
  avgHrvMs: number | null;
  avgBpSystolic: number | null;
  avgBpDiastolic: number | null;
  avgBloodGlucose: number | null;
}

export interface ProgramWeekReport {
  window: ProgramWeekWindow;
  days: DailyLogRecord[];
  summary: WeeklyAverageSummary;
}

/**
 * Reine Kalenderarithmetik auf YYYY-MM-DD (UTC), um Zeitzonen-/DST-Sprünge auszuschließen.
 */
function parseIsoToUtcDayNumber(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / 86_400_000);
}

function utcDayNumberToIso(dayNumber: number): string {
  const dt = new Date(dayNumber * 86_400_000);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  return utcDayNumberToIso(parseIsoToUtcDayNumber(isoDate) + deltaDays);
}

function getMondayUtcDayNumber(dayNum: number): number {
  const utcDay = new Date(dayNum * 86_400_000).getUTCDay(); // 0=So, 1=Mo, ..., 6=Sa
  const daysSinceMonday = (utcDay + 6) % 7;
  return dayNum - daysSinceMonday;
}

/**
 * Berechnet die klassische ISO-8601-Kalenderwoche (Montag bis Sonntag, KW 1..53)
 * für ein beliebiges Referenzdatum.
 */
export function getCalendarWeekWindow(
  referenceDateIso: string,
  anchorDateIso?: string
): ProgramWeekWindow {
  const refDayNum = parseIsoToUtcDayNumber(referenceDateIso);
  const mondayDayNum = getMondayUtcDayNumber(refDayNum);

  // ISO-8601-KW über den Donnerstag derselben Woche (immer im korrekten ISO-Jahr)
  const thursdayDayNum = mondayDayNum + 3;
  const isoWeekYear = new Date(thursdayDayNum * 86_400_000).getUTCFullYear();
  const jan4DayNum = Math.floor(Date.UTC(isoWeekYear, 0, 4) / 86_400_000);
  const week1MondayDayNum = getMondayUtcDayNumber(jan4DayNum);
  const weekNumber = Math.floor((mondayDayNum - week1MondayDayNum) / 7) + 1;

  // Monotoner, jahresübergreifend eindeutiger Wochenindex
  const baseMondayDayNum = anchorDateIso
    ? getMondayUtcDayNumber(parseIsoToUtcDayNumber(anchorDateIso))
    : 0;
  const weekOffset = Math.floor((mondayDayNum - baseMondayDayNum) / 7);

  const dates: string[] = [];
  for (let i = 0; i < 7; i += 1) {
    dates.push(utcDayNumberToIso(mondayDayNum + i));
  }

  return {
    weekNumber,
    isoWeekYear,
    weekOffset,
    startDateIso: dates[0],
    endDateIso: dates[6],
    dates,
  };
}

/**
 * Liefert die klassische Kalenderwoche (Montag–Sonntag, KW 1..53) zum Referenzdatum.
 * Behält die bestehende Signatur für alle bestehenden Aufrufer bei.
 */
export function getProgramWeekWindow(
  programStartDateIso: string,
  referenceDateIso: string
): ProgramWeekWindow {
  return getCalendarWeekWindow(referenceDateIso, programStartDateIso);
}

/**
 * Parst "HH:MM" oder "H:MM" in Minuten seit 00:00 (0..1439).
 */
export function parseClockTimeToMinutes(
  clock: string | null | undefined
): number | null {
  if (!clock) return null;
  const match = clock.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return hours * 60 + minutes;
}

export function formatMinutesToClock(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hh = Math.floor(normalized / 60);
  const mm = normalized % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/**
 * SPEC 3.10 Sonderregel: Schlafenszeit über Mitternacht richtig mitteln!
 * Zeiten vor 12:00 (< 720 min) werden als +24 h (+1440 min) gerechnet, dann gemittelt
 * und wieder modulo 24 h formatiert (z. B. 22:17 und 00:05 -> 23:11 statt 11:11 / 19:33).
 */
export function averageBedtimesOverMidnight(
  bedtimes: ReadonlyArray<string | null | undefined>
): string | null {
  const adjustedMinutes: number[] = [];
  for (const raw of bedtimes) {
    const mins = parseClockTimeToMinutes(raw);
    if (mins === null) continue;
    adjustedMinutes.push(mins < 12 * 60 ? mins + 24 * 60 : mins);
  }
  if (adjustedMinutes.length === 0) {
    return null;
  }
  const avg =
    adjustedMinutes.reduce((sum, m) => sum + m, 0) / adjustedMinutes.length;
  return formatMinutesToClock(avg);
}

/**
 * Normaler Uhrzeit-Durchschnitt (z. B. Weckzeit). Leere Werte zählen nicht mit.
 */
export function averageClockTimes(
  times: ReadonlyArray<string | null | undefined>
): string | null {
  const minsList: number[] = [];
  for (const raw of times) {
    const mins = parseClockTimeToMinutes(raw);
    if (mins !== null) minsList.push(mins);
  }
  if (minsList.length === 0) return null;
  const avg = minsList.reduce((sum, m) => sum + m, 0) / minsList.length;
  return formatMinutesToClock(avg);
}

/**
 * Berechnet Schlafdauer in Minuten zwischen Schlafenszeit und Weckzeit (über Mitternacht).
 */
export function computeSleepMinutesFromTimes(
  bedtime: string | null | undefined,
  waketime: string | null | undefined
): number | null {
  const bed = parseClockTimeToMinutes(bedtime);
  const wake = parseClockTimeToMinutes(waketime);
  if (bed === null || wake === null) return null;
  let diff = wake - bed;
  if (diff <= 0) {
    diff += 24 * 60;
  }
  return diff;
}

function meanOfNumbers(values: ReadonlyArray<number | null | undefined>): number | null {
  const valid = values.filter(
    (v): v is number => v !== null && v !== undefined && Number.isFinite(v)
  );
  if (valid.length === 0) return null;
  return valid.reduce((sum, v) => sum + v, 0) / valid.length;
}

function sumOfNumbers(values: ReadonlyArray<number | null | undefined>): number | null {
  const valid = values.filter(
    (v): v is number => v !== null && v !== undefined && Number.isFinite(v)
  );
  if (valid.length === 0) return null;
  return valid.reduce((sum, v) => sum + v, 0);
}

function hasAnyDayData(day: DailyLogRecord): boolean {
  return (
    day.bodyweightKg !== null ||
    day.caloriesKcal !== null ||
    day.proteinG !== null ||
    day.carbsG !== null ||
    day.fatG !== null ||
    day.hungerScore !== null ||
    day.steps !== null ||
    day.cardioMinutes !== null ||
    day.sleepDurationMinutes !== null ||
    day.sleepQualityScore !== null ||
    day.bedtime !== null ||
    day.waketime !== null ||
    day.energyScore !== null ||
    day.moodScore !== null ||
    day.stressScore !== null ||
    day.recoveryScore !== null ||
    day.soreness !== null ||
    day.restingHrBpm !== null ||
    day.hrvMs !== null ||
    day.bpSystolic !== null ||
    day.bpDiastolic !== null ||
    day.bloodGlucose !== null ||
    day.workouts.length > 0 ||
    Boolean(day.cravingsText) ||
    Boolean(day.offPlanMealsText) ||
    Boolean(day.digestionIssuesText)
  );
}

/**
 * Berechnet die Wochen-Durchschnittszeile exakt nach SPEC 3.10:
 * - Durchschnitt (leere Tage zählen nicht mit): Gewicht, Hunger, Schritte, Stärke/Leistung,
 *   Schlafdauer, Schlafqualität, Weckzeit, Energie, Stimmung, Stress, Regeneration,
 *   Ruhepuls, HRV, Blutzucker (sowie Blutdruck sys/dia).
 * - Schlafenszeit über Mitternacht richtig gemittelt (<12:00 als +24h).
 * - Summe: Cardio (min).
 * - Anzahl: Krafttrainings (Tage mit Workout), Muskelkater (Anzahl „Ja“-Tage).
 */
export function computeWeeklySummary(
  days: ReadonlyArray<DailyLogRecord>
): WeeklyAverageSummary {
  const dayWorkoutAggs = days.map((d) => aggregateDayWorkouts(d.workouts));

  const avgStepsRaw = meanOfNumbers(days.map((d) => d.steps));
  const avgCaloriesRaw = meanOfNumbers(days.map((d) => d.caloriesKcal));
  const avgProteinRaw = meanOfNumbers(days.map((d) => d.proteinG));
  const avgCarbsRaw = meanOfNumbers(days.map((d) => d.carbsG));
  const avgFatRaw = meanOfNumbers(days.map((d) => d.fatG));
  const avgSleepRaw = meanOfNumbers(days.map((d) => d.sleepDurationMinutes));
  const avgRhrRaw = meanOfNumbers(days.map((d) => d.restingHrBpm));
  const avgHrvRaw = meanOfNumbers(days.map((d) => d.hrvMs));
  const avgSysRaw = meanOfNumbers(days.map((d) => d.bpSystolic));
  const avgDiaRaw = meanOfNumbers(days.map((d) => d.bpDiastolic));

  return {
    loggedDaysCount: days.filter(hasAnyDayData).length,
    avgBodyweightKg: meanOfNumbers(days.map((d) => d.bodyweightKg)),
    avgCaloriesKcal: avgCaloriesRaw !== null ? Math.round(avgCaloriesRaw) : null,
    avgProteinG: avgProteinRaw !== null ? Math.round(avgProteinRaw) : null,
    avgCarbsG: avgCarbsRaw !== null ? Math.round(avgCarbsRaw) : null,
    avgFatG: avgFatRaw !== null ? Math.round(avgFatRaw) : null,
    avgHungerScore: meanOfNumbers(days.map((d) => d.hungerScore)),
    avgSteps: avgStepsRaw !== null ? Math.round(avgStepsRaw) : null,
    sumCardioMinutes: sumOfNumbers(days.map((d) => d.cardioMinutes)),
    workoutDaysCount: dayWorkoutAggs.filter((w) => w.hasWorkout).length,
    avgStrengthRating: meanOfNumbers(dayWorkoutAggs.map((w) => w.avgRating)),
    avgSleepDurationMinutes:
      avgSleepRaw !== null ? Math.round(avgSleepRaw) : null,
    avgSleepQualityScore: meanOfNumbers(days.map((d) => d.sleepQualityScore)),
    avgBedtime: averageBedtimesOverMidnight(days.map((d) => d.bedtime)),
    avgWaketime: averageClockTimes(days.map((d) => d.waketime)),
    avgEnergyScore: meanOfNumbers(days.map((d) => d.energyScore)),
    avgMoodScore: meanOfNumbers(days.map((d) => d.moodScore)),
    avgStressScore: meanOfNumbers(days.map((d) => d.stressScore)),
    avgRecoveryScore: meanOfNumbers(days.map((d) => d.recoveryScore)),
    sorenessYesDaysCount: days.filter((d) => d.soreness === 'Ja').length,
    avgRestingHrBpm: avgRhrRaw !== null ? Math.round(avgRhrRaw) : null,
    avgHrvMs: avgHrvRaw !== null ? Math.round(avgHrvRaw) : null,
    avgBpSystolic: avgSysRaw !== null ? Math.round(avgSysRaw) : null,
    avgBpDiastolic: avgDiaRaw !== null ? Math.round(avgDiaRaw) : null,
    avgBloodGlucose: meanOfNumbers(days.map((d) => d.bloodGlucose)),
  };
}
