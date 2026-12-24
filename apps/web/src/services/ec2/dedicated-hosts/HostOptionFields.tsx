import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';

export interface HostOptions {
  autoPlacement: boolean;
  hostRecovery: boolean;
  hostMaintenance: boolean;
}

const FIELDS: ReadonlyArray<{ key: keyof HostOptions; label: string; description: string }> = [
  {
    key: 'autoPlacement',
    label: 'Instance auto-placement',
    description:
      'Disabling auto-placement will preserve the Dedicated Host for targeted launch requests. Enabling auto-placement will allow untargeted (no host ID specified) launch requests to succeed.',
  },
  {
    key: 'hostRecovery',
    label: 'Host recovery',
    description:
      'Automatically restarts your instances on to a new replacement host if your current host is unreachable due to a permanent failure.',
  },
  {
    key: 'hostMaintenance',
    label: 'Host maintenance',
    description:
      'Automatically allocates a new dedicated host when degradation is detected on current host, and reboots your instances on the new host during a scheduled maintenance event. Degraded hosts are reachable until a maintenance event is initiated.',
  },
];

/** The three switches of a host, in the allocate form and in "Modify host". */
export function HostOptionFields({
  value,
  onChange,
}: {
  value: HostOptions;
  onChange: (value: HostOptions) => void;
}) {
  return (
    <SpaceBetween size="l">
      {FIELDS.map(({ key, label, description }) => (
        <FormField key={key} label={label} description={description}>
          <Checkbox
            checked={value[key]}
            onChange={({ detail }) => onChange({ ...value, [key]: detail.checked })}
          >
            Enable
          </Checkbox>
        </FormField>
      ))}
    </SpaceBetween>
  );
}
