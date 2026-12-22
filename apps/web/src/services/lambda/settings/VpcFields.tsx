import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Multiselect from '@cloudscape-design/components/multiselect';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { useSecurityGroupOptions, useSubnetOptions, useVpcOptions } from './network-options';
import type { VpcSelection, VpcSelectionErrors } from './vpc-selection';

const NONE_OPTION: SelectProps.Option = { value: '', label: 'None' };

function withName(id: string, name: string | null | undefined): string {
  return name ? `${id} (${name})` : id;
}

function statusOf(query: UseQueryResult<unknown, ApiError>) {
  return query.isPending ? 'loading' : query.isError ? 'error' : 'finished';
}

interface VpcFieldsProps {
  value: VpcSelection;
  errors: VpcSelectionErrors;
  onChange: (value: VpcSelection) => void;
  /** Leaves out "None" where a VPC is needed. */
  isRequired?: boolean;
  /** Below the VPC label; a function's text by default. */
  description?: string;
}

/** VPC, Subnets and Security groups, for Edit VPC and the create forms. */
export function VpcFields({
  value,
  errors,
  onChange,
  isRequired = false,
  description = 'Choose a VPC for your function to access.',
}: VpcFieldsProps) {
  const vpcs = useVpcOptions();
  const subnets = useSubnetOptions();
  const securityGroups = useSecurityGroupOptions();
  const vpcOptions: SelectProps.Option[] = [
    ...(isRequired ? [] : [NONE_OPTION]),
    ...(vpcs.data ?? []).map((vpc) => ({
      value: vpc.vpcId,
      label: withName(vpc.vpcId, vpc.name ?? (vpc.isDefault ? 'default' : null)),
      description: vpc.cidrBlock ?? undefined,
    })),
  ];
  const subnetOptions = (subnets.data ?? [])
    .filter((subnet) => subnet.vpcId === value.vpcId)
    .map((subnet) => ({
      value: subnet.subnetId,
      label: withName(subnet.subnetId, subnet.name),
      description: [subnet.availabilityZone, subnet.cidrBlock].filter(Boolean).join(', '),
    }));
  const groupOptions = (securityGroups.data ?? [])
    .filter((group) => group.vpcId === value.vpcId)
    .map((group) => ({ value: group.groupId, label: withName(group.groupId, group.groupName) }));
  const pick = (options: SelectProps.Option[], ids: string[]) =>
    ids.map((id) => options.find((option) => option.value === id) ?? { value: id, label: id });

  return (
    <SpaceBetween size="l">
      <FormField
        label="VPC"
        description={description}
        errorText={errors.vpcId}
        secondaryControl={
          <Button
            iconName="refresh"
            formAction="none"
            ariaLabel="Refresh network options"
            loading={vpcs.isFetching || subnets.isFetching || securityGroups.isFetching}
            onClick={() => {
              void vpcs.refetch();
              void subnets.refetch();
              void securityGroups.refetch();
            }}
          />
        }
      >
        <Select
          selectedOption={
            vpcOptions.find((option) => option.value === value.vpcId) ??
            (value.vpcId ? { value: value.vpcId, label: value.vpcId } : null)
          }
          options={vpcOptions}
          statusType={statusOf(vpcs)}
          loadingText="Loading VPCs"
          errorText="VPCs couldn't be loaded"
          placeholder="Choose a VPC"
          ariaLabel="VPC"
          onChange={({ detail }) =>
            // Subnets and groups belong to one VPC
            onChange({
              vpcId: detail.selectedOption.value ?? '',
              subnetIds: [],
              securityGroupIds: [],
            })
          }
        />
      </FormField>
      {/* An empty string would reach SpaceBetween as a text child without a key */}
      {value.vpcId !== '' && (
        <SpaceBetween size="l">
          <FormField
            label="Subnets"
            description="Select the VPC subnets for Lambda to use to set up your VPC configuration."
            errorText={errors.subnetIds}
          >
            <Multiselect
              selectedOptions={pick(subnetOptions, value.subnetIds)}
              options={subnetOptions}
              statusType={statusOf(subnets)}
              loadingText="Loading subnets"
              errorText="Subnets couldn't be loaded"
              empty="No subnets"
              placeholder="Choose subnets"
              ariaLabel="Subnets"
              deselectAriaLabel={(option) => `Remove ${option.label ?? ''}`}
              onChange={({ detail }) =>
                onChange({
                  ...value,
                  subnetIds: detail.selectedOptions.map((option) => option.value ?? ''),
                })
              }
            />
          </FormField>
          <FormField
            label="Security groups"
            description="Choose the VPC security groups for Lambda to use to set up your VPC configuration."
            errorText={errors.securityGroupIds}
          >
            <Multiselect
              selectedOptions={pick(groupOptions, value.securityGroupIds)}
              options={groupOptions}
              statusType={statusOf(securityGroups)}
              loadingText="Loading security groups"
              errorText="Security groups couldn't be loaded"
              empty="No security groups"
              placeholder="Choose security groups"
              ariaLabel="Security groups"
              deselectAriaLabel={(option) => `Remove ${option.label ?? ''}`}
              onChange={({ detail }) =>
                onChange({
                  ...value,
                  securityGroupIds: detail.selectedOptions.map((option) => option.value ?? ''),
                })
              }
            />
          </FormField>
        </SpaceBetween>
      )}
    </SpaceBetween>
  );
}
