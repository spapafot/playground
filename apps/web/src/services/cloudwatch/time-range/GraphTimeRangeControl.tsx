import DateRangePicker, {
  type DateRangePickerProps,
} from '@cloudscape-design/components/date-range-picker';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import SpaceBetween from '@cloudscape-design/components/space-between';

import {
  METRIC_TIME_RANGES,
  isMetricTimeRangeId,
  type MetricTimeRangeId,
} from '../../../components/metric-time-range';
import { DATE_LOCALE } from '../../../utils/date-locale';
import type { GraphTimeRange } from './graph-time-range';

/** Cloudscape's English date range texts, with the words of the AWS console. */
export const DATE_RANGE_I18N: DateRangePickerProps.I18nStrings = {
  todayAriaLabel: 'Today',
  nextMonthAriaLabel: 'Next month',
  previousMonthAriaLabel: 'Previous month',
  customRelativeRangeDurationLabel: 'Duration',
  customRelativeRangeDurationPlaceholder: 'Enter duration',
  customRelativeRangeOptionLabel: 'Custom range',
  customRelativeRangeOptionDescription: 'Set a custom range in the past',
  customRelativeRangeUnitLabel: 'Unit of time',
  formatRelativeRange: () => '',
  formatUnit: (unit, value) => (value === 1 ? unit : `${unit}s`),
  dateTimeConstraintText: 'For date, use YYYY/MM/DD. For time, use 24 hr format.',
  relativeModeTitle: 'Relative range',
  absoluteModeTitle: 'Absolute range',
  relativeRangeSelectionHeading: 'Choose a range',
  startDateLabel: 'Start date',
  endDateLabel: 'End date',
  startTimeLabel: 'Start time',
  endTimeLabel: 'End time',
  clearButtonLabel: 'Clear and dismiss',
  cancelButtonLabel: 'Cancel',
  applyButtonLabel: 'Apply',
};

/** The graphs show UTC ("UTC timezone"), so custom ranges are picked in UTC too. */
const UTC_OFFSET_MINUTES = 0;

export function validateAbsoluteRange(
  value: DateRangePickerProps.Value | null,
): DateRangePickerProps.ValidationResult {
  if (value?.type !== 'absolute' || !value.startDate || !value.endDate) {
    return { valid: false, errorMessage: 'Choose a start and an end.' };
  }
  return new Date(value.startDate) < new Date(value.endDate)
    ? { valid: true }
    : { valid: false, errorMessage: 'The start must be before the end.' };
}

interface GraphTimeRangeControlProps {
  value: GraphTimeRange;
  onChange: (value: GraphTimeRange) => void;
  /** The relative ranges a screen offers, in order; all of them by default. */
  options?: readonly MetricTimeRangeId[];
  label?: string;
}

/**
 * The console's graph time range: "1h 3h 12h 1d 3d 1w", then "Custom" for an absolute range.
 * Choosing a relative range clears the custom one and the other way round.
 */
export function GraphTimeRangeControl({
  value,
  onChange,
  options,
  label = 'Date time range',
}: GraphTimeRangeControlProps) {
  const ranges = METRIC_TIME_RANGES.filter((range) => !options || options.includes(range.id));
  const customValue: DateRangePickerProps.Value | null =
    value.kind === 'absolute'
      ? { type: 'absolute', startDate: value.startTime, endDate: value.endTime }
      : null;

  return (
    <SpaceBetween direction="horizontal" size="xs" alignItems="center">
      <SegmentedControl
        label={label}
        selectedId={value.kind === 'relative' ? value.id : null}
        options={ranges.map((range) => ({
          id: range.id,
          text: range.label,
          ariaLabel: range.ariaLabel,
        }))}
        onChange={({ detail }) => {
          if (isMetricTimeRangeId(detail.selectedId)) {
            onChange({ kind: 'relative', id: detail.selectedId });
          }
        }}
      />
      <DateRangePicker
        locale={DATE_LOCALE}
        rangeSelectorMode="absolute-only"
        value={customValue}
        placeholder="Custom"
        ariaLabel="Custom time range"
        relativeOptions={[]}
        getTimeOffset={() => UTC_OFFSET_MINUTES}
        isValidRange={validateAbsoluteRange}
        i18nStrings={DATE_RANGE_I18N}
        onChange={({ detail }) => {
          const next = detail.value;
          if (next?.type === 'absolute') {
            onChange({
              kind: 'absolute',
              startTime: new Date(next.startDate).toISOString(),
              endTime: new Date(next.endDate).toISOString(),
            });
          }
        }}
      />
    </SpaceBetween>
  );
}
