import DateRangePicker, {
  type DateRangePickerProps,
} from '@cloudscape-design/components/date-range-picker';

import { DATE_LOCALE } from '../../../../utils/date-locale';
import { DATE_RANGE_I18N, validateAbsoluteRange } from '../../time-range/GraphTimeRangeControl';
import type { TimeZoneMode } from '../logs-format';
import type { AbsoluteRange } from './log-events-model';

const UTC_OFFSET_MINUTES = 0;

interface CustomRangePickerProps {
  value: AbsoluteRange | null;
  onChange: (value: AbsoluteRange) => void;
  /** The page's time zone: dates and times are picked in it. */
  timeZone: TimeZoneMode;
}

function toPickerValue(range: AbsoluteRange | null): DateRangePickerProps.Value | null {
  return range
    ? {
        type: 'absolute',
        startDate: new Date(range.startTime).toISOString(),
        endDate: new Date(range.endTime).toISOString(),
      }
    : null;
}

/** The console's "Custom" time range (calendar icon): an absolute start and end. */
export function CustomRangePicker({ value, onChange, timeZone }: CustomRangePickerProps) {
  return (
    <DateRangePicker
      locale={DATE_LOCALE}
      rangeSelectorMode="absolute-only"
      value={toPickerValue(value)}
      placeholder="Custom"
      ariaLabel="Custom time range"
      relativeOptions={[]}
      // Without an offset the picker uses the browser's own, which is "Local timezone"
      getTimeOffset={timeZone === 'utc' ? () => UTC_OFFSET_MINUTES : undefined}
      isValidRange={validateAbsoluteRange}
      i18nStrings={DATE_RANGE_I18N}
      onChange={({ detail }) => {
        const next = detail.value;
        if (next?.type === 'absolute') {
          onChange({
            startTime: Date.parse(next.startDate),
            endTime: Date.parse(next.endDate),
          });
        }
      }}
    />
  );
}
