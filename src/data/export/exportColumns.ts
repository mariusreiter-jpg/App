import {
  aggregateDayWorkouts,
  type DailyLogRecord,
  type GlucoseUnit,
} from '../daily/types';
import type { WeeklyAverageSummary } from '../daily/weekAggregator';
import {
  formatDecimalDe,
  formatDurationMinutesHhMm,
  formatIsoDateDe,
  formatWeekdayShortDe,
  formatWeightDe,
} from '../../ui/format/deFormat';

export type ExportDateFormat = 'sheet' | 'de';

export type DailyExportColumnKey =
  | 'log_date'
  | 'bodyweight_kg'
  | 'weigh_in_time'
  | 'hunger_score'
  | 'cravings_text'
  | 'off_plan_meals_text'
  | 'digestion_issues_text'
  | 'steps'
  | 'cardio_minutes'
  | 'workout_title'
  | 'workout_rating'
  | 'workout_notes'
  | 'sleep_duration_minutes'
  | 'sleep_quality_score'
  | 'bedtime'
  | 'waketime'
  | 'energy_score'
  | 'mood_score'
  | 'stress_score'
  | 'recovery_score'
  | 'soreness'
  | 'resting_hr_bpm'
  | 'hrv_ms'
  | 'blood_pressure'
  | 'blood_glucose';

export interface DailyExportColumnDefinition {
  key: DailyExportColumnKey;
  group: string;
  header: string;
  width: number;
  numeric?: boolean;
}

export interface ExportColumnPreference {
  key: DailyExportColumnKey;
  visible: boolean;
}

/**
 * Exakt die 25 Spalten in der Standard-Reihenfolge aus docs/SPEC.md Abschnitt 3.10
 * (Reiter „Täglicher Tracker“ im Google Sheet des Nutzers).
 */
export const DEFAULT_DAILY_EXPORT_COLUMNS: ReadonlyArray<DailyExportColumnDefinition> =
  [
    { key: 'log_date', group: 'Tag', header: 'Datum', width: 15 },
    {
      key: 'bodyweight_kg',
      group: 'Tag',
      header: 'Körpergewicht (kg)',
      width: 18,
      numeric: true,
    },
    {
      key: 'weigh_in_time',
      group: 'Tag',
      header: 'Zeit des Wiegens (std:min)',
      width: 22,
    },
    {
      key: 'hunger_score',
      group: 'Ernährung',
      header: 'Hunger (Skala 1-5)',
      width: 18,
      numeric: true,
    },
    {
      key: 'cravings_text',
      group: 'Ernährung',
      header: 'Heißhunger',
      width: 18,
    },
    {
      key: 'off_plan_meals_text',
      group: 'Ernährung',
      header: 'Außerhalb von Plan Mahlzeiten',
      width: 26,
    },
    {
      key: 'digestion_issues_text',
      group: 'Ernährung',
      header: 'Irgendwelche Verdauungsprobleme?',
      width: 28,
    },
    {
      key: 'steps',
      group: 'Aktivität',
      header: 'Schritte',
      width: 12,
      numeric: true,
    },
    {
      key: 'cardio_minutes',
      group: 'Aktivität',
      header: 'Cardio (min)',
      width: 14,
      numeric: true,
    },
    {
      key: 'workout_title',
      group: 'Aktivität',
      header: 'Was wurde trainiert? / Krafttraining',
      width: 28,
    },
    {
      key: 'workout_rating',
      group: 'Aktivität',
      header: 'Stärke und Leistung (Skala 1-5)',
      width: 24,
      numeric: true,
    },
    {
      key: 'workout_notes',
      group: 'Aktivität',
      header: 'Irgendwelche Hinweise zum Training?',
      width: 30,
    },
    {
      key: 'sleep_duration_minutes',
      group: 'Schlaf',
      header: 'Schlafdauer (std:min)',
      width: 20,
    },
    {
      key: 'sleep_quality_score',
      group: 'Schlaf',
      header: 'Qualität (Schlaf-Score oder Skala 1-5)',
      width: 28,
      numeric: true,
    },
    {
      key: 'bedtime',
      group: 'Schlaf',
      header: 'Schlafenszeit (std:min)',
      width: 20,
    },
    {
      key: 'waketime',
      group: 'Schlaf',
      header: 'Weckzeit (std:min)',
      width: 18,
    },
    {
      key: 'energy_score',
      group: 'Biofeedback',
      header: 'Energie (1-5)',
      width: 14,
      numeric: true,
    },
    {
      key: 'mood_score',
      group: 'Biofeedback',
      header: 'Stimmung (1-5)',
      width: 16,
      numeric: true,
    },
    {
      key: 'stress_score',
      group: 'Biofeedback',
      header: 'Stress (1-5)',
      width: 14,
      numeric: true,
    },
    {
      key: 'recovery_score',
      group: 'Biofeedback',
      header: 'Regeneration (1-5)',
      width: 18,
      numeric: true,
    },
    {
      key: 'soreness',
      group: 'Biofeedback',
      header: 'Muskelkater (Ja/Nein)',
      width: 20,
    },
    {
      key: 'resting_hr_bpm',
      group: 'Biometrie',
      header: 'Ruhepuls (bpm)',
      width: 15,
      numeric: true,
    },
    {
      key: 'hrv_ms',
      group: 'Biometrie',
      header: 'Herzfrequenzvariabilität (ms)',
      width: 26,
      numeric: true,
    },
    {
      key: 'blood_pressure',
      group: 'Biometrie',
      header: 'Blutdruck (mmHg)',
      width: 18,
    },
    {
      key: 'blood_glucose',
      group: 'Biometrie',
      header: 'Nüchternblutzucker (mmol/L)',
      width: 24,
      numeric: true,
    },
  ];

