import Badge from '@cloudscape-design/components/badge';
import Box from '@cloudscape-design/components/box';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Multiselect, { type MultiselectProps } from '@cloudscape-design/components/multiselect';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import { InfoLink } from '../../../../components/InfoLink';
import { useTargetGroupOptions } from '../auto-scaling-groups-queries';
import type { TargetGroupOption } from '../auto-scaling-groups-types';
import { SecondsInput } from '../TargetTrackingFields';
import {
  changeTargetGroups,
  type AsgWizardValues,
  type IntegrationsErrors,
  type LoadBalancingChoice,
} from './asg-wizard-model';

const INSTANCE_TARGET_TYPE = 'instance';

interface IntegrationsStepProps {
  values: AsgWizardValues;
  errors: IntegrationsErrors;
  onChange: (changes: Partial<AsgWizardValues>) => void;
}

/** Auto Scaling registers instances, so only instance target groups of the group's VPC fit. */
export function eligibleTargetGroups(
  targetGroups: readonly TargetGroupOption[] | undefined,
  vpcId: string | null,
): TargetGroupOption[] {
  return (targetGroups ?? []).filter(
    (targetGroup) => targetGroup.targetType === INSTANCE_TARGET_TYPE && targetGroup.vpcId === vpcId,
  );
}

function toTargetGroupOption(targetGroup: TargetGroupOption): MultiselectProps.Option {
  const loadBalancers = targetGroup.loadBalancers.flatMap((item) =>
    item.loadBalancerName ? [item.loadBalancerName] : [],
  );
  return {
    value: targetGroup.targetGroupArn,
    label: `${targetGroup.targetGroupName ?? targetGroup.targetGroupArn} | ${targetGroup.protocol ?? '-'}`,
    description:
      loadBalancers.length > 0 ? `Load balancer: ${loadBalancers.join(', ')}` : 'No load balancer',
  };
}

/** Step 3: target groups of existing load balancers and the health checks. */
export function IntegrationsStep({ values, errors, onChange }: IntegrationsStepProps) {
  const targetGroups = useTargetGroupOptions();
  const options = eligibleTargetGroups(targetGroups.data, values.vpcId).map(toTargetGroupOption);

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Load balancing" />}
            description="Use the options below to attach your Auto Scaling group to an existing load balancer."
          >
            Load balancing
          </Header>
        }
      >
        <SpaceBetween size="l">
          <Tiles
            ariaLabel="Load balancing"
            value={values.loadBalancing}
            onChange={({ detail }) =>
              onChange({ loadBalancing: detail.value as LoadBalancingChoice })
            }
            items={[
              {
                value: 'none',
                label: 'No load balancer',
                description:
                  'Traffic to your Auto Scaling group will not be fronted by a load balancer.',
              },
              {
                value: 'existing',
                label: 'Attach to an existing load balancer',
                description: 'Choose from your existing load balancers.',
              },
            ]}
          />
          {values.loadBalancing === 'existing' && (
            <SpaceBetween size="m">
              <Header
                variant="h3"
                description="Select the load balancers that you want to attach to your Auto Scaling group."
              >
                Attach to an existing load balancer
              </Header>
              <FormField
                label="Existing load balancer target groups"
                description="Only instance target groups that belong to the same VPC as your Auto Scaling group are available for selection."
                errorText={errors.targetGroupArns}
              >
                <Multiselect
                  placeholder="Select target groups"
                  filteringType="auto"
                  empty="No instance target groups in this VPC"
                  options={options}
                  invalid={Boolean(errors.targetGroupArns)}
                  statusType={
                    targetGroups.isPending ? 'loading' : targetGroups.error ? 'error' : 'finished'
                  }
                  loadingText="Loading target groups"
                  errorText={targetGroups.error?.message}
                  selectedOptions={options.filter((option) =>
                    values.targetGroupArns.includes(option.value ?? ''),
                  )}
                  onChange={({ detail }) =>
                    onChange(
                      changeTargetGroups(
                        values,
                        detail.selectedOptions.flatMap((option) =>
                          option.value ? [option.value] : [],
                        ),
                      ),
                    )
                  }
                />
              </FormField>
            </SpaceBetween>
          )}
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Health checks" />}
            description="Health checks increase availability by replacing unhealthy instances. When you use multiple health checks, all are evaluated, and if at least one fails, instance replacement occurs."
          >
            Health checks
          </Header>
        }
      >
        <SpaceBetween size="l">
          <FormField label="EC2 health checks">
            <Box>Always enabled</Box>
          </FormField>
          <FormField label="Additional health check types - optional">
            <Checkbox
              checked={values.elbHealthCheck}
              description="Elastic Load Balancing monitors whether instances are available to handle requests. When it reports an unhealthy instance, EC2 Auto Scaling can replace it on its next periodic check."
              onChange={({ detail }) => onChange({ elbHealthCheck: detail.checked })}
            >
              Turn on Elastic Load Balancing health checks <Badge color="green">Recommended</Badge>
            </Checkbox>
          </FormField>
          <FormField
            label="Health check grace period"
            description="This time period delays the first health check until your instances finish initializing. It doesn't prevent an instance from terminating when placed into a non-running state."
            errorText={errors.healthCheckGracePeriod}
          >
            <SecondsInput
              value={values.healthCheckGracePeriod}
              invalid={Boolean(errors.healthCheckGracePeriod)}
              onChange={(healthCheckGracePeriod) => onChange({ healthCheckGracePeriod })}
            />
          </FormField>
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
