import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import { useCallback, useEffect } from 'react';

import { InfoLink } from '../../../../components/InfoLink';
import { AvailabilityZoneSelect } from '../../../ec2/components/AvailabilityZoneSelect';
import { lookupStatusProps } from '../../../ec2/components/network-select-status';
import { SecurityGroupMultiselect } from '../../../ec2/components/SecurityGroupMultiselect';
import { VpcSelect } from '../../../ec2/components/VpcSelect';
import { useSecurityGroupOptions } from '../../../ec2/shared/network-queries';
import { useCertificateOptions, useSubnetGroupOptions } from '../create-queries';
import type { CertificateOption } from '../create-types';
import type { FieldProps, ResourceKind } from './field-props';

const DEFAULT_GROUP_NAME = 'default';

interface KindFieldProps extends FieldProps {
  kind: ResourceKind;
}

export function VpcField({ form, update, kind }: KindFieldProps & { disabled?: boolean }) {
  const onChange = useCallback(
    (vpcId: string) => update({ vpcId, subnetGroupName: '', securityGroupIds: [] }),
    [update],
  );
  return (
    <FormField
      label="Virtual private cloud (VPC)"
      controlId="rds-vpc"
      info={<InfoLink topic="Virtual private cloud (VPC)" />}
      description={`The virtual networking environment for this ${kind === 'instance' ? 'DB instance' : 'DB cluster'}.`}
      constraintText="After a database is created, you can't change its VPC. Only VPCs with a corresponding DB subnet group are listed."
    >
      <VpcSelect controlId="rds-vpc" selectedVpcId={form.vpcId} onChange={onChange} selectDefault />
    </FormField>
  );
}

/** The DB subnet groups of the chosen VPC; picks `default` (or the first) once they load. */
export function SubnetGroupField({ form, update, kind }: KindFieldProps) {
  const groups = useSubnetGroupOptions();
  const inVpc = (groups.data ?? []).filter(
    (group) => form.vpcId === null || group.vpcId === form.vpcId,
  );
  const options = inVpc.map((group) => ({
    value: group.name,
    label: group.name,
    description: group.description ?? undefined,
    tags: [
      `${group.subnetIds.length} Subnets, ${group.availabilityZones.length} Availability Zones`,
    ],
  }));
  const isListed = inVpc.some((group) => group.name === form.subnetGroupName);
  const fallback = inVpc.find((group) => group.name === DEFAULT_GROUP_NAME) ?? inVpc[0];

  useEffect(() => {
    if (!isListed && fallback) update({ subnetGroupName: fallback.name });
  }, [isListed, fallback, update]);

  return (
    <FormField
      label="DB subnet group"
      controlId="rds-subnet-group"
      info={<InfoLink topic="DB subnet group" />}
      description={`Defines which subnets and IP ranges the ${kind === 'instance' ? 'DB instance' : 'DB cluster'} can use in the VPC that you selected.`}
    >
      <Select
        controlId="rds-subnet-group"
        options={options}
        empty="No DB subnet groups in this VPC"
        selectedOption={options.find((option) => option.value === form.subnetGroupName) ?? null}
        onChange={({ detail }) => update({ subnetGroupName: detail.selectedOption.value ?? '' })}
        {...lookupStatusProps(groups, 'Loading DB subnet groups')}
      />
    </FormField>
  );
}

/** The zones of the chosen subnet group, for the Availability Zone picker. */
function useSubnetGroupZones(subnetGroupName: string): string[] | undefined {
  const groups = useSubnetGroupOptions();
  return groups.data?.find((group) => group.name === subnetGroupName)?.availabilityZones;
}

export function PublicAccessField({ form, update, kind }: KindFieldProps) {
  const noun = kind === 'instance' ? 'DB instance' : 'cluster';
  return (
    <FormField label="Public access" info={<InfoLink topic="Public access" />}>
      <RadioGroup
        ariaLabel="Public access"
        value={form.publiclyAccessible ? 'yes' : 'no'}
        items={[
          {
            value: 'yes',
            label: 'Yes',
            description: `RDS assigns a public IP address to the ${noun}. Amazon EC2 instances and other resources outside of the VPC can connect to your ${noun}. Resources inside the VPC can also connect to the ${noun}. Choose one or more VPC security groups that specify which resources can connect to the ${noun}.`,
          },
          {
            value: 'no',
            label: 'No',
            description: `RDS doesn't assign a public IP address to the ${noun}. Only Amazon EC2 instances and other resources inside the VPC can connect to your ${noun}. Choose one or more VPC security groups that specify which resources can connect to the ${noun}.`,
          },
        ]}
        onChange={({ detail }) => update({ publiclyAccessible: detail.value === 'yes' })}
      />
    </FormField>
  );
}

