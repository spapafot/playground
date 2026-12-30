import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { lookupStatusProps } from '../components/network-select-status';
import { SecurityGroupMultiselect } from '../components/SecurityGroupMultiselect';
import { toSubnetOption } from '../components/SubnetSelect';
import { DEFAULT_ENA_QUEUES, enaQueueOptions } from '../network-interfaces/ena-queues';
import { useNetworkInterfaces } from '../network-interfaces/network-interfaces-queries';
import type { InstanceTypeSummary } from '../shared/ec2-shared-types';
import { useSubnets } from '../shared/network-queries';
import { ErrorOpenedSection } from '../../../components/ErrorOpenedSection';
import type { LaunchDraft, LaunchDraftErrors, LaunchFormMode } from './launch-draft';
import { booleanValue, ChoiceField, ENABLE_OPTIONS, toBoolean } from './launch-fields';
import {
  changeInterface,
  interfaceLimitOf,
  newInterface,
  removeInterface,
  type InterfaceType,
  type NetworkInterfaceDraft,
  type NetworkInterfaceErrors,
} from './launch-interfaces';

const COLUMNS = 3;
const NEW_INTERFACE_VALUE = '';
const SAME_SUBNET_VALUE = '';
const NEW_INTERFACE_OPTION: SelectProps.Option = {
  value: NEW_INTERFACE_VALUE,
  label: 'New interface',
};
const SAME_SUBNET_OPTION: SelectProps.Option = {
  value: SAME_SUBNET_VALUE,
  label: 'Same as network interface 1',
};
const YES_NO_OPTIONS: SelectProps.Option[] = [
  { value: 'true', label: 'Yes' },
  { value: 'false', label: 'No' },
];
const PRIMARY_TYPE_OPTIONS: SelectProps.Option[] = [
  { value: 'interface', label: 'ENA' },
  { value: 'efa', label: 'EFA with ENA' },
];
const ADDITIONAL_TYPE_OPTIONS: SelectProps.Option[] = [
  ...PRIMARY_TYPE_OPTIONS,
  { value: 'efa-only', label: 'EFA-only' },
];
const EMPTY_TEXT: Readonly<Record<LaunchFormMode, string>> = {
  launch:
    'The instance gets one network interface with the settings above. Add a network interface to set its details.',
  template:
    'No network interfaces are currently included in this template. Add a network interface to include it in the launch template.',
};

interface InterfaceFieldsProps {
  mode: LaunchFormMode;
  /** 0 is the primary interface, whose subnet and groups are fields of the form itself. */
  index: number;
  networkInterface: NetworkInterfaceDraft;
  onChange: (networkInterface: NetworkInterfaceDraft) => void;
  errors: NetworkInterfaceErrors | undefined;
  vpcId: string | undefined;
  /** The zone every interface must be in; null while the form has no subnet. */
  availabilityZone: string | null;
  /** Existing interfaces that other rows use. */
  takenInterfaceIds: readonly (string | null)[];
  instanceType: InstanceTypeSummary | undefined;
}