const COLUMN_MAP = new Map<DailyExportColumnKey, DailyExportColumnDefinition>(
  DEFAULT_DAILY_EXPORT_COLUMNS.map((c) => [c.key, c])
);

export function getDefaultExportColumnPreferences(): ExportColumnPreference[] {
  return DEFAULT_DAILY_EXPORT_COLUMNS.map((col) => ({
    key: col.key,
    visible: true,
  }));
}

export function parseExportColumnsJson(
  raw: string | null | undefined
): ExportColumnPreference[] {
  if (!raw || !raw.trim()) {
    return getDefaultExportColumnPreferences();
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return getDefaultExportColumnPreferences();
    }
    const seen = new Set<DailyExportColumnKey>();
    const result: ExportColumnPreference[] = [];

    for (const item of parsed) {
      if (
        item &&
        typeof item === 'object' &&
        typeof (item as { key?: unknown }).key === 'string'
      ) {
        const key = (item as { key: string }).key as DailyExportColumnKey;
        if (COLUMN_MAP.has(key) && !seen.has(key)) {
          seen.add(key);
          result.push({
            key,
            visible: Boolean((item as { visible?: unknown }).visible ?? true),
          });
        }
      }
    }

    // Fehlende Standardspalten hinten ergänzen (z. B. nach Updates)
    for (const def of DEFAULT_DAILY_EXPORT_COLUMNS) {
      if (!seen.has(def.key)) {
        result.push({ key: def.key, visible: true });
      }
    }

    return result;
  } catch {
    return getDefaultExportColumnPreferences();
  }
}

export function getColumnDefinition(
  key: DailyExportColumnKey,
  glucoseUnit: GlucoseUnit
): DailyExportColumnDefinition {
  const base = COLUMN_MAP.get(key) ?? DEFAULT_DAILY_EXPORT_COLUMNS[0];
  if (key === 'blood_glucose') {
    return {
      ...base,
      header: `Nüchternblutzucker (${glucoseUnit})`,
    };
  }
  return base;
}