interface SecurityGroupsFieldProps extends FieldProps {
  /** Create preselects the VPC's `default` group, as the console does. */
  selectDefault?: boolean;
}

export function SecurityGroupsField({
  form,
  update,
  selectDefault = false,
}: SecurityGroupsFieldProps) {
  const vpcId = form.vpcId ?? undefined;
  const groups = useSecurityGroupOptions(vpcId);
  const defaultGroupId = groups.data?.find(
    (group) => group.groupName === DEFAULT_GROUP_NAME && group.vpcId === vpcId,
  )?.groupId;
  const onChange = useCallback(
    (groupIds: string[]) => update({ securityGroupIds: groupIds }),
    [update],
  );
  const isEmpty = form.securityGroupIds.length === 0;

  // Runs when a VPC's groups load, not on every change: a selection the user emptied stays empty
  useEffect(() => {
    if (selectDefault && isEmpty && defaultGroupId) update({ securityGroupIds: [defaultGroupId] });
  }, [selectDefault, defaultGroupId, vpcId, update]);

  return (
    <FormField
      label="Existing VPC security groups"
      controlId="rds-security-groups"
      description="Allows access to your database. Make sure that the security group rules allow the appropriate incoming traffic."
    >
      <SecurityGroupMultiselect
        controlId="rds-security-groups"
        vpcId={vpcId}
        selectedGroupIds={form.securityGroupIds}
        onChange={onChange}
      />
    </FormField>
  );
}

export function AvailabilityZoneField({ form, update }: FieldProps) {
  const zones = useSubnetGroupZones(form.subnetGroupName);
  const onChange = useCallback(
    (zone: string | null) => update({ availabilityZone: zone }),
    [update],
  );
  return (
    <FormField
      label="Availability Zone"
      controlId="rds-availability-zone"
      info={<InfoLink topic="Availability Zone" />}
    >
      <AvailabilityZoneSelect
        controlId="rds-availability-zone"
        selectedZone={form.availabilityZone}
        onChange={onChange}
        allowNoPreference
        zoneNames={zones}
      />
    </FormField>
  );
}

function formatExpiry(validTill: string | null): string | undefined {
  if (!validTill) return undefined;
  const date = new Date(validTill).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return `Expiry: ${date}`;
}

function certificateOption(certificate: CertificateOption): SelectProps.Option {
  return {
    value: certificate.id,
    label: certificate.isDefault ? `${certificate.id} (default)` : certificate.id,
    description: formatExpiry(certificate.validTill),
  };
}

/** "Certificate authority - optional"; '' shows (and keeps) RDS's default for new launches. */
export function CertificateField({ form, update }: FieldProps) {
  const certificates = useCertificateOptions();
  const options = (certificates.data ?? [])
    .slice()
    .sort((left, right) => Number(right.isDefault) - Number(left.isDefault))
    .map(certificateOption);
  const selectedId =
    form.caCertificate || certificates.data?.find((certificate) => certificate.isDefault)?.id;
  return (
    <FormField
      label={
        <>
          Certificate authority - <i>optional</i>
        </>
      }
      controlId="rds-certificate"
      info={<InfoLink topic="Certificate authority" />}
      description="Using a server certificate provides an extra layer of security by validating that the connection is being made to an Amazon database. It does so by checking the server certificate that is automatically installed on all databases that you provision."
      constraintText="If you don't select a certificate authority, RDS chooses one for you."
    >
      <Select
        controlId="rds-certificate"
        options={options}
        selectedOption={options.find((option) => option.value === selectedId) ?? null}
        onChange={({ detail }) => update({ caCertificate: detail.selectedOption.value ?? '' })}
        {...lookupStatusProps(certificates, 'Loading certificate authorities')}
      />
    </FormField>
  );
}

export function DataApiField({ form, update }: FieldProps) {
  return (
    <FormField label="RDS Data API">
      <Checkbox
        checked={form.enableDataApi}
        description="Enable the SQL HTTP endpoint for the Data API. With this endpoint enabled, you can run SQL queries against this database over HTTP. You can do so by using the CLI, an AWS SDK, or the RDS query editor. For information about pricing, see Amazon RDS pricing"
        onChange={({ detail }) => update({ enableDataApi: detail.checked })}
      >
        Enable the RDS Data API
      </Checkbox>
    </FormField>
  );
}

export function PortField({ form, update, errors }: FieldProps) {
  return (
    <FormField
      label="Database port"
      controlId="rds-port"
      info={<InfoLink topic="Database port" />}
      description="TCP/IP port that the database will use for application connections."
      errorText={errors.port}
    >
      <Input
        controlId="rds-port"
        type="number"
        inputMode="numeric"
        value={form.port}
        invalid={Boolean(errors.port)}
        onChange={({ detail }) => update({ port: detail.value })}
      />
    </FormField>
  );
}
