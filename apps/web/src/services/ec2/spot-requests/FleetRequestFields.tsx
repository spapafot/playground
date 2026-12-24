import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { DateTimeField } from '../../../components/DateTimeField';
import { isDateTimeEmpty } from '../../../components/date-time-value';
import { lookupStatusProps } from '../components/network-select-status';
import type { SpotFleetDraft, SpotFleetErrors } from './spot-fleet-draft';
import { useSpotFleetRoles } from './spot-requests-queries';

const DEFAULT_ROLE_NAME = 'aws-ec2-spot-fleet-tagging-role';
const NOT_ENFORCED = 'The emulator stores this value but does not act on it.';
const CAPACITY_UNITS = [
  { value: 'instances', label: 'instances' },
  { value: 'vcpus', label: 'vCPUs' },
];

interface FleetFieldsProps {
  draft: SpotFleetDraft;
  errors: SpotFleetErrors;
  onChange: (changes: Partial<SpotFleetDraft>) => void;
}

/** "Additional request details": the role of the fleet and how long it asks for capacity. */
export function RequestDetailsSection({ draft, errors, onChange }: FleetFieldsProps) {
  const roles = useSpotFleetRoles();
  const roleOptions = [
    {
      value: '',
      label: DEFAULT_ROLE_NAME,
      description: 'The default role. It is created when it does not exist.',
    },
    ...(roles.data ?? [])
      .filter((role) => role.name !== DEFAULT_ROLE_NAME)
      .map((role) => ({ value: role.arn, label: role.name })),
  ];

  return (
    <Container header={<Header variant="h2">Additional request details</Header>}>
      <SpaceBetween size="l">
        <FormField
          label="IAM fleet role"
          description="Lets Spot Fleet request, launch, terminate and tag instances for you."
          controlId="fleet-role"
        >
          <Select
            controlId="fleet-role"
            filteringType="auto"
            options={roleOptions}
            selectedOption={
              roleOptions.find((option) => option.value === (draft.iamFleetRole ?? '')) ?? null
            }
            onChange={({ detail }) =>
              onChange({ iamFleetRole: detail.selectedOption.value || null })
            }
            {...lookupStatusProps(roles, 'Loading roles')}
          />
        </FormField>
        <DateTimeField
          label="Request valid until"
          value={draft.validUntil}
          description="Leave it empty for a request without an end."
          constraintText={`Enter the time in UTC. ${NOT_ENFORCED}`}
          errorText={errors.validUntil}
          onChange={(validUntil) => onChange({ validUntil })}
        />
        <Checkbox
          checked={draft.terminateOnExpiry}
          disabled={isDateTimeEmpty(draft.validUntil)}
          onChange={({ detail }) => onChange({ terminateOnExpiry: detail.checked })}
        >
          Terminate the instances when the request expires
        </Checkbox>
      </SpaceBetween>
    </Container>
  );
}

export function TargetCapacitySection({ draft, errors, onChange }: FleetFieldsProps) {
  return (
    <Container header={<Header variant="h2">Target capacity</Header>}>
      <SpaceBetween size="l">
        <FormField
          label="Total target capacity"
          description="Set your total target capacity (number of instances or vCPUs) to launch."
          errorText={errors.targetCapacity}
        >
          <SpaceBetween direction="horizontal" size="xs">
            <Input
              type="number"
              inputMode="numeric"
              ariaLabel="Total target capacity"
              value={draft.targetCapacity}
              onChange={({ detail }) => onChange({ targetCapacity: detail.value })}
            />
            <Select
              controlId="fleet-capacity-unit"
              ariaLabel="Unit of the target capacity"
              options={CAPACITY_UNITS}
              selectedOption={CAPACITY_UNITS[draft.inVcpus ? 1 : 0] ?? null}
              onChange={({ detail }) =>
                onChange({ inVcpus: detail.selectedOption.value === 'vcpus' })
              }
            />
          </SpaceBetween>
        </FormField>
        <Checkbox
          checked={draft.maintain}
          description="Automatically replace interrupted Spot Instances"
          onChange={({ detail }) => onChange({ maintain: detail.checked })}
        >
          Maintain target capacity
        </Checkbox>
        <Checkbox
          checked={draft.limitsCost}
          description="Set the maximum amount per hour that you're willing to pay for all the Spot Instances in your fleet"
          onChange={({ detail }) => onChange({ limitsCost: detail.checked })}
        >
          Set maximum cost for Spot Instances
        </Checkbox>
        {draft.limitsCost && (
          <FormField
            label="Maximum cost per hour (USD)"
            constraintText={NOT_ENFORCED}
            errorText={errors.maxTotalPrice}
          >
            <Input
              inputMode="decimal"
              value={draft.maxTotalPrice}
              onChange={({ detail }) => onChange({ maxTotalPrice: detail.value })}
            />
          </FormField>
        )}
      </SpaceBetween>
    </Container>
  );
}
