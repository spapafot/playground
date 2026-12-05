import Select, { type SelectProps } from '@cloudscape-design/components/select';

import { useAvailabilityZones } from '../shared/network-queries';
import { lookupStatusProps } from './network-select-status';
import { NO_PREFERENCE_LABEL } from './SubnetSelect';

const NO_PREFERENCE_VALUE = '';

interface AvailabilityZoneSelectProps {
  /** null is "No preference" when allowNoPreference is set, otherwise nothing selected. */
  selectedZone: string | null;
  onChange: (zoneName: string | null) => void;
  /** Adds the console's first option "No preference", reported as null. */
  allowNoPreference?: boolean;
  /** Lists only these zones, for example those that offer an instance type. */
  zoneNames?: readonly string[];
  disabled?: boolean;
  invalid?: boolean;
  controlId?: string;
  ariaLabel?: string;
}

/** The Availability Zone picker of Create volume, the launch form and others. */
export function AvailabilityZoneSelect({
  selectedZone,
  onChange,
  allowNoPreference = false,
  zoneNames,
  disabled,
  invalid,
  controlId,
  ariaLabel,
}: AvailabilityZoneSelectProps) {
  const zones = useAvailabilityZones();
  const listedZones = (zones.data ?? []).filter(
    (zone) => zoneNames === undefined || zoneNames.includes(zone.zoneName),
  );
  const options: SelectProps.Option[] = [
    ...(allowNoPreference ? [{ value: NO_PREFERENCE_VALUE, label: NO_PREFERENCE_LABEL }] : []),
    ...listedZones.map((zone) => ({
      value: zone.zoneName,
      label: zone.zoneName,
      tags: zone.zoneId ? [zone.zoneId] : undefined,
    })),
  ];
  const selectedValue = selectedZone ?? (allowNoPreference ? NO_PREFERENCE_VALUE : undefined);

  return (
    <Select
      controlId={controlId}
      ariaLabel={ariaLabel}
      disabled={disabled}
      invalid={invalid}
      placeholder="Select an Availability Zone"
      empty="No Availability Zones found"
      options={options}
      selectedOption={options.find((option) => option.value === selectedValue) ?? null}
      onChange={({ detail }) => onChange(detail.selectedOption.value || null)}
      {...lookupStatusProps(zones, 'Loading Availability Zones')}
    />
  );
}
