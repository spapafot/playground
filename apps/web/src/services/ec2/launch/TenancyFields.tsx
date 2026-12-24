import type { SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { HOST_TENANCY } from '../dedicated-hosts/dedicated-host-rules';
import { DedicatedHostSelect } from '../dedicated-hosts/DedicatedHostSelect';
import { ChoiceField, type LaunchSectionProps } from './launch-fields';

const TENANCY_OPTIONS: SelectProps.Option[] = [
  { value: 'default', label: 'Shared - Run a shared hardware instance' },
  { value: 'dedicated', label: 'Dedicated - Run a dedicated instance' },
  { value: HOST_TENANCY, label: 'Dedicated host - Launch this instance on a Dedicated Host' },
];

/** "Tenancy", with the host to choose once the instance is to run on a Dedicated Host. */
export function TenancyFields({ mode, draft, onChange, errors }: LaunchSectionProps) {
  return (
    <SpaceBetween size="s">
      <ChoiceField
        mode={mode}
        label="Tenancy"
        controlId="launch-tenancy"
        value={draft.tenancy}
        options={TENANCY_OPTIONS}
        onChange={(value) => onChange({ tenancy: value as typeof draft.tenancy, hostId: null })}
      />
      {draft.tenancy === HOST_TENANCY && (
        <DedicatedHostSelect
          controlId="launch-host-id"
          label="Tenancy host ID"
          needs={{ instanceType: draft.instanceType, availabilityZone: null }}
          selectedId={draft.hostId}
          errorText={errors.dedicatedHost}
          onChange={(hostId) => onChange({ hostId })}
        />
      )}
    </SpaceBetween>
  );
}
