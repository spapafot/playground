import FormField from '@cloudscape-design/components/form-field';
import Multiselect from '@cloudscape-design/components/multiselect';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { CustomRangePicker } from '../log-events/CustomRangePicker';
import type { TimeZoneMode } from '../logs-format';
import { useLogGroups } from '../logs-queries';
import { INSIGHTS_RANGES, type QueryTab } from './insights-model';
import { LOG_CLASS_OPTIONS, logGroupsOfClass, type InsightsLogClass } from './query-commands';

const TIME_ZONE_OPTIONS: SelectProps.Option[] = [
  { value: 'utc', label: 'UTC timezone' },
  { value: 'local', label: 'Local timezone' },
];
const RANGE_OPTIONS = INSIGHTS_RANGES.map((range) => ({ id: range.id, text: range.label }));
const LOG_GROUP_TOKEN_LIMIT = 3;

interface QueryScopeProps {
  tab: QueryTab;
  onChange: (changes: Partial<QueryTab>) => void;
  timeZone: TimeZoneMode;
  onTimeZoneChange: (timeZone: TimeZoneMode) => void;
}

/** The query scope: quick or custom range, time zone, log group and log class filters. */
export function QueryScope({ tab, onChange, timeZone, onTimeZoneChange }: QueryScopeProps) {
  const logGroups = useLogGroups();
  const groupsOfClass = logGroupsOfClass(logGroups.data ?? [], tab.logClass);
  const logGroupOptions = groupsOfClass.map((group) => ({ value: group.name, label: group.name }));

  function changeLogClass(logClass: InsightsLogClass): void {
    const namesOfClass = new Set(
      logGroupsOfClass(logGroups.data ?? [], logClass).map((group) => group.name),
    );
    // A chosen group of the other class would no longer be offered, so it leaves the filter
    onChange({
      logClass,
      logGroupNames: tab.logGroupNames.filter((name) => namesOfClass.has(name)),
    });
  }

  return (
    <SpaceBetween size="m">
      {/* The console puts the ranges above the filters, "Log group" first among them */}
      <SpaceBetween direction="horizontal" size="l" alignItems="center">
        <SegmentedControl
          label="Date time range"
          selectedId={tab.customRange ? null : tab.rangeId}
          options={RANGE_OPTIONS}
          onChange={({ detail }) => onChange({ rangeId: detail.selectedId, customRange: null })}
        />
        <CustomRangePicker
          value={tab.customRange}
          onChange={(customRange) => onChange({ customRange })}
          timeZone={timeZone}
        />
        <Select
          ariaLabel="Time zone"
          selectedOption={TIME_ZONE_OPTIONS.find((option) => option.value === timeZone) ?? null}
          options={TIME_ZONE_OPTIONS}
          onChange={({ detail }) => onTimeZoneChange(detail.selectedOption.value as TimeZoneMode)}
        />
      </SpaceBetween>
      <div className="lc-insights-filters">
        <div className="lc-insights-log-group-filter">
          <FormField label="Log group">
            <Multiselect
              selectedOptions={tab.logGroupNames.map((name) => ({ value: name, label: name }))}
              options={logGroupOptions}
              placeholder="All log groups"
              filteringType="auto"
              filteringPlaceholder="Find log groups"
              tokenLimit={LOG_GROUP_TOKEN_LIMIT}
              statusType={logGroups.isPending ? 'loading' : logGroups.error ? 'error' : 'finished'}
              loadingText="Loading log groups"
              errorText="Failed to load log groups."
              recoveryText="Retry"
              onLoadItems={() => {
                if (logGroups.error) void logGroups.refetch();
              }}
              empty="No log groups"
              onChange={({ detail }) =>
                onChange({
                  logGroupNames: detail.selectedOptions.map((option) => option.value ?? ''),
                })
              }
            />
          </FormField>
        </div>
        <FormField label="Log class">
          <Select
            selectedOption={
              LOG_CLASS_OPTIONS.find((option) => option.value === tab.logClass) ?? null
            }
            options={[...LOG_CLASS_OPTIONS]}
            onChange={({ detail }) =>
              changeLogClass(detail.selectedOption.value as InsightsLogClass)
            }
          />
        </FormField>
      </div>
    </SpaceBetween>
  );
}
