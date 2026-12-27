import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useContainerServices } from '../../containers/containers-queries';
import { useInstances } from '../../lightsail-queries';
import { useBuckets } from '../../storage/storage-queries';
import {
  canReachInstance,
  type OriginDraft,
  ORIGIN_IP_ADDRESS_TYPE_OPTIONS,
  ORIGIN_TYPE_OPTIONS,
  originIpAddressTypeOption,
  PROTOCOL_POLICY_OPTIONS,
  takesIpAddressType,
  takesProtocolPolicy,
} from '../distribution-origin';
import { useLoadBalancers } from '../networking-queries';
import type {
  OriginIpAddressType,
  OriginProtocolPolicy,
  OriginResourceType,
} from '../networking-types';

type LoadStatus = 'loading' | 'error' | 'finished';

interface OriginFieldsProps {
  value: OriginDraft;
  onChange: (value: OriginDraft) => void;
  errorText?: string | null;
}

interface OriginChoices {
  options: SelectProps.Option[];
  statusType: LoadStatus;
  onRetry: () => void;
  noun: string;
}

function statusOf(query: { isPending: boolean; isError: boolean }): LoadStatus {
  if (query.isPending) return 'loading';
  return query.isError ? 'error' : 'finished';
}

function useOriginChoices(resourceType: OriginResourceType): OriginChoices {
  const instances = useInstances();
  const buckets = useBuckets();
  const loadBalancers = useLoadBalancers();
  const containerServices = useContainerServices();
  if (resourceType === 'Bucket') {
    return {
      options: (buckets.data ?? []).map((bucket) => ({ value: bucket.name, label: bucket.name })),
      statusType: statusOf(buckets),
      onRetry: () => void buckets.refetch(),
      noun: 'bucket',
    };
  }
  if (resourceType === 'LoadBalancer') {
    return {
      options: (loadBalancers.data ?? []).map((loadBalancer) => ({
        value: loadBalancer.name,
        label: loadBalancer.name,
        description: loadBalancer.dnsName ?? undefined,
      })),
      statusType: statusOf(loadBalancers),
      onRetry: () => void loadBalancers.refetch(),
      noun: 'load balancer',
    };
  }
  if (resourceType === 'ContainerService') {
    return {
      options: (containerServices.data ?? []).map(({ name, url }) => ({
        value: name,
        label: name,
        description: url ?? undefined,
      })),
      statusType: statusOf(containerServices),
      onRetry: () => void containerServices.refetch(),
      noun: 'container service',
    };
  }
  return {
    options: (instances.data ?? []).map((instance) => ({
      value: instance.name,
      label: instance.name,
      description: instance.publicIpAddress ?? instance.ipv6Addresses[0],
    })),
    statusType: statusOf(instances),
    onRetry: () => void instances.refetch(),
    noun: 'instance',
  };
}

/**
 * The origin of a distribution (built without a capture): an instance, a bucket, a load balancer
 * or a container service of the account, and how the distribution reaches it: the protocol for
 * instances and load balancers, the IP address type for instances.
 */
export function OriginFields({ value, onChange, errorText }: OriginFieldsProps) {
  const choices = useOriginChoices(value.resourceType);
  const instances = useInstances();
  const instanceIpAddressType = ipAddressTypeOf(value.name);
  const missingAddress = `${value.name} has no ${instanceIpAddressType === 'ipv6' ? 'IPv4' : 'IPv6'} address.`;

  function ipAddressTypeOf(instanceName: string | null): string | null {
    if (value.resourceType !== 'Instance') return null;
    return instances.data?.find(({ name }) => name === instanceName)?.ipAddressType ?? null;
  }

  function chooseOrigin(name: string | null): void {
    const newType = ipAddressTypeOf(name);
    // An instance with one kind of address is reached on that one only
    const ipAddressType = canReachInstance(value.ipAddressType, newType)
      ? value.ipAddressType
      : (newType as OriginIpAddressType);
    onChange({ ...value, name, ipAddressType });
  }

  return (
    <SpaceBetween size="l">
      <FormField label="Origin type">
        <RadioGroup
          value={value.resourceType}
          onChange={({ detail }) =>
            onChange({ ...value, resourceType: detail.value as OriginResourceType, name: null })
          }
          ariaLabel="Origin type"
          items={ORIGIN_TYPE_OPTIONS.map((option) => ({
            value: option.value,
            label: option.label,
          }))}
        />
      </FormField>
      <FormField label="Origin" errorText={errorText}>
        <Select
          selectedOption={choices.options.find((option) => option.value === value.name) ?? null}
          onChange={({ detail }) => chooseOrigin(detail.selectedOption.value ?? null)}
          options={choices.options}
          ariaLabel="Origin"
          placeholder={`Choose ${choices.noun === 'instance' ? 'an' : 'a'} ${choices.noun}`}
          invalid={Boolean(errorText)}
          statusType={choices.statusType}
          loadingText={`Loading ${choices.noun}s`}
          errorText={`The ${choices.noun}s could not be loaded.`}
          recoveryText="Retry"
          onLoadItems={choices.onRetry}
          empty={`No ${choices.noun}s`}
        />
      </FormField>
      {takesProtocolPolicy(value.resourceType) && (
        <FormField
          label="Origin protocol policy"
          description="The protocol the distribution uses to fetch content from your origin."
        >
          <Select
            selectedOption={
              PROTOCOL_POLICY_OPTIONS.find((option) => option.value === value.protocolPolicy) ??
              null
            }
            onChange={({ detail }) =>
              onChange({
                ...value,
                protocolPolicy: (detail.selectedOption.value ??
                  'http-only') as OriginProtocolPolicy,
              })
            }
            options={PROTOCOL_POLICY_OPTIONS.map((option) => ({ ...option }))}
            ariaLabel="Origin protocol policy"
          />
        </FormField>
      )}
      {takesIpAddressType(value.resourceType) && (
        <FormField
          label="Origin IP address type"
          description="The addresses of the instance that the distribution connects to."
          warningText={
            canReachInstance(value.ipAddressType, instanceIpAddressType)
              ? undefined
              : `${missingAddress} The distribution can't reach it like this.`
          }
        >
          <Select
            selectedOption={originIpAddressTypeOption(value.ipAddressType)}
            onChange={({ detail }) =>
              onChange({
                ...value,
                ipAddressType: (detail.selectedOption.value ?? null) as OriginIpAddressType | null,
              })
            }
            options={ORIGIN_IP_ADDRESS_TYPE_OPTIONS.map((option) => {
              const isPossible = canReachInstance(option.value, instanceIpAddressType);
              return {
                ...option,
                disabled: !isPossible,
                disabledReason: isPossible ? undefined : missingAddress,
              };
            })}
            ariaLabel="Origin IP address type"
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}
