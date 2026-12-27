import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Multiselect, { type MultiselectProps } from '@cloudscape-design/components/multiselect';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import { useState, type FormEvent } from 'react';

import { FormActions } from '../../../../components/FormActions';
import { EMPTY_VALUE } from '../../../../config';
import { lookupStatusProps } from '../../../ec2/components/network-select-status';
import { VpcSelect } from '../../../ec2/components/VpcSelect';
import type { SubnetSummary } from '../../../ec2/shared/ec2-shared-types';
import { useSubnets } from '../../../ec2/shared/network-queries';
import { descriptionError, MIN_SUBNET_GROUP_ZONES, subnetGroupNameError } from '../groups-format';
import type { SubnetGroup, SubnetGroupInput } from '../groups-types';

interface SubnetGroupFormProps {
  /** The group being edited; its name and VPC cannot change. Omit to create one. */
  group?: SubnetGroup;
  submitLabel: string;
  isSubmitting: boolean;
  /** `opened` holds the values of the group when the form opened. */
  onSubmit: (input: SubnetGroupInput, opened: FormValues) => void;
  onCancel: () => void;
}

type SubnetRow = Pick<SubnetSummary, 'subnetId' | 'availabilityZone' | 'name' | 'cidrBlock'>;

interface FormValues {
  name: string;
  description: string;
  vpcId: string | null;
  zones: string[];
  subnetIds: string[];
}

function initialValues(group: SubnetGroup | undefined): FormValues {
  const zones = (group?.subnets ?? []).flatMap((subnet) =>
    subnet.availabilityZone ? [subnet.availabilityZone] : [],
  );
  return {
    name: group?.name ?? '',
    description: group?.description ?? '',
    vpcId: group?.vpcId ?? null,
    zones: [...new Set(zones)].sort(),
    subnetIds: (group?.subnets ?? []).map((subnet) => subnet.id),
  };
}

function coveredZones(subnets: readonly SubnetRow[]): Set<string> {
  return new Set(
    subnets.flatMap((subnet) => (subnet.availabilityZone ? [subnet.availabilityZone] : [])),
  );
}

function subnetsError(selected: readonly SubnetRow[]): string | null {
  if (selected.length === 0) return 'Select subnets.';
  if (coveredZones(selected).size < MIN_SUBNET_GROUP_ZONES) {
    return 'Select subnets in at least two Availability Zones.';
  }
  return null;
}

function toSubnetOption(subnet: SubnetRow): MultiselectProps.Option {
  return {
    value: subnet.subnetId,
    label: subnet.subnetId,
    labelTag: subnet.cidrBlock ?? undefined,
    description: [subnet.name, subnet.availabilityZone].filter(Boolean).join(' - ') || undefined,
  };
}

