import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { InfoLink } from '../../../../components/InfoLink';
import { usedByApplicationLoadBalancer } from '../asg-forms';
import { useTargetGroupOptions } from '../auto-scaling-groups-queries';
import { MaintenancePolicyFields } from '../MaintenancePolicyFields';
import { TargetTrackingFields } from '../TargetTrackingFields';
import {
  attachedTargetGroupArns,
  type AsgWizardValues,
  type GroupSizeStepErrors,
  type ScalingChoice,
} from './asg-wizard-model';

interface GroupSizeStepProps {
  values: AsgWizardValues;
  errors: GroupSizeStepErrors;
  onChange: (changes: Partial<AsgWizardValues>) => void;
}

interface CapacityInputProps {
  value: string;
  invalid: boolean;
  onChange: (value: string) => void;
}

function CapacityInput({ value, invalid, onChange }: CapacityInputProps) {
  return (
    <Input
      type="number"
      inputMode="numeric"
      value={value}
      invalid={invalid}
      onChange={({ detail }) => onChange(detail.value)}
    />
  );
}

/** Step 4: the size, the scaling limits, target tracking and the instance maintenance policy. */
export function GroupSizeStep({ values, errors, onChange }: GroupSizeStepProps) {
  const targetGroups = useTargetGroupOptions();
  const attached = new Set(attachedTargetGroupArns(values));
  const requestCountTargets = (targetGroups.data ?? []).filter(
    (targetGroup) =>
      attached.has(targetGroup.targetGroupArn) && usedByApplicationLoadBalancer(targetGroup),
  );

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Group size" />}
            description="Set the initial size of the Auto Scaling group. After creating the group, you can change its size to meet demand, either manually or by using automatic scaling."
          >
            Group size
          </Header>
        }
      >
        <FormField
          label="Desired capacity"
          description="Specify your group size."
          errorText={errors.size.desiredCapacity}
        >
          <CapacityInput
            value={values.desiredCapacity}
            invalid={Boolean(errors.size.desiredCapacity)}
            onChange={(desiredCapacity) => onChange({ desiredCapacity })}
          />
        </FormField>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Scaling" />}
            description="You can resize your Auto Scaling group manually or automatically to meet changes in demand."
          >
            Scaling
          </Header>
        }
      >
        <SpaceBetween size="l">
          <Header
            variant="h3"
            description="Set limits on how much your desired capacity can be increased or decreased."
          >
            Scaling limits
          </Header>
          <SpaceBetween direction="horizontal" size="l">
            <FormField
              label="Min desired capacity"
              constraintText="Equal or less than desired capacity"
              errorText={errors.size.minSize}
            >
              <CapacityInput
                value={values.minSize}
                invalid={Boolean(errors.size.minSize)}
                onChange={(minSize) => onChange({ minSize })}
              />
            </FormField>
            <FormField
              label="Max desired capacity"
              constraintText="Equal or greater than desired capacity"
              errorText={errors.size.maxSize}
            >
              <CapacityInput
                value={values.maxSize}
                invalid={Boolean(errors.size.maxSize)}
                onChange={(maxSize) => onChange({ maxSize })}
              />
            </FormField>
          </SpaceBetween>
          <Header variant="h3" info={<InfoLink topic="Automatic scaling" />}>
            Automatic scaling - <i>optional</i>
          </Header>
          <Tiles
            ariaLabel="Automatic scaling"
            value={values.scaling}
            onChange={({ detail }) => onChange({ scaling: detail.value as ScalingChoice })}
            items={[
              {
                value: 'none',
                label: 'No scaling policies',
                description:
                  'Your Auto Scaling group will remain at its initial size and will not dynamically resize to meet demand.',
              },
              {
                value: 'target-tracking',
                label: 'Target tracking scaling policy',
                description:
                  "Choose a CloudWatch metric and target value and let the scaling policy adjust the desired capacity in proportion to the metric's value.",
              },
            ]}
          />
          {values.scaling === 'target-tracking' && (
            <TargetTrackingFields
              draft={values.policy}
              errors={errors.policy}
              targetGroups={requestCountTargets}
              onChange={(changes) => onChange({ policy: { ...values.policy, ...changes } })}
            />
          )}
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Instance maintenance policy" />}
            description="Control how the availability of your group changes while it replaces instances."
          >
            Instance maintenance policy
          </Header>
        }
      >
        <MaintenancePolicyFields
          draft={values.maintenance}
          errors={errors.maintenance}
          onChange={(changes) => onChange({ maintenance: { ...values.maintenance, ...changes } })}
        />
      </Container>
    </SpaceBetween>
  );
}
