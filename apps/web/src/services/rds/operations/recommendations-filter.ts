import type { DateRangePickerProps } from '@cloudscape-design/components/date-range-picker';

import type { RecommendationStatusFilter } from './operations-format';
import type { AccountRecommendation } from './operations-types';

/** The "Last modified" choices (convention); the captured default is "Last 3 months". */
export const RELATIVE_RANGES: DateRangePickerProps.RelativeOption[] = [
  { key: 'previous-1-week', amount: 1, unit: 'week', type: 'relative' },
  { key: 'previous-1-month', amount: 1, unit: 'month', type: 'relative' },
  { key: 'previous-3-months', amount: 3, unit: 'month', type: 'relative' },
  { key: 'previous-6-months', amount: 6, unit: 'month', type: 'relative' },
];

export const DEFAULT_RANGE: DateRangePickerProps.Value = {
  key: 'previous-3-months',
  amount: 3,
  unit: 'month',
  type: 'relative',
};

const MILLISECONDS: Partial<Record<DateRangePickerProps.TimeUnit, number>> = {
  second: 1000,
  minute: 60 * 1000,
  hour: 60 * 60 * 1000,
  day: 24 * 60 * 60 * 1000,
  week: 7 * 24 * 60 * 60 * 1000,
};

const MONTHS_PER_YEAR = 12;

/** When a relative range starts before `now`; months and years count by the UTC calendar. */
export function relativeRangeStart(range: DateRangePickerProps.RelativeValue, now: Date): Date {
  if (range.unit === 'month' || range.unit === 'year') {
    const start = new Date(now);
    const months = range.unit === 'year' ? range.amount * MONTHS_PER_YEAR : range.amount;
    start.setUTCMonth(start.getUTCMonth() - months);
    return start;
  }
  return new Date(now.getTime() - range.amount * (MILLISECONDS[range.unit] ?? 0));
}

/** Whether a recommendation was last modified inside the range; no range keeps every one. */
export function isInRange(
  updatedTime: string | null,
  range: DateRangePickerProps.Value | null,
  now: Date,
): boolean {
  if (range === null) return true;
  if (updatedTime === null) return false;
  const time = new Date(updatedTime).getTime();
  if (range.type === 'relative') {
    return time >= relativeRangeStart(range, now).getTime() && time <= now.getTime();
  }
  return time >= new Date(range.startDate).getTime() && time <= new Date(range.endDate).getTime();
}

export function matchesStatus(
  recommendation: AccountRecommendation,
  status: RecommendationStatusFilter,
): boolean {
  return status === 'all' || recommendation.status === status;
}

export function isValidRange(
  range: DateRangePickerProps.Value | null,
): DateRangePickerProps.ValidationResult {
  if (range?.type === 'absolute') {
    const [start, end] = [new Date(range.startDate), new Date(range.endDate)];
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return { valid: false, errorMessage: 'Enter a start and an end date.' };
    }
    if (start > end) {
      return { valid: false, errorMessage: 'The end date must be after the start date.' };
    }
  }
  return { valid: true };
}

export function formatRelativeRange(range: DateRangePickerProps.RelativeValue): string {
  return `Last ${range.amount} ${range.unit}${range.amount === 1 ? '' : 's'}`;
}

/** Cloudscape's English date range texts, with the words of the AWS console. */
export const DATE_RANGE_I18N_STRINGS: DateRangePickerProps.I18nStrings = {
  ariaLabel: 'Last modified',
  modeSelectionLabel: 'Date range mode',
  relativeModeTitle: 'Relative range',
  absoluteModeTitle: 'Absolute range',
  relativeRangeSelectionHeading: 'Choose a range',
  cancelButtonLabel: 'Cancel',
  clearButtonLabel: 'Clear and dismiss',
  applyButtonLabel: 'Apply',
  formatRelativeRange,
  formatUnit: (unit, value) => (value === 1 ? unit : `${unit}s`),
  customRelativeRangeOptionLabel: 'Custom range',
  customRelativeRangeOptionDescription: 'Set a custom range in the past',
  customRelativeRangeDurationLabel: 'Duration',
  customRelativeRangeDurationPlaceholder: 'Enter duration',
  customRelativeRangeUnitLabel: 'Unit of time',
  startDateLabel: 'Start date',
  startTimeLabel: 'Start time',
  endDateLabel: 'End date',
  endTimeLabel: 'End time',
  dateTimeConstraintText: 'For date, use YYYY/MM/DD. For time, use 24 hr format.',
  errorIconAriaLabel: 'Error',
  renderSelectedAbsoluteRangeAriaLive: (startDate, endDate) =>
    `Range selected from ${startDate} to ${endDate}`,
  todayAriaLabel: 'Today',
  nextMonthAriaLabel: 'Next month',
  previousMonthAriaLabel: 'Previous month',
};
