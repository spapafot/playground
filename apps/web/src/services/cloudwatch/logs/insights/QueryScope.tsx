import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import SegmentedControl from '@cloudscape-design/components/segmented-control';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { CustomRangePicker } from '../log-events/CustomRangePicker';
import type { TimeZoneMode } from '../logs-format';
import { useLogGroups } from '../logs-queries';
import { INSIGHTS_RANGES, type QueryTab } from './insights-model';
import {
  LOG_CLASS_OPTIONS,
  MAX_NAME_PREFIXES,
  logGroupsInScope,
  namePrefixError,
  type InsightsLogClass,
} from './query-commands';

const TIME_ZONE_OPTIONS: SelectProps.Option[] = [
  { value: 'utc', label: 'UTC timezone' },
  { value: 'local', label: 'Local timezone' },
];
const RANGE_OPTIONS = INSIGHTS_RANGES.map((range) => ({ id: range.id, text: range.label }));
const LOG_GROUP_TOKEN_LIMIT = 3;
const NAME_PREFIX_FILTER = 'name-prefix';

interface QueryScopeProps {
  tab: QueryTab;
  onChange: (changes: Partial<QueryTab>) => void;
  timeZone: TimeZoneMode;
  onTimeZoneChange: (timeZone: TimeZoneMode) => void;
}

/**
 * The query scope: quick or custom range, time zone, the log group and log class filters, and
 * the filters "Add filter" adds (built without a capture: a log group name prefix).
 */
export function QueryScope({ tab, onChange, timeZone, onTimeZoneChange }: QueryScopeProps) {
  const logGroups = useLogGroups();
  const groupsInScope = logGroupsInScope(logGroups.data ?? [], tab.logClass, tab.namePrefixText);
  const logGroupOptions = groupsInScope.map((group) => ({ value: group.name, label: group.name }));
  const prefixError =
    tab.namePrefixText === null || tab.namePrefixText.trim() === ''
      ? null
      : namePrefixError(tab.namePrefixText);

  /** A chosen group the new scope no longer offers leaves the log group filter. */
  function changeScope(changes: Pick<QueryTab, 'logClass' | 'namePrefixText'>): void {
    const namesInScope = new Set(
      logGroupsInScope(logGroups.data ?? [], changes.logClass, changes.namePrefixText).map(
        (group) => group.name,
      ),
    );
    onChange({
      ...changes,
      logGroupNames: tab.logGroupNames.filter((name) => namesInScope.has(name)),
    });
  }

  function changeLogClass(logClass: InsightsLogClass): void {
    changeScope({ logClass, namePrefixText: tab.namePrefixText });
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
        {tab.namePrefixText !== null ? (
          <FormField
            label="Log group name prefix"
            constraintText={`Up to ${MAX_NAME_PREFIXES} prefixes, separated by commas.`}
            errorText={prefixError}
          >
            <div className="lc-insights-name-prefix">
              <Input
                value={tab.namePrefixText}
                placeholder="/aws/lambda/, /orders/"
                onChange={({ detail }) =>
                  changeScope({ logClass: tab.logClass, namePrefixText: detail.value })
                }
              />
              <Button
                variant="icon"
                iconName="close"
                ariaLabel="Remove the log group name prefix filter"
                onClick={() => changeScope({ logClass: tab.logClass, namePrefixText: null })}
              />
            </div>
          </FormField>
        ) : null}
        <div className="lc-insights-add-filter">
          <ButtonDropdown
            items={[
              {
                id: NAME_PREFIX_FILTER,
                text: 'Log group name prefix',
                description: 'Query the log groups whose names start with a prefix.',
                disabled: tab.namePrefixText !== null,
              },
            ]}
            onItemClick={() => onChange({ namePrefixText: '' })}
          >
            Add filter
          </ButtonDropdown>
        </div>
      </div>
    </SpaceBetween>
  );
}
