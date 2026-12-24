import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { changedFields } from '../../../../utils/changed-fields';
import { instancesApi } from '../instances-api';
import type {
  BandwidthWeighting,
  HostnameOptionsInput,
  HostnameType,
  InstanceDetail,
  InstanceSummary,
} from '../instances-types';
import { InstanceDetailGate, InstanceSettingModal } from './InstanceSettingModal';
import { useSaveSetting } from './SettingModals';
import { useEditedValue } from '../../shared/use-edited-value';

interface ActionModalProps {
  instance: InstanceSummary;
  onDismiss: () => void;
}

interface FormProps {
  instance: InstanceDetail;
  onDismiss: () => void;
}

const HOSTNAME_HEADER = 'Change resource based naming options';
const BANDWIDTH_HEADER = 'Manage bandwidth';

const HOSTNAME_TYPE_OPTIONS: ReadonlyArray<{ value: HostnameType; label: string }> = [
  { value: 'ip-name', label: 'IP name' },
  { value: 'resource-name', label: 'Resource name' },
];

export const BANDWIDTH_OPTIONS: ReadonlyArray<{
  value: BandwidthWeighting;
  label: string;
  description: string;
}> = [
  { value: 'default', label: 'Default', description: 'The standard split of the instance type' },
  { value: 'vpc-1', label: 'VPC', description: 'More bandwidth for networking, less for EBS' },
  { value: 'ebs-1', label: 'EBS', description: 'More bandwidth for EBS, less for networking' },
];

function HostnameOptionsForm({ instance, onDismiss }: FormProps) {
  const [loaded] = useState<HostnameOptionsInput>({
    hostnameType: instance.hostnameType === 'resource-name' ? 'resource-name' : 'ip-name',
    resourceNameDnsARecord: instance.resourceNameDnsARecord === true,
    resourceNameDnsAaaaRecord: instance.resourceNameDnsAaaaRecord === true,
  });
  const isStopped = instance.state === 'stopped';
  const [hostnameType, setHostnameType] = useState(loaded.hostnameType);
  const [answersIpv4, setAnswersIpv4] = useState(loaded.resourceNameDnsARecord);
  const [answersIpv6, setAnswersIpv6] = useState(loaded.resourceNameDnsAaaaRecord);
  const save = useSaveSetting(
    (options: Partial<HostnameOptionsInput>) =>
      instancesApi.setHostnameOptions(instance.instanceId, options),
    {
      success: `Successfully changed the resource based naming options of ${instance.instanceId}`,
      failure: 'Failed to change the resource based naming options',
    },
    onDismiss,
  );
  return (
    <InstanceSettingModal
      header={HOSTNAME_HEADER}
      instanceId={instance.instanceId}
      loading={save.isPending}
      error={save.error}
      onSubmit={() =>
        save.submit(
          changedFields(loaded, {
            hostnameType,
            resourceNameDnsARecord: answersIpv4,
            resourceNameDnsAaaaRecord: answersIpv6,
          }),
        )
      }
      onDismiss={onDismiss}
    >
      <FormField
        label="Hostname type"
        description="The name of the instance's operating system: its private IPv4 address or its instance ID."
        constraintText={
          isStopped ? undefined : 'You can change the hostname type when the instance is stopped.'
        }
        controlId="hostname-type"
      >
        <Select
          controlId="hostname-type"
          disabled={!isStopped}
          options={[...HOSTNAME_TYPE_OPTIONS]}
          selectedOption={
            HOSTNAME_TYPE_OPTIONS.find((option) => option.value === hostnameType) ?? null
          }
          onChange={({ detail }) =>
            setHostnameType(
              detail.selectedOption.value === 'resource-name' ? 'resource-name' : 'ip-name',
            )
          }
        />
      </FormField>
      <FormField label="DNS Hostname">
        <SpaceBetween size="xs">
          <Checkbox checked={answersIpv4} onChange={({ detail }) => setAnswersIpv4(detail.checked)}>
            Enable resource-based IPv4 (A record) DNS requests
          </Checkbox>
          <Checkbox checked={answersIpv6} onChange={({ detail }) => setAnswersIpv6(detail.checked)}>
            Enable resource-based IPv6 (AAAA record) DNS requests
          </Checkbox>
        </SpaceBetween>
      </FormField>
    </InstanceSettingModal>
  );
}

export function HostnameOptionsModal({ instance, onDismiss }: ActionModalProps) {
  return (
    <InstanceDetailGate
      header={HOSTNAME_HEADER}
      instanceId={instance.instanceId}
      onDismiss={onDismiss}
    >
      {(detail) => <HostnameOptionsForm instance={detail} onDismiss={onDismiss} />}
    </InstanceDetailGate>
  );
}

function BandwidthForm({ instance, onDismiss }: FormProps) {
  const {
    value: weighting,
    setValue: setWeighting,
    isChanged,
  } = useEditedValue<BandwidthWeighting>(
    BANDWIDTH_OPTIONS.find((option) => option.value === instance.bandwidthWeighting)?.value ??
      'default',
  );
  const save = useSaveSetting(
    (value: BandwidthWeighting) => instancesApi.setBandwidthWeighting(instance.instanceId, value),
    {
      success: `Successfully changed the bandwidth configuration of ${instance.instanceId}`,
      failure: 'Failed to change the bandwidth configuration',
    },
    onDismiss,
  );
  return (
    <InstanceSettingModal
      header={BANDWIDTH_HEADER}
      instanceId={instance.instanceId}
      submitDisabled={!isChanged}
      loading={save.isPending}
      error={save.error}
      onSubmit={() => save.submit(weighting)}
      onDismiss={onDismiss}
    >
      <FormField label="Instance bandwidth configuration" controlId="bandwidth-weighting">
        <Select
          controlId="bandwidth-weighting"
          options={[...BANDWIDTH_OPTIONS]}
          selectedOption={BANDWIDTH_OPTIONS.find((option) => option.value === weighting) ?? null}
          onChange={({ detail }) =>
            setWeighting(
              BANDWIDTH_OPTIONS.find((option) => option.value === detail.selectedOption.value)
                ?.value ?? 'default',
            )
          }
        />
      </FormField>
    </InstanceSettingModal>
  );
}

export function BandwidthModal({ instance, onDismiss }: ActionModalProps) {
  return (
    <InstanceDetailGate
      header={BANDWIDTH_HEADER}
      instanceId={instance.instanceId}
      onDismiss={onDismiss}
    >
      {(detail) => <BandwidthForm instance={detail} onDismiss={onDismiss} />}
    </InstanceDetailGate>
  );
}