function InterfaceFields({
  mode,
  index,
  networkInterface,
  onChange,
  errors = {},
  vpcId,
  availabilityZone,
  takenInterfaceIds,
  instanceType,
}: InterfaceFieldsProps) {
  const isPrimary = index === 0;
  const idPrefix = `launch-interface-${index + 1}`;
  const support = instanceType?.launchSupport;
  const queueOptions = enaQueueOptions(support?.enaQueues ?? null);
  const interfaces = useNetworkInterfaces();
  const subnets = useSubnets(vpcId);
  const change = (changes: Partial<NetworkInterfaceDraft>) =>
    onChange({ ...networkInterface, ...changes });

  const existingOptions = (interfaces.data ?? [])
    .filter(
      (item) =>
        item.status === 'available' &&
        item.vpcId === vpcId &&
        (isPrimary || !availabilityZone || item.availabilityZone === availabilityZone) &&
        !takenInterfaceIds.includes(item.networkInterfaceId),
    )
    .map((item) => ({
      value: item.networkInterfaceId,
      label: item.networkInterfaceId,
      labelTag: item.name ?? undefined,
      description: [item.availabilityZone, item.privateIpAddress, item.description]
        .filter(Boolean)
        .join(' - '),
    }));
  const interfaceId = networkInterface.networkInterfaceId;
  const interfaceOptions = [NEW_INTERFACE_OPTION, ...existingOptions];
  const subnetOptions = [
    SAME_SUBNET_OPTION,
    ...(subnets.data ?? [])
      .filter((subnet) => !availabilityZone || subnet.availabilityZone === availabilityZone)
      .map(toSubnetOption),
  ];

  return (
    <ColumnLayout columns={COLUMNS}>
      <FormField label="Network interface" controlId={`${idPrefix}-id`}>
        <Select
          controlId={`${idPrefix}-id`}
          filteringType="auto"
          options={interfaceOptions}
          selectedOption={
            interfaceOptions.find((option) => option.value === (interfaceId ?? '')) ?? {
              value: interfaceId ?? '',
              label: interfaceId ?? '',
            }
          }
          onChange={({ detail }) =>
            change({ networkInterfaceId: detail.selectedOption.value || null })
          }
          {...lookupStatusProps(interfaces, 'Loading network interfaces')}
        />
      </FormField>
      {!interfaceId && (
        <FormField
          label="Description"
          controlId={`${idPrefix}-description`}
          errorText={errors.description}
        >
          <Input
            controlId={`${idPrefix}-description`}
            value={networkInterface.description}
            invalid={Boolean(errors.description)}
            onChange={({ detail }) => change({ description: detail.value })}
          />
        </FormField>
      )}
      {!interfaceId && !isPrimary && (
        <FormField label="Subnet" controlId={`${idPrefix}-subnet`} errorText={errors.subnetId}>
          <Select
            controlId={`${idPrefix}-subnet`}
            filteringType="auto"
            options={subnetOptions}
            selectedOption={
              subnetOptions.find((option) => option.value === (networkInterface.subnetId ?? '')) ??
              null
            }
            invalid={Boolean(errors.subnetId)}
            onChange={({ detail }) => change({ subnetId: detail.selectedOption.value || null })}
            {...lookupStatusProps(subnets, 'Loading subnets')}
          />
        </FormField>
      )}
      {!interfaceId && !isPrimary && (
        <FormField
          label="Security groups"
          controlId={`${idPrefix}-groups`}
          constraintText="Empty: the default security group of the VPC."
          errorText={errors.securityGroupIds}
        >
          <SecurityGroupMultiselect
            controlId={`${idPrefix}-groups`}
            vpcId={vpcId}
            includeAssociated
            selectedGroupIds={networkInterface.securityGroupIds}
            invalid={Boolean(errors.securityGroupIds)}
            onChange={(securityGroupIds) => change({ securityGroupIds })}
          />
        </FormField>
      )}
      {!interfaceId && (
        <FormField
          label="Primary IP"
          controlId={`${idPrefix}-ip`}
          errorText={errors.privateIpAddress}
        >
          <Input
            controlId={`${idPrefix}-ip`}
            placeholder="Automatically assigned"
            value={networkInterface.privateIpAddress}
            invalid={Boolean(errors.privateIpAddress)}
            onChange={({ detail }) => change({ privateIpAddress: detail.value.trim() })}
          />
        </FormField>
      )}
      {!interfaceId && (
        <FormField
          label="Secondary IP"
          controlId={`${idPrefix}-secondary`}
          constraintText="The number of addresses to assign automatically."
          errorText={errors.secondaryIpCount}
        >
          <Input
            controlId={`${idPrefix}-secondary`}
            type="number"
            value={networkInterface.secondaryIpCount}
            invalid={Boolean(errors.secondaryIpCount)}
            onChange={({ detail }) => change({ secondaryIpCount: detail.value })}
          />
        </FormField>
      )}
      {!interfaceId && (
        <ChoiceField
          mode={mode}
          label="Interface type"
          controlId={`${idPrefix}-type`}
          value={networkInterface.interfaceType}
          options={isPrimary ? PRIMARY_TYPE_OPTIONS : ADDITIONAL_TYPE_OPTIONS}
          placeholder={mode === 'launch' ? 'ENA' : undefined}
          disabled={support?.elasticFabricAdapter === false}
          constraintText={
            support?.elasticFabricAdapter === false
              ? 'The selected instance type supports ENA only.'
              : undefined
          }
          errorText={errors.interfaceType}
          onChange={(value) => change({ interfaceType: value as InterfaceType | null })}
        />
      )}
      {!interfaceId && (
        <ChoiceField
          mode={mode}
          label="ENA Express"
          controlId={`${idPrefix}-ena-express`}
          value={booleanValue(networkInterface.enaExpress)}
          options={ENABLE_OPTIONS}
          disabled={support?.enaExpress === false}
          constraintText={
            support?.enaExpress === false
              ? 'ENA Express is not supported with the selected instance type.'
              : undefined
          }
          onChange={(value) => change({ enaExpress: toBoolean(value) })}
        />
      )}
      {!interfaceId && networkInterface.enaExpress && (
        <ChoiceField
          mode={mode}
          label="ENA Express UDP"
          controlId={`${idPrefix}-ena-express-udp`}
          value={booleanValue(networkInterface.enaExpressUdp)}
          options={ENABLE_OPTIONS}
          onChange={(value) => change({ enaExpressUdp: toBoolean(value) })}
        />
      )}
      {!interfaceId && (
        <FormField
          label="ENA queues"
          controlId={`${idPrefix}-ena-queues`}
          constraintText={
            support?.enaQueues
              ? undefined
              : support
                ? 'The number of ENA queues cannot be changed for the selected instance type.'
                : 'Choose an instance type to set the number of ENA queues.'
          }
        >
          <Select
            controlId={`${idPrefix}-ena-queues`}
            disabled={!support?.enaQueues}
            options={queueOptions}
            selectedOption={
              queueOptions.find(
                (option) => option.value === (networkInterface.enaQueueCount ?? DEFAULT_ENA_QUEUES),
              ) ?? null
            }
            onChange={({ detail }) =>
              change({
                enaQueueCount:
                  detail.selectedOption.value === DEFAULT_ENA_QUEUES
                    ? null
                    : (detail.selectedOption.value ?? null),
              })
            }
          />
        </FormField>
      )}
      {!interfaceId && (
        <ChoiceField
          mode={mode}
          label="Delete on termination"
          controlId={`${idPrefix}-delete`}
          value={booleanValue(networkInterface.deleteOnTermination)}
          options={YES_NO_OPTIONS}
          onChange={(value) => change({ deleteOnTermination: toBoolean(value) })}
        />
      )}
    </ColumnLayout>
  );
}

