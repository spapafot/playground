import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Input from '@cloudscape-design/components/input';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import Select, { type SelectProps } from '@cloudscape-design/components/select';

import type { TimeZoneMode } from '../logs-format';
import { CustomRangePicker } from './CustomRangePicker';
import {
  CLEAR_RANGE_ID,
  RELATIVE_RANGES,
  type AbsoluteRange,
  type EventsDisplay,
} from './log-events-model';

const TIME_ZONE_OPTIONS: SelectProps.Option[] = [
  { value: 'utc', label: 'UTC timezone' },
  { value: 'local', label: 'Local timezone' },
];

const VIEW_AS_TEXT_ITEM = 'view-text';
const VIEW_AS_COLUMNS_ITEM = 'view-columns';
const WRAP_LINES_ITEM = 'wrap-lines';

const RANGE_OPTIONS = [
  { id: CLEAR_RANGE_ID, text: 'Clear' },
  ...RELATIVE_RANGES.map((range) => ({ id: range.id, text: range.label })),
];

interface LogEventsFilterBarProps {
  filterText: string;
  onFilterTextChange: (filterText: string) => void;
  /** Enter in the filter, as in the console ("press enter to search"). */
  onSearch: () => void;
  /** A quick range id, or null for no range or a custom one. */
  rangeId: string | null;
  onRangeChange: (rangeId: string | null) => void;
  customRange: AbsoluteRange | null;
  onCustomRangeChange: (customRange: AbsoluteRange) => void;
  timeZone: TimeZoneMode;
  onTimeZoneChange: (timeZone: TimeZoneMode) => void;
  display: EventsDisplay;
  onDisplayChange: (display: EventsDisplay) => void;
}

/** The console's "Display" menu: plain text or columns, and line wrapping. */
function DisplayMenu({
  display,
  onChange,
}: {
  display: EventsDisplay;
  onChange: (display: EventsDisplay) => void;
}) {
  return (
    <ButtonDropdown
      items={[
        {
          id: VIEW_AS_TEXT_ITEM,
          text: 'View in plain text',
          itemType: 'checkbox',
          checked: display.view === 'text',
        },
        {
          id: VIEW_AS_COLUMNS_ITEM,
          text: 'View in columns with details',
          itemType: 'checkbox',
          checked: display.view === 'columns',
        },
        {
          id: WRAP_LINES_ITEM,
          text: 'Wrap lines',
          itemType: 'checkbox',
          checked: display.wrapLines,
        },
      ]}
      onItemClick={({ detail }) => {
        if (detail.id === VIEW_AS_TEXT_ITEM) onChange({ ...display, view: 'text' });
        if (detail.id === VIEW_AS_COLUMNS_ITEM) onChange({ ...display, view: 'columns' });
        if (detail.id === WRAP_LINES_ITEM) onChange({ ...display, wrapLines: !display.wrapLines });
      }}
    >
      Display
    </ButtonDropdown>
  );
}

/** The filter row above log events: pattern, quick or custom time range and time zone. */
export function LogEventsFilterBar({
  filterText,
  onFilterTextChange,
  onSearch,
  rangeId,
  onRangeChange,
  customRange,
  onCustomRangeChange,
  timeZone,
  onTimeZoneChange,
  display,
  onDisplayChange,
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
        selectedId={customRange ? null : rangeId}
        options={RANGE_OPTIONS}
        onChange={({ detail }) =>
          onRangeChange(detail.selectedId === CLEAR_RANGE_ID ? null : detail.selectedId)
        }
      />
      <CustomRangePicker value={customRange} onChange={onCustomRangeChange} timeZone={timeZone} />
      <Select
        ariaLabel="Time zone"
        selectedOption={TIME_ZONE_OPTIONS.find((option) => option.value === timeZone) ?? null}
        options={TIME_ZONE_OPTIONS}
        onChange={({ detail }) => onTimeZoneChange(detail.selectedOption.value as TimeZoneMode)}
      />
      <DisplayMenu display={display} onChange={onDisplayChange} />
    </div>
  );
}
