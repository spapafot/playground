import Input from '@cloudscape-design/components/input';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import Select, { type SelectProps } from '@cloudscape-design/components/select';

import type { TimeZoneMode } from '../logs-format';
import { CLEAR_RANGE_ID, RELATIVE_RANGES } from './log-events-model';

const TIME_ZONE_OPTIONS: SelectProps.Option[] = [
  { value: 'utc', label: 'UTC timezone' },
  { value: 'local', label: 'Local timezone' },
];

const RANGE_OPTIONS = [
  { id: CLEAR_RANGE_ID, text: 'Clear' },
  ...RELATIVE_RANGES.map((range) => ({ id: range.id, text: range.label })),
];

interface LogEventsFilterBarProps {
  filterText: string;
  onFilterTextChange: (filterText: string) => void;
  /** Enter in the filter, as in the console ("press enter to search"). */
  onSearch: () => void;
  /** A quick range id, or null for no range. */
  rangeId: string | null;
  onRangeChange: (rangeId: string | null) => void;
  timeZone: TimeZoneMode;
  onTimeZoneChange: (timeZone: TimeZoneMode) => void;
}

/** The filter row above log events: pattern, quick time range and time zone. */
export function LogEventsFilterBar({
  filterText,
  onFilterTextChange,
  onSearch,
  rangeId,
  onRangeChange,
  timeZone,
  onTimeZoneChange,
}: LogEventsFilterBarProps) {
  return (
    <div className="lc-logs-filter-row lc-logs-events-filter-row">
      <div className="lc-logs-filter-input">
        <Input
          type="search"
          value={filterText}
          placeholder="Filter events - press enter to search"
          ariaLabel="Filter events"
          clearAriaLabel="Clear"
          onChange={({ detail }) => onFilterTextChange(detail.value)}
          onKeyDown={({ detail }) => {
            if (detail.key === 'Enter') onSearch();
          }}
        />
      </div>
      <SegmentedControl
        label="Date time range"
        selectedId={rangeId}
        options={RANGE_OPTIONS}
        onChange={({ detail }) =>
          onRangeChange(detail.selectedId === CLEAR_RANGE_ID ? null : detail.selectedId)
        }
      />
      <Select
        ariaLabel="Time zone"
        selectedOption={TIME_ZONE_OPTIONS.find((option) => option.value === timeZone) ?? null}
        options={TIME_ZONE_OPTIONS}
        onChange={({ detail }) => onTimeZoneChange(detail.selectedOption.value as TimeZoneMode)}
      />
    </div>
  );
}