/**
 * Formatiert Datum gemäß SPEC 3.10:
 * - 'sheet': "Fr. 15/5/26"
 * - 'de': "15.05.2026"
 */
export function formatExportDate(
  isoDate: string,
  format: ExportDateFormat
): string {
  if (format === 'de') {
    return formatIsoDateDe(isoDate);
  }
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return isoDate;
  }
  const [year, month, day] = parts;
  const weekday = formatWeekdayShortDe(isoDate);
  const shortYear = String(year).slice(-2);
  return `${weekday}. ${day}/${month}/${shortYear}`;
}

function formatClockCompact(clock: string | null): string {
  if (!clock) return '';
  const match = clock.trim().match(/^0?(\d{1,2}):(\d{2})$/);
  if (!match) return clock;
  return `${Number(match[1])}:${match[2]}`;
}

export interface ExportCell {
  /** Für CSV (deutsch mit Komma) & UI-Vorschau */
  csvText: string;
  /** Für echte Excel-Zahlenwerte in .xlsx (Zahl oder Text) */
  xlsxValue: string | number;
}

export function getDailyCellValue(
  day: DailyLogRecord,
  key: DailyExportColumnKey,
  dateFormat: ExportDateFormat
): ExportCell {
  const workoutAgg = aggregateDayWorkouts(day.workouts);

  switch (key) {
    case 'log_date': {
      const text = formatExportDate(day.logDate, dateFormat);
      return { csvText: text, xlsxValue: text };
    }
    case 'bodyweight_kg':
      return day.bodyweightKg !== null
        ? {
            csvText: formatWeightDe(day.bodyweightKg),
            xlsxValue: Number(day.bodyweightKg.toFixed(1)),
          }
        : { csvText: '', xlsxValue: '' };
    case 'weigh_in_time': {
      const val = formatClockCompact(day.weighInTime);
      return { csvText: val, xlsxValue: val };
    }
    case 'hunger_score':
      return day.hungerScore !== null
        ? { csvText: String(day.hungerScore), xlsxValue: day.hungerScore }
        : { csvText: '', xlsxValue: '' };
    case 'cravings_text': {
      const val = day.cravingsText?.trim() || '-';
      return { csvText: val, xlsxValue: val };
    }
    case 'off_plan_meals_text': {
      const val = day.offPlanMealsText?.trim() || '-';
      return { csvText: val, xlsxValue: val };
    }
    case 'digestion_issues_text': {
      const val = day.digestionIssuesText?.trim() || '-';
      return { csvText: val, xlsxValue: val };
    }
    case 'steps':
      return day.steps !== null
        ? { csvText: String(Math.round(day.steps)), xlsxValue: Math.round(day.steps) }
        : { csvText: '', xlsxValue: '' };
    case 'cardio_minutes':
      return day.cardioMinutes !== null
        ? {
            csvText: String(Math.round(day.cardioMinutes)),
            xlsxValue: Math.round(day.cardioMinutes),
          }
        : { csvText: '', xlsxValue: '' };
    case 'workout_title': {
      const val = workoutAgg.titlesJoined ?? '-';
      return { csvText: val, xlsxValue: val };
    }
    case 'workout_rating':
      return workoutAgg.avgRating !== null
        ? {
            csvText: formatDecimalDe(workoutAgg.avgRating, 1),
            xlsxValue: Number(workoutAgg.avgRating.toFixed(1)),
          }
        : { csvText: '', xlsxValue: '' };
    case 'workout_notes': {
      const val = workoutAgg.notesJoined ?? '-';
      return { csvText: val, xlsxValue: val };
    }
    case 'sleep_duration_minutes': {
      const val =
        day.sleepDurationMinutes !== null
          ? formatDurationMinutesHhMm(day.sleepDurationMinutes)
          : '';
      return { csvText: val, xlsxValue: val };
    }
    case 'sleep_quality_score':
      return day.sleepQualityScore !== null
        ? {
            csvText: String(day.sleepQualityScore),
            xlsxValue: day.sleepQualityScore,
          }
        : { csvText: '', xlsxValue: '' };
    case 'bedtime': {
      const val = day.bedtime ?? '';
      return { csvText: val, xlsxValue: val };
    }
    case 'waketime': {
      const val = formatClockCompact(day.waketime);
      return { csvText: val, xlsxValue: val };
    }
    case 'energy_score':
      return day.energyScore !== null
        ? { csvText: String(day.energyScore), xlsxValue: day.energyScore }
        : { csvText: '', xlsxValue: '' };
    case 'mood_score':
      return day.moodScore !== null
        ? { csvText: String(day.moodScore), xlsxValue: day.moodScore }
        : { csvText: '', xlsxValue: '' };
    case 'stress_score':
      return day.stressScore !== null
        ? { csvText: String(day.stressScore), xlsxValue: day.stressScore }
        : { csvText: '', xlsxValue: '' };
    case 'recovery_score':
      return day.recoveryScore !== null
        ? { csvText: String(day.recoveryScore), xlsxValue: day.recoveryScore }
        : { csvText: '', xlsxValue: '' };
    case 'soreness': {
      const val = day.soreness ?? '';
      return { csvText: val, xlsxValue: val };
    }
    case 'resting_hr_bpm':
      return day.restingHrBpm !== null
        ? {
            csvText: String(Math.round(day.restingHrBpm)),
            xlsxValue: Math.round(day.restingHrBpm),
          }
        : { csvText: '', xlsxValue: '' };
    case 'hrv_ms':
      return day.hrvMs !== null
        ? {
            csvText: String(Math.round(day.hrvMs)),
            xlsxValue: Math.round(day.hrvMs),
          }
        : { csvText: '', xlsxValue: '' };
    case 'blood_pressure': {
      const val =
        day.bpSystolic !== null && day.bpDiastolic !== null
          ? `${Math.round(day.bpSystolic)}/${Math.round(day.bpDiastolic)}`
          : '';
      return { csvText: val, xlsxValue: val };
    }
    case 'blood_glucose':
      return day.bloodGlucose !== null
        ? {
            csvText: formatDecimalDe(day.bloodGlucose, 1),
            xlsxValue: Number(day.bloodGlucose.toFixed(1)),
          }
        : { csvText: '', xlsxValue: '' };
  }
}

