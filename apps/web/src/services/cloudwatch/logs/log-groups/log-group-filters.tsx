import FormField from '@cloudscape-design/components/form-field';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { isDataProtectionOn } from '../log-group/settings/settings-format';
import type { LogGroupSummary } from '../logs-types';
import type { SettingsByName } from './log-group-columns';

/** The "Filters" panel's choices; an empty value matches every group. */
export interface LogGroupFilters {
  logClass: string;
  deletionProtection: string;
  dataProtection: string;
  anomalyDetection: string;
}

export const NO_FILTERS: LogGroupFilters = {
  logClass: '',
  deletionProtection: '',
  dataProtection: '',
  anomalyDetection: '',
};

const LOG_CLASS_OPTIONS: SelectProps.Option[] = [
  { value: '', label: 'Any log class' },
  { value: 'STANDARD', label: 'Standard' },
  { value: 'INFREQUENT_ACCESS', label: 'Essentials' },
  { value: 'DELIVERY', label: 'Delivery' },
];

const ON_OFF_OPTIONS: SelectProps.Option[] = [
  { value: '', label: 'Any' },
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
];

const ANOMALY_OPTIONS: SelectProps.Option[] = [
  { value: '', label: 'Any' },
  { value: 'on', label: 'Configured' },
  { value: 'off', label: 'Not configured' },
];

function matchesOnOff(filter: string, isOn: boolean): boolean {
  return filter === '' || (filter === 'on') === isOn;
}

export function matchesFilters(
  group: LogGroupSummary,
  filters: LogGroupFilters,
  settings: SettingsByName,
): boolean {
  const summary = settings.get(group.name);
  return (
    (filters.logClass === '' || group.logGroupClass === filters.logClass) &&
    matchesOnOff(filters.deletionProtection, group.deletionProtection) &&
    matchesOnOff(filters.dataProtection, isDataProtectionOn(summary?.dataProtectionStatus)) &&
    matchesOnOff(filters.anomalyDetection, (summary?.anomalyDetectorCount ?? 0) > 0)
  );
}

export function countActiveFilters(filters: LogGroupFilters): number {
  return Object.values(filters).filter((value) => value !== '').length;
}

interface FilterSelectProps {
  label: string;
  value: string;
  options: SelectProps.Option[];
  onChange: (value: string) => void;
}

function FilterSelect({ label, value, options, onChange }: FilterSelectProps) {
  return (
    <FormField label={label}>
      <Select
        ariaLabel={`${label} filter`}
        selectedOption={options.find((option) => option.value === value) ?? options[0] ?? null}
        options={options}
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      />
    </FormField>
  );
}

interface LogGroupFiltersPanelProps {
  filters: LogGroupFilters;
  onChange: (filters: LogGroupFilters) => void;
}

/** Built without a capture: the console's "Filters" button opens filters on the columns. */
export function LogGroupFiltersPanel({ filters, onChange }: LogGroupFiltersPanelProps) {
  return (
    <SpaceBetween direction="horizontal" size="m">
      <FilterSelect
        label="Log class"
        value={filters.logClass}
        options={LOG_CLASS_OPTIONS}
        onChange={(logClass) => onChange({ ...filters, logClass })}
      />
      <FilterSelect
        label="Deletion protection"
        value={filters.deletionProtection}
        options={ON_OFF_OPTIONS}
        onChange={(deletionProtection) => onChange({ ...filters, deletionProtection })}
      />
      <FilterSelect
        label="Data protection"
        value={filters.dataProtection}
        options={ON_OFF_OPTIONS}
        onChange={(dataProtection) => onChange({ ...filters, dataProtection })}
      />
      <FilterSelect
        label="Anomaly detection"
        value={filters.anomalyDetection}
        options={ANOMALY_OPTIONS}
        onChange={(anomalyDetection) => onChange({ ...filters, anomalyDetection })}
      />
    </SpaceBetween>
  );
}