interface AdvancedNetworkFieldsProps {
  mode: LaunchFormMode;
  draft: LaunchDraft;
  onChange: (changes: Partial<LaunchDraft>) => void;
  errors: LaunchDraftErrors;
  vpcId: string | undefined;
  availabilityZone: string | null;
  instanceType: InstanceTypeSummary | undefined;
  /** Why this launch cannot set up interfaces, if it cannot. */
  lockedText: string | undefined;
}

/** "Advanced network configuration": the details of the primary interface, and more interfaces. */
export function AdvancedNetworkFields({
  mode,
  draft,
  onChange,
  errors,
  vpcId,
  availabilityZone,
  instanceType,
  lockedText,
}: AdvancedNetworkFieldsProps) {
  const { interfaces } = draft;
  const limit = interfaceLimitOf(instanceType);
  const isFull = limit !== null && interfaces.length >= limit;
  const exceedsLimit = Boolean(errors.interfaceLimit);
  const hasErrors = Boolean(errors.interfaces) || exceedsLimit;
  const update = (changed: NetworkInterfaceDraft) =>
    onChange({ interfaces: changeInterface(interfaces, changed) });

  return (
    <ErrorOpenedSection headerText="Advanced network configuration" hasErrors={hasErrors}>
      <SpaceBetween size="l">
        {interfaces.map((item, index) => (
          <ErrorOpenedSection
            key={item.id}
            defaultExpanded
            hasErrors={
              (exceedsLimit && index === interfaces.length - 1) ||
              Object.keys(errors.interfaces?.[index] ?? {}).length > 0
            }
            headerText={`Network interface ${index + 1}`}
            headerActions={
              <Button
                formAction="none"
                ariaLabel={`Remove network interface ${index + 1}`}
                // Too many interfaces: the button that solves it takes the focus
                nativeButtonAttributes={
                  exceedsLimit && index === interfaces.length - 1
                    ? { 'aria-invalid': true }
                    : undefined
                }
                onClick={() => onChange({ interfaces: removeInterface(interfaces, item.id) })}
              >
                Remove
              </Button>
            }
          >
            <InterfaceFields
              mode={mode}
              index={index}
              networkInterface={item}
              errors={errors.interfaces?.[index]}
              vpcId={vpcId}
              availabilityZone={availabilityZone}
              takenInterfaceIds={interfaces
                .filter((other) => other.id !== item.id)
                .map((other) => other.networkInterfaceId)}
              instanceType={instanceType}
              onChange={update}
            />
          </ErrorOpenedSection>
        ))}
        <FormField
          description={interfaces.length === 0 ? (lockedText ?? EMPTY_TEXT[mode]) : undefined}
          constraintText={
            isFull
              ? `${instanceType?.instanceType} supports up to ${limit} network interfaces.`
              : undefined
          }
          errorText={errors.interfaceLimit}
          stretch
        >
          <Button
            formAction="none"
            disabled={isFull || lockedText !== undefined}
            onClick={() =>
              onChange({
                interfaces: [...interfaces, newInterface(mode === 'launch' ? true : null)],
              })
            }
          >
            Add network interface
          </Button>
        </FormField>
      </SpaceBetween>
    </ErrorOpenedSection>
  );
}
