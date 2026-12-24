import FormField from '@cloudscape-design/components/form-field';
import Select, { type SelectProps } from '@cloudscape-design/components/select';

import { lookupStatusProps } from '../components/network-select-status';
import { canHoldInstance, type HostNeeds } from './dedicated-host-rules';
import type { DedicatedHost } from './dedicated-host-types';
import { useDedicatedHosts } from './dedicated-hosts-queries';

function toOption(host: DedicatedHost): SelectProps.Option {
  const { hostId, name, instanceType, instanceFamily, availabilityZone } = host;
  return {
    value: hostId,
    label: name ? `${name} (${hostId})` : hostId,
    description: `${instanceType ?? `${instanceFamily} family`}, ${availabilityZone}`,
  };
}

interface DedicatedHostSelectProps {
  controlId: string;
  label: string;
  needs: HostNeeds;
  selectedId: string | null;
  onChange: (hostId: string) => void;
  errorText?: string;
}

/** The Dedicated Hosts that can hold the instance. */
export function DedicatedHostSelect({
  controlId,
  label,
  needs,
  selectedId,
  onChange,
  errorText,
}: DedicatedHostSelectProps) {
  const hosts = useDedicatedHosts();
  const options = (hosts.data ?? []).filter((host) => canHoldInstance(host, needs)).map(toOption);
  // The current choice stays visible, also when it no longer fits
  const selected = selectedId
    ? (options.find((option) => option.value === selectedId) ?? {
        value: selectedId,
        label: selectedId,
      })
    : null;
  return (
    <FormField
      label={label}
      description="The available hosts with room for an instance of this type."
      controlId={controlId}
      errorText={errorText}
    >
      <Select
        controlId={controlId}
        filteringType="auto"
        placeholder="Select a Dedicated Host"
        empty="No matching Dedicated Hosts"
        options={options}
        selectedOption={selected}
        invalid={Boolean(errorText)}
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
        {...lookupStatusProps(hosts, 'Loading Dedicated Hosts')}
      />
    </FormField>
  );
}
