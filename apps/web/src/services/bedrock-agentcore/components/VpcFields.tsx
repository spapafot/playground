import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Multiselect from '@cloudscape-design/components/multiselect';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useNetworkOptions } from './network-options';
import { type VpcErrors, vpcIdOf, type VpcValues } from './vpc-values';

interface VpcFieldsProps {
  values: VpcValues;
  onChange: (values: VpcValues) => void;
  /** Shown once the form was submitted. */
  errors: VpcErrors | null;
  /** Under the VPC label, for example "The VPC that the agent runs in." */
  description: string;
  placeholder?: string;
  subnetsDescription?: string;
  securityGroupsDescription?: string;
}

function withName(id: string, name: string | null): string {
  return name ? `${id} (${name})` : id;
}

/** A stored ID stays shown when its resource is gone or not loaded yet. */
function selectedOptions(ids: readonly string[], options: readonly SelectProps.Option[]) {
  return ids.map((id) => options.find((option) => option.value === id) ?? { value: id, label: id });
}

/** Built without a capture: the VPC, then the subnets and security groups in it. */
export function VpcFields({
  values,
  onChange,
  errors,
  description,
  placeholder = 'Enter VPC configuration',
  subnetsDescription,
  securityGroupsDescription,
}: VpcFieldsProps) {
  const { data, isPending, isFetching, error, refetch } = useNetworkOptions();
  const { vpcs = [], subnets = [], securityGroups = [] } = data ?? {};
  const vpcId = vpcIdOf(values, subnets);
  const statusType = isPending ? 'loading' : error ? 'error' : 'finished';
  const vpcOptions = vpcs.map((vpc) => ({
    value: vpc.vpcId,
    label: withName(vpc.vpcId, vpc.name ?? (vpc.isDefault ? 'default' : null)),
    description: vpc.cidrBlock ?? undefined,
  }));
  const subnetOptions = subnets
    .filter((subnet) => subnet.vpcId === vpcId)
    .map((subnet) => ({
      value: subnet.subnetId,
      label: withName(subnet.subnetId, subnet.name),
      description: [subnet.availabilityZone, subnet.cidrBlock].filter(Boolean).join(', '),
    }));
  const groupOptions = securityGroups
    .filter((group) => group.vpcId === vpcId)
    .map((group) => ({ value: group.groupId, label: withName(group.groupId, group.groupName) }));
  const hasVpc = vpcId !== '' || values.subnetIds.length > 0;

  const refreshButton = (options: string) => (
    <Button
      iconName="refresh"
      formAction="none"
      ariaLabel={`Refresh ${options}`}
      loading={isFetching}
      onClick={() => void refetch()}
    />
  );

  return (
    <SpaceBetween size="l">
      <FormField
        label="VPC"
        description={description}
        errorText={errors?.vpcId}
        secondaryControl={refreshButton('VPCs')}
      >
        <Select
          ariaLabel="VPC"
          selectedOption={vpcId ? (selectedOptions([vpcId], vpcOptions)[0] ?? null) : null}
          options={vpcOptions}
          statusType={statusType}
          loadingText="Loading VPCs"
          errorText="The VPCs could not be loaded."
          empty="No VPCs"
          placeholder={placeholder}
          onChange={({ detail }) =>
            // Subnets and security groups belong to one VPC
            onChange({
              vpcId: detail.selectedOption.value ?? '',
              subnetIds: [],
              securityGroupIds: [],
            })
          }
        />
      </FormField>
      {hasVpc && (
        <FormField
          label="Subnets"
          description={subnetsDescription}
          errorText={errors?.subnetIds}
          secondaryControl={refreshButton('subnets')}
        >
          <Multiselect
            ariaLabel="Subnets"
            selectedOptions={selectedOptions(values.subnetIds, subnetOptions)}
            options={subnetOptions}
            statusType={statusType}
            loadingText="Loading subnets"
            errorText="The subnets could not be loaded."
            empty="No subnets"
            placeholder="Choose subnets"
            deselectAriaLabel={(option) => `Remove ${option.label ?? ''}`}
            onChange={({ detail }) =>
              onChange({
                ...values,
                vpcId,
                subnetIds: detail.selectedOptions.map((option) => option.value ?? ''),
              })
            }
          />
        </FormField>
      )}
      {hasVpc && (
        <FormField
          label="Security groups"
          description={securityGroupsDescription}
          errorText={errors?.securityGroupIds}
          secondaryControl={refreshButton('security groups')}
        >
          <Multiselect
            ariaLabel="Security groups"
            selectedOptions={selectedOptions(values.securityGroupIds, groupOptions)}
            options={groupOptions}
            statusType={statusType}
            loadingText="Loading security groups"
            errorText="The security groups could not be loaded."
            empty="No security groups"
            placeholder="Choose security groups"
            deselectAriaLabel={(option) => `Remove ${option.label ?? ''}`}
            onChange={({ detail }) =>
              onChange({
                ...values,
                vpcId,
                securityGroupIds: detail.selectedOptions.map((option) => option.value ?? ''),
              })
            }
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}