/** Create DB subnet group (captured) and Edit DB subnet group (built from it). */
export function SubnetGroupForm({
  group,
  submitLabel,
  isSubmitting,
  onSubmit,
  onCancel,
}: SubnetGroupFormProps) {
  const isEdit = group !== undefined;
  const [opened] = useState(() => initialValues(group));
  const [values, setValues] = useState(opened);
  // Errors stay hidden until the first submit, then follow every edit
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const subnets = useSubnets(values.vpcId ?? undefined);
  const vpcSubnets = (subnets.data ?? []).filter(
    (subnet) => values.vpcId !== null && subnet.vpcId === values.vpcId,
  );
  const zoneNames = [...coveredZones(vpcSubnets)].sort();
  const zoneSubnets = vpcSubnets.filter(
    (subnet) => subnet.availabilityZone !== null && values.zones.includes(subnet.availabilityZone),
  );
  // A subnet of the group can be gone from the VPC. It stays selected until the user removes it
  const vpcSubnetIds = new Set(vpcSubnets.map((subnet) => subnet.subnetId));
  const goneSubnets = (group?.subnets ?? [])
    .filter((subnet) => !vpcSubnetIds.has(subnet.id))
    .map(({ id, availabilityZone }) => ({
      subnetId: id,
      availabilityZone,
      name: null,
      cidrBlock: null,
    }));
  const selectedSubnets: SubnetRow[] = [...vpcSubnets, ...goneSubnets].filter((subnet) =>
    values.subnetIds.includes(subnet.subnetId),
  );
  const subnetOptions = zoneSubnets.map(toSubnetOption);

  const errors = {
    name: isEdit ? null : subnetGroupNameError(values.name),
    description: descriptionError(values.description),
    vpc: values.vpcId === null ? 'Select a VPC.' : null,
    subnets: subnetsError(selectedSubnets),
  };
  const shownErrors = hasSubmitted ? errors : null;

  function change(changes: Partial<FormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function changeZones(zones: string[]): void {
    const kept = [...vpcSubnets, ...goneSubnets]
      .filter(
        (subnet) => subnet.availabilityZone !== null && zones.includes(subnet.availabilityZone),
      )
      .map((subnet) => subnet.subnetId);
    change({ zones, subnetIds: values.subnetIds.filter((id) => kept.includes(id)) });
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.values(errors).some((error) => error !== null)) return;
    onSubmit(
      {
        name: values.name,
        description: values.description.trim(),
        subnetIds: values.subnetIds,
      },
      opened,
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            description={
              isEdit
                ? undefined
                : 'To create a new subnet group, give it a name and a description, and choose an existing VPC. You will then be able to add subnets related to that VPC.'
            }
          >
            {isEdit ? 'Edit DB subnet group' : 'Create DB subnet group'}
          </Header>
        }
        actions={
          <FormActions submitLabel={submitLabel} isSubmitting={isSubmitting} onCancel={onCancel} />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Subnet group details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Name"
                controlId="subnet-group-name"
                description="You won't be able to modify the name after your subnet group has been created."
                constraintText="Must contain from 1 to 255 characters. Alphanumeric characters, spaces, hyphens, underscores, and periods are allowed."
                errorText={shownErrors?.name}
              >
                <Input
                  controlId="subnet-group-name"
                  value={values.name}
                  disabled={isEdit}
                  invalid={Boolean(shownErrors?.name)}
                  onChange={({ detail }) => change({ name: detail.value })}
                />
              </FormField>
              <FormField
                label="Description"
                controlId="subnet-group-description"
                errorText={shownErrors?.description}
              >
                <Input
                  controlId="subnet-group-description"
                  value={values.description}
                  invalid={Boolean(shownErrors?.description)}
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
              <FormField
                label="VPC"
                controlId="subnet-group-vpc"
                description="Choose a VPC identifier that corresponds to the subnets you want to use for your DB subnet group. You won't be able to choose a different VPC identifier after your subnet group has been created."
                errorText={shownErrors?.vpc}
              >
                <VpcSelect
                  controlId="subnet-group-vpc"
                  selectedVpcId={values.vpcId}
                  disabled={isEdit}
                  invalid={Boolean(shownErrors?.vpc)}
                  onChange={(vpcId) => change({ vpcId, zones: [], subnetIds: [] })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Add subnets</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Availability Zones"
                controlId="subnet-group-zones"
                description="Choose the Availability Zones that include the subnets you want to add."
              >
                <Multiselect
                  controlId="subnet-group-zones"
                  placeholder="Choose an availability zone"
                  deselectAriaLabel={(option) => `Remove ${option.label ?? ''}`}
                  disabled={values.vpcId === null}
                  options={zoneNames.map((zone) => ({ value: zone, label: zone }))}
                  selectedOptions={values.zones.map((zone) => ({ value: zone, label: zone }))}
                  onChange={({ detail }) =>
                    changeZones(detail.selectedOptions.map((option) => option.value ?? ''))
                  }
                  empty="No Availability Zones found"
                  {...lookupStatusProps(subnets, 'Loading Availability Zones')}
                />
              </FormField>
              <FormField
                label="Subnets"
                controlId="subnet-group-subnets"
                description="Choose the subnets that you want to add. The list includes the subnets in the selected Availability Zones."
                errorText={shownErrors?.subnets}
              >
                <Multiselect
                  controlId="subnet-group-subnets"
                  placeholder="Select subnets"
                  deselectAriaLabel={(option) => `Remove ${option.label ?? ''}`}
                  disabled={values.zones.length === 0}
                  invalid={Boolean(shownErrors?.subnets)}
                  filteringType="auto"
                  options={subnetOptions}
                  selectedOptions={selectedSubnets.map(toSubnetOption)}
                  onChange={({ detail }) =>
                    change({
                      subnetIds: detail.selectedOptions.map((option) => option.value ?? ''),
                    })
                  }
                  empty="No subnets found"
                  {...lookupStatusProps(subnets, 'Loading subnets')}
                />
              </FormField>
              <Alert type="info">
                For Multi-AZ DB clusters, you must select 3 subnets in 3 different Availability
                Zones.
              </Alert>
              <Table
                variant="borderless"
                items={selectedSubnets}
                trackBy="subnetId"
                columnDefinitions={[
                  {
                    id: 'zone',
                    header: 'Availability zone',
                    cell: (subnet) => subnet.availabilityZone ?? EMPTY_VALUE,
                  },
                  {
                    id: 'name',
                    header: 'Subnet name',
                    cell: (subnet) => subnet.name ?? EMPTY_VALUE,
                  },
                  { id: 'id', header: 'Subnet ID', cell: (subnet) => subnet.subnetId },
                  {
                    id: 'cidr',
                    header: 'CIDR block',
                    cell: (subnet) => subnet.cidrBlock ?? EMPTY_VALUE,
                  },
                ]}
                ariaLabels={{ tableLabel: 'Subnets selected' }}
                header={
                  <Header variant="h2" counter={`(${selectedSubnets.length})`}>
                    Subnets selected
                  </Header>
                }
                empty="No subnets added to this group"
              />
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