/**
 * Liefert den Zellenwert für die Zeile DURCHSCHNITT einer Fr–Do-Woche (SPEC 3.10).
 */
export function getWeeklySummaryCellValue(
  summary: WeeklyAverageSummary,
  key: DailyExportColumnKey
): ExportCell {
  switch (key) {
    case 'log_date':
      return { csvText: 'DURCHSCHNITT', xlsxValue: 'DURCHSCHNITT' };
    case 'bodyweight_kg':
      return summary.avgBodyweightKg !== null
        ? {
            csvText: formatWeightDe(summary.avgBodyweightKg),
            xlsxValue: Number(summary.avgBodyweightKg.toFixed(1)),
          }
        : { csvText: '', xlsxValue: '' };
    case 'weigh_in_time':
    case 'cravings_text':
    case 'off_plan_meals_text':
    case 'digestion_issues_text':
    case 'workout_notes':
      return { csvText: '', xlsxValue: '' };
    case 'hunger_score':
      return summary.avgHungerScore !== null
        ? {
            csvText: formatDecimalDe(summary.avgHungerScore, 1),
            xlsxValue: Number(summary.avgHungerScore.toFixed(1)),
          }
        : { csvText: '', xlsxValue: '' };
    case 'steps':
      return summary.avgSteps !== null
        ? { csvText: String(summary.avgSteps), xlsxValue: summary.avgSteps }
        : { csvText: '', xlsxValue: '' };
    case 'cardio_minutes':
      return summary.sumCardioMinutes !== null
        ? {
            csvText: String(Math.round(summary.sumCardioMinutes)),
            xlsxValue: Math.round(summary.sumCardioMinutes),
          }
        : { csvText: '', xlsxValue: '' };
    case 'workout_title':
      return {
        csvText: `${summary.workoutDaysCount} Trainings`,
        xlsxValue: `${summary.workoutDaysCount} Trainings`,
      };
    case 'workout_rating':
      return summary.avgStrengthRating !== null
        ? {
            csvText: formatDecimalDe(summary.avgStrengthRating, 1),
            xlsxValue: Number(summary.avgStrengthRating.toFixed(1)),
          }
        : { csvText: '', xlsxValue: '' };
    case 'sleep_duration_minutes': {
      const val =
        summary.avgSleepDurationMinutes !== null
          ? formatDurationMinutesHhMm(summary.avgSleepDurationMinutes)
          : '';
      return { csvText: val, xlsxValue: val };
    }
    case 'sleep_quality_score':
      return summary.avgSleepQualityScore !== null
        ? {
            csvText: formatDecimalDe(summary.avgSleepQualityScore, 1),
            xlsxValue: Number(summary.avgSleepQualityScore.toFixed(1)),
          }
        : { csvText: '', xlsxValue: '' };
    case 'bedtime':
      return {
        csvText: summary.avgBedtime ?? '',
        xlsxValue: summary.avgBedtime ?? '',
      };
    case 'waketime': {
      const val = formatClockCompact(summary.avgWaketime);
      return { csvText: val, xlsxValue: val };
    }
    case 'energy_score':
      return summary.avgEnergyScore !== null
        ? {
            csvText: formatDecimalDe(summary.avgEnergyScore, 1),
            xlsxValue: Number(summary.avgEnergyScore.toFixed(1)),
          }
        : { csvText: '', xlsxValue: '' };
    case 'mood_score':
      return summary.avgMoodScore !== null
        ? {
            csvText: formatDecimalDe(summary.avgMoodScore, 1),
            xlsxValue: Number(summary.avgMoodScore.toFixed(1)),
          }
        : { csvText: '', xlsxValue: '' };
    case 'stress_score':
      return summary.avgStressScore !== null
        ? {
            csvText: formatDecimalDe(summary.avgStressScore, 1),
            xlsxValue: Number(summary.avgStressScore.toFixed(1)),
          }
        : { csvText: '', xlsxValue: '' };
    case 'recovery_score':
      return summary.avgRecoveryScore !== null
        ? {
            csvText: formatDecimalDe(summary.avgRecoveryScore, 1),
            xlsxValue: Number(summary.avgRecoveryScore.toFixed(1)),
          }
        : { csvText: '', xlsxValue: '' };
    case 'soreness':
      return {
        csvText: `${summary.sorenessYesDaysCount}x Ja`,
        xlsxValue: `${summary.sorenessYesDaysCount}x Ja`,
      };
    case 'resting_hr_bpm':
      return summary.avgRestingHrBpm !== null
        ? {
            csvText: String(summary.avgRestingHrBpm),
            xlsxValue: summary.avgRestingHrBpm,
          }
        : { csvText: '', xlsxValue: '' };
    case 'hrv_ms':
      return summary.avgHrvMs !== null
        ? { csvText: String(summary.avgHrvMs), xlsxValue: summary.avgHrvMs }
        : { csvText: '', xlsxValue: '' };
    case 'blood_pressure': {
      const val =
        summary.avgBpSystolic !== null && summary.avgBpDiastolic !== null
          ? `${summary.avgBpSystolic}/${summary.avgBpDiastolic}`
          : '';
      return { csvText: val, xlsxValue: val };
    }
    case 'blood_glucose':
      return summary.avgBloodGlucose !== null
        ? {
            csvText: formatDecimalDe(summary.avgBloodGlucose, 1),
            xlsxValue: Number(summary.avgBloodGlucose.toFixed(1)),
          }
        : { csvText: '', xlsxValue: '' };
  }
}
