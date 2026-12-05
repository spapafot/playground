import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Multiselect, { type MultiselectProps } from '@cloudscape-design/components/multiselect';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../../components/InfoLink';
import { VpcSelect } from '../../components/VpcSelect';
import { formatValue } from '../../ec2-format';
import type { SubnetSummary } from '../../shared/ec2-shared-types';
import { useSubnets } from '../../shared/network-queries';
import { resolveVersion, versionLabel } from '../asg-format';
import {
  useLaunchTemplateOptions,
  useLaunchTemplateVersions,
} from '../auto-scaling-groups-queries';
import { changeVpc, type AsgWizardValues, type LaunchOptionsErrors } from './asg-wizard-model';

const VPC_CONTROL_ID = 'asg-vpc';
const SUMMARY_COLUMNS = 3;

interface LaunchOptionsStepProps {
  values: AsgWizardValues;
  errors: LaunchOptionsErrors;
  onChange: (changes: Partial<AsgWizardValues>) => void;
}

/** "us-east-1a | subnet-0abc", with the name and "<CIDR> Default" for default subnets. */
export function toSubnetZoneOption(subnet: SubnetSummary): MultiselectProps.Option {
  const cidr = [subnet.cidrBlock, subnet.defaultForAz ? 'Default' : null].filter(Boolean);
  return {
    value: subnet.subnetId,
    label: `${subnet.availabilityZone ?? '-'} | ${subnet.subnetId}`,
    labelTag: subnet.name ?? undefined,
    description: cidr.join(' ') || undefined,
  };
}

/** Step 2: the template's instance type and the VPC subnets the group launches into. */
export function LaunchOptionsStep({ values, errors, onChange }: LaunchOptionsStepProps) {
  const templates = useLaunchTemplateOptions();
  const versions = useLaunchTemplateVersions(values.launchTemplateId);
  const subnets = useSubnets(values.vpcId ?? undefined);
  const template = templates.data?.find(
    (item) => item.launchTemplateId === values.launchTemplateId,
  );
  const version = resolveVersion(versions.data, values.launchTemplateVersion);
  const subnetOptions = values.vpcId ? (subnets.data ?? []).map(toSubnetZoneOption) : [];

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Instance type requirements" />}
            description="You can keep the same instance attributes or instance type from your launch template, or you can choose to override the launch template by specifying different instance attributes or manually adding instance types."
          >
            Instance type requirements
          </Header>
        }
      >
        <KeyValuePairs
          columns={SUMMARY_COLUMNS}
          items={[
            {
              label: 'Launch template',
              value: formatValue(template?.launchTemplateName ?? values.launchTemplateId),
            },
            { label: 'Version', value: versionLabel(values.launchTemplateVersion) },
            { label: 'Instance type', value: formatValue(version?.instanceType) },
          ]}
        />
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Network" />}
            description="For most applications, you can use multiple Availability Zones and let EC2 Auto Scaling balance your instances across the zones. The default VPC and default subnets are suitable for getting started quickly."
          >
            Network
          </Header>
        }
      >
        <SpaceBetween size="l">
          <FormField
            label="VPC"
            description="Choose the VPC that defines the virtual network for your Auto Scaling group."
            controlId={VPC_CONTROL_ID}
          >
            <VpcSelect
              controlId={VPC_CONTROL_ID}
              selectedVpcId={values.vpcId}
              selectDefault
              onChange={(vpcId) => onChange(changeVpc(values, vpcId))}
            />
          </FormField>
          <FormField
            label="Availability Zones and subnets"
            description="Define which Availability Zones and subnets your Auto Scaling group can use in the chosen VPC."
            errorText={errors.subnetIds}
          >
            <Multiselect
              placeholder="Select Availability Zones and subnets"
              filteringType="auto"
              empty="No subnets found"
              options={subnetOptions}
              invalid={Boolean(errors.subnetIds)}
              statusType={values.vpcId && subnets.isPending ? 'loading' : 'finished'}
              loadingText="Loading subnets"
              selectedOptions={subnetOptions.filter((option) =>
                values.subnetIds.includes(option.value ?? ''),
              )}
              tokenLimit={3}
              onChange={({ detail }) =>
                onChange({
                  subnetIds: detail.selectedOptions.flatMap((option) =>
                    option.value ? [option.value] : [],
                  ),
                })
              }
            />
          </FormField>
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
