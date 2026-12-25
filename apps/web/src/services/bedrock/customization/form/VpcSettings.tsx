import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Multiselect from '@cloudscape-design/components/multiselect';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import type { CommonJobErrors, JobVpcDraft } from './common-job-form';
import { useNetworkOptions } from './vpc-options';

const NO_VPC: SelectProps.Option = { value: '', label: 'No VPC' };

function withName(id: string, name: string | null): string {
  return name ? `${id} (${name})` : id;
}

function pick(options: readonly SelectProps.Option[], ids: readonly string[]) {
  return ids.map((id) => options.find(({ value }) => value === id) ?? { value: id, label: id });
}

interface VpcSettingsProps {
  value: JobVpcDraft;
  errors: CommonJobErrors | null;
  onChange: (value: JobVpcDraft) => void;
}

/** The fields below "VPC" are built without a capture. */
export function VpcSettings({ value, errors, onChange }: VpcSettingsProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const { data, isPending, isError, isFetching, refetch } = useNetworkOptions();
  const statusType = isPending ? 'loading' : isError ? 'error' : 'finished';
  const vpcOptions: SelectProps.Option[] = [
    NO_VPC,
    ...(data?.vpcs ?? []).map(({ vpcId, name, isDefault, cidrBlock }) => ({
      value: vpcId,
      label: withName(vpcId, name ?? (isDefault ? 'default' : null)),
      description: cidrBlock ?? undefined,
    })),
  ];
  const subnetOptions = (data?.subnets ?? [])
    .filter(({ vpcId }) => vpcId === value.vpcId)
    .map(({ subnetId, name, availabilityZone, cidrBlock }) => ({
      value: subnetId,
      label: withName(subnetId, name),
      description: [availabilityZone, cidrBlock].filter(Boolean).join(', '),
    }));
  const groupOptions = (data?.securityGroups ?? [])
    .filter(({ vpcId }) => vpcId === value.vpcId)
    .map(({ groupId, groupName }) => ({ value: groupId, label: withName(groupId, groupName) }));
  // A closed section would hide why the form can't be sent
  const hasError = Boolean(errors?.subnetIds ?? errors?.securityGroupIds);

  return (
    <ExpandableSection
      variant="container"
      headerText={
        <>
          VPC settings - <i>optional</i>
        </>
      }
      headerDescription="Choose a VPC configuration to access Amazon S3 data source located in your virtual private cloud (VPC). You can create and manage VPC, subnets and security groups in Amazon VPC."
      expanded={isExpanded || hasError}
      onChange={({ detail }) => setIsExpanded(detail.expanded)}
    >
      <SpaceBetween size="l">
        <FormField
          label="VPC"
          description="Choose the VPC that defines the virtual networking environment for this job."
          secondaryControl={
            <Button
              iconName="refresh"
              formAction="none"
              ariaLabel="Refresh VPCs, subnets and security groups"
              loading={isFetching}
              onClick={() => void refetch()}
            />
          }
        >
          <Select
            selectedOption={pick(vpcOptions, [value.vpcId])[0] ?? null}
            options={vpcOptions}
            statusType={statusType}
            loadingText="Loading VPCs"
            errorText="VPCs couldn't be loaded"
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
        {value.vpcId !== '' && (
          <FormField label="Subnets" errorText={errors?.subnetIds}>
            <Multiselect
              selectedOptions={pick(subnetOptions, value.subnetIds)}
              options={subnetOptions}
              statusType={statusType}
              empty="No subnets"
              placeholder="Choose subnets"
              deselectAriaLabel={(option) => `Remove ${option.label ?? ''}`}
              onChange={({ detail }) =>
                onChange({
                  ...value,
                  subnetIds: detail.selectedOptions.map((option) => option.value ?? ''),
                })
              }
            />
          </FormField>
        )}
        {value.vpcId !== '' && (
          <FormField label="Security groups" errorText={errors?.securityGroupIds}>
            <Multiselect
              selectedOptions={pick(groupOptions, value.securityGroupIds)}
              options={groupOptions}
              statusType={statusType}
              empty="No security groups"
              placeholder="Choose security groups"
              deselectAriaLabel={(option) => `Remove ${option.label ?? ''}`}
              onChange={({ detail }) =>
                onChange({
                  ...value,
                  securityGroupIds: detail.selectedOptions.map((option) => option.value ?? ''),
                })
              }
            />
          </FormField>
        )}
      </SpaceBetween>
    </ExpandableSection>
  );
}
